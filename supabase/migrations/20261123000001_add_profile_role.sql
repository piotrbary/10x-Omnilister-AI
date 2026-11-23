-- =============================================================================
-- US-01 (#14): moderator role
-- Spec: context/changes/style-moderation/specs/US-01-moderator-role.md (v3)
-- =============================================================================

-- 1. Role on the profile. Assigned only out-of-band (SQL editor / service role):
--    update public.profiles set role = 'moderator' where id = '<uuid>';
ALTER TABLE public.profiles
  ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
  CONSTRAINT profiles_role_check CHECK (role IN ('user', 'moderator'));

-- 2. profiles are written only by SECURITY DEFINER triggers and the service role
--    (initial schema). Enforce that with privileges, not just the absence of an
--    RLS UPDATE policy — a future policy must not be able to open up `role`.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;

-- 3. Single source of truth for "is the caller a moderator?" (RLS + RPCs).
--    SECURITY INVOKER is enough: the "profiles select" policy lets a user read
--    their own row. Empty search_path + qualified names (spec §0).
CREATE OR REPLACE FUNCTION public.is_moderator()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'moderator'
  );
$$;
REVOKE ALL ON FUNCTION public.is_moderator() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO authenticated;

-- 4. Shared text normalisation for user comments/notes (US-02, US-04).
--    Trims only [ \t\n\r\f\v] from both ends; '' becomes NULL. Mirrors
--    normText() in src/lib/text.ts — keep both in sync.
CREATE OR REPLACE FUNCTION public.norm_text(t TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT NULLIF(regexp_replace(t, '^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$', '', 'g'), '');
$$;
REVOKE ALL ON FUNCTION public.norm_text(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.norm_text(TEXT) TO authenticated;
