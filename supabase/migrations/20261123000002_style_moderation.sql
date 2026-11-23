-- =============================================================================
-- US-02 (#15): style reports, moderation status, audit log
-- Spec: context/changes/style-moderation/specs/US-02-report-style.md (v3)
--       (+ moderation_actions and the version trigger from US-04 §1/§1a, which
--        US-02 already needs for auto_hide)
-- =============================================================================

-- 1. Moderation status + optimistic-locking version on styles -----------------
ALTER TABLE public.styles
  ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'active'
    CONSTRAINT styles_moderation_status_check
    CHECK (moderation_status IN ('active', 'under_review', 'hidden')),
  ADD COLUMN moderation_version INT NOT NULL DEFAULT 0;

-- Old single-flag mechanism is dropped, not migrated: is_reported/reporter_user_id
-- were writable by the style owner (untrustworthy) and carry no reason. The old
-- report endpoint also never wrote them for other users' styles (owner-only RLS).
ALTER TABLE public.styles
  DROP COLUMN is_reported,
  DROP COLUMN reporter_user_id;

-- 2. Column privileges: system-managed columns are not writable by API roles ----
--    (moderation_status, moderation_version, usage_count, id, timestamps).
REVOKE INSERT, UPDATE ON public.styles FROM anon, authenticated;
GRANT INSERT (name, category, prompt, description, is_public, user_id) ON public.styles TO authenticated;
GRANT UPDATE (name, category, prompt, description, is_public) ON public.styles TO authenticated;

-- 3. Visibility: a hidden style is visible only to its author ------------------
--    (moderators get it through the moderation_queue RPC in US-03, not via RLS).
DROP POLICY "styles select" ON public.styles;
CREATE POLICY "styles select" ON public.styles FOR SELECT
  USING ((is_public = true AND moderation_status <> 'hidden') OR user_id = auth.uid());

-- 4. Version bump on any change a moderator looks at (US-04 §1a) --------------
CREATE OR REPLACE FUNCTION public.bump_moderation_version()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (NEW.name, NEW.prompt, NEW.description, NEW.is_public, NEW.moderation_status)
     IS DISTINCT FROM (OLD.name, OLD.prompt, OLD.description, OLD.is_public, OLD.moderation_status) THEN
    NEW.moderation_version := OLD.moderation_version + 1;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER styles_bump_moderation_version
  BEFORE UPDATE ON public.styles
  FOR EACH ROW EXECUTE FUNCTION public.bump_moderation_version();

-- 5. Reports --------------------------------------------------------------------
CREATE TABLE public.style_reports (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  style_id         UUID        NOT NULL REFERENCES public.styles(id) ON DELETE CASCADE,
  reporter_user_id UUID        NOT NULL REFERENCES auth.users(id)    ON DELETE CASCADE,
  reason           TEXT        NOT NULL
    CONSTRAINT style_reports_reason_check
    CHECK (reason IN ('hallucination', 'spam', 'offensive', 'prompt_injection', 'other')),
  comment          TEXT,
  status           TEXT        NOT NULL DEFAULT 'open'
    CONSTRAINT style_reports_status_check CHECK (status IN ('open', 'resolved')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at      TIMESTAMPTZ,
  -- comment is stored normalised (public.norm_text); lengths in code points.
  CONSTRAINT style_reports_comment_norm CHECK (comment IS NULL OR comment = public.norm_text(comment)),
  CONSTRAINT style_reports_comment_len  CHECK (comment IS NULL OR char_length(comment) <= 500),
  CONSTRAINT style_reports_other_needs_comment CHECK (
    reason <> 'other' OR (comment IS NOT NULL AND char_length(comment) BETWEEN 10 AND 500))
);
-- One OPEN report per (style, reporter); after a restore the user may report again.
CREATE UNIQUE INDEX style_reports_one_open
  ON public.style_reports (style_id, reporter_user_id) WHERE status = 'open';
CREATE INDEX idx_style_reports_style_open ON public.style_reports (style_id) WHERE status = 'open';

ALTER TABLE public.style_reports ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.style_reports FROM anon, authenticated;
-- Everyone (moderators included) reads only their own reports: reporter identity
-- is never exposed. Writes happen only through SECURITY DEFINER functions.
CREATE POLICY "style_reports select own" ON public.style_reports
  FOR SELECT TO authenticated
  USING (reporter_user_id = auth.uid());

-- 6. Moderation audit log (US-04 §1) -------------------------------------------
--    No FKs on purpose: ids are snapshots, so history survives deletion of the
--    style or of the accounts involved.
CREATE TABLE public.moderation_actions (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  style_id       UUID        NOT NULL,
  style_name     TEXT        NOT NULL,
  style_owner_id UUID,
  actor_id       UUID,
  style_version  INT         NOT NULL,
  action         TEXT        NOT NULL
    CONSTRAINT moderation_actions_action_check CHECK (action IN ('auto_hide', 'hide', 'restore')),
  from_status    TEXT        NOT NULL,
  to_status      TEXT        NOT NULL,
  note           TEXT        CONSTRAINT moderation_actions_note_len CHECK (note IS NULL OR char_length(note) <= 1000),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT moderation_actions_actor CHECK ((action = 'auto_hide') = (actor_id IS NULL))
);
CREATE INDEX idx_moderation_actions_style ON public.moderation_actions (style_id, created_at);

ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.moderation_actions FROM anon, authenticated;
CREATE POLICY "moderation_actions select" ON public.moderation_actions
  FOR SELECT TO authenticated
  USING (public.is_moderator());

-- 7. RPC: report a style --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.report_style(
  p_style_id UUID, p_reason TEXT, p_comment TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid       UUID := auth.uid();
  v_style     public.styles%ROWTYPE;
  v_open      INT;
  v_created   BOOLEAN;
  c_threshold CONSTANT INT := 3;  -- AUTO_HIDE_THRESHOLD in src/lib/style-moderation.ts
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '28000';
  END IF;

  -- Visibility is part of the locking query: someone else's private / hidden
  -- style is never locked and is indistinguishable from a missing one (404).
  SELECT * INTO v_style FROM public.styles s
   WHERE s.id = p_style_id
     AND ((s.is_public AND s.moderation_status <> 'hidden') OR s.user_id = v_uid)
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'style_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_style.user_id IS NULL THEN
    RAISE EXCEPTION 'cannot_report_system_style' USING ERRCODE = '22023';
  END IF;
  IF v_style.user_id = v_uid THEN
    RAISE EXCEPTION 'cannot_report_own_style' USING ERRCODE = '22023';
  END IF;

  -- reason / comment rules are enforced by the table CHECKs (SQLSTATE 23514).
  INSERT INTO public.style_reports (style_id, reporter_user_id, reason, comment)
  VALUES (p_style_id, v_uid, p_reason, public.norm_text(p_comment))
  ON CONFLICT (style_id, reporter_user_id) WHERE status = 'open' DO NOTHING;
  v_created := FOUND;

  IF v_created THEN
    SELECT count(*) INTO v_open FROM public.style_reports
     WHERE style_id = p_style_id AND status = 'open';

    IF v_open >= c_threshold THEN
      UPDATE public.styles SET moderation_status = 'hidden' WHERE id = p_style_id;
      INSERT INTO public.moderation_actions
        (style_id, style_name, style_owner_id, actor_id, style_version, action, from_status, to_status)
      VALUES (p_style_id, v_style.name, v_style.user_id, NULL, v_style.moderation_version,
              'auto_hide', v_style.moderation_status, 'hidden');
    ELSIF v_style.moderation_status = 'active' THEN
      UPDATE public.styles SET moderation_status = 'under_review' WHERE id = p_style_id;
    ELSE
      -- A new report without a status change still changes the queue item:
      -- bump the version so a moderator decision based on the old view goes stale.
      UPDATE public.styles SET moderation_version = moderation_version + 1 WHERE id = p_style_id;
    END IF;
  END IF;

  -- No report counts in the response (they belong to the moderator view).
  RETURN jsonb_build_object('created', v_created);
END;
$$;
REVOKE ALL ON FUNCTION public.report_style(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_style(UUID, TEXT, TEXT) TO authenticated;
