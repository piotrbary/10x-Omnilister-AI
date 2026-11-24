-- US-04 (#17): moderator decision (hide / restore).
-- Spec: context/changes/style-moderation/specs/US-04-moderation-decision.md §2
--
-- moderation_actions, moderation_version and its bump trigger already exist (US-02).
-- Concurrency: FOR UPDATE serialises decisions on one style; the first one bumps
-- moderation_version (trigger), so a second decision made from the same view fails
-- with stale_version even when its transition would be allowed from the new state.

CREATE OR REPLACE FUNCTION public.moderate_style(
  p_style_id UUID, p_action TEXT, p_expected_version INT, p_note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_style public.styles%ROWTYPE;
  v_note  TEXT := public.norm_text(p_note);   -- same normalisation as src/lib/text.ts
  v_to    TEXT;
BEGIN
  IF NOT public.is_moderator() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- Explicit NULL handling: NULL NOT IN (...) is NULL, not TRUE.
  IF p_action IS NULL OR p_action NOT IN ('hide', 'restore') THEN
    RAISE EXCEPTION 'invalid_action' USING ERRCODE = '22023';
  END IF;
  IF p_action = 'hide' AND (v_note IS NULL OR char_length(v_note) NOT BETWEEN 5 AND 1000) THEN
    RAISE EXCEPTION 'invalid_note' USING ERRCODE = '22023';
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 1000 THEN
    RAISE EXCEPTION 'invalid_note' USING ERRCODE = '22023';
  END IF;
  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = '22023';
  END IF;

  -- Moderator visibility is part of the locking query: non-system styles that are
  -- public or under moderation. Someone else's private 'active' style looks missing (404).
  SELECT * INTO v_style FROM public.styles s
   WHERE s.id = p_style_id AND s.user_id IS NOT NULL
     AND (s.is_public OR s.moderation_status <> 'active')
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'style_not_found' USING ERRCODE = 'P0002';
  END IF;
  -- Under the lock: the item must be the one the moderator was looking at.
  IF v_style.moderation_version <> p_expected_version THEN
    RAISE EXCEPTION 'stale_version' USING ERRCODE = '40001';
  END IF;

  v_to := CASE
    WHEN p_action = 'hide'    AND v_style.moderation_status = 'under_review'            THEN 'hidden'
    WHEN p_action = 'restore' AND v_style.moderation_status IN ('under_review', 'hidden') THEN 'active'
  END;
  IF v_to IS NULL THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '55000';
  END IF;

  UPDATE public.styles SET moderation_status = v_to WHERE id = p_style_id;

  IF p_action = 'restore' THEN
    UPDATE public.style_reports SET status = 'resolved', resolved_at = NOW()
     WHERE style_id = p_style_id AND status = 'open';
  END IF;

  INSERT INTO public.moderation_actions
    (style_id, style_name, style_owner_id, actor_id, style_version, action, from_status, to_status, note)
  VALUES (p_style_id, v_style.name, v_style.user_id, auth.uid(), v_style.moderation_version, p_action,
          v_style.moderation_status, v_to, v_note);

  RETURN jsonb_build_object('from', v_style.moderation_status, 'to', v_to);
END;
$$;
REVOKE ALL ON FUNCTION public.moderate_style(UUID, TEXT, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_style(UUID, TEXT, INT, TEXT) TO authenticated;
