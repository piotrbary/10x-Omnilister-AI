-- US-03 (#16): moderation queue.
-- Spec: context/changes/style-moderation/specs/US-03-moderation-queue.md §1
--
-- The moderator gets NO new SELECT policy on styles / style_reports (that would
-- expose reporter_user_id and other people's private styles). The queue is read
-- through this one function, which checks the role and returns only QueueItem fields.

CREATE OR REPLACE FUNCTION public.moderation_queue(p_status TEXT DEFAULT 'under_review', p_offset INT DEFAULT 0)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_items JSONB;
  c_limit CONSTANT INT := 100;  -- QUEUE_PAGE_SIZE in src/lib/moderation-queue.ts
BEGIN
  IF NOT public.is_moderator() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('under_review', 'hidden') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;
  IF p_offset IS NULL OR p_offset < 0 THEN
    RAISE EXCEPTION 'invalid_offset' USING ERRCODE = '22023';
  END IF;

  -- Aggregate, sort and limit in SQL, before truncating. LEFT JOIN keeps styles
  -- with 0 open reports (reports = [], oldest_report_at = null). One extra row
  -- (c_limit + 1) tells us whether there is a next page.
  WITH agg AS (
    SELECT s.id, s.name, s.category, s.prompt, s.description, s.user_id, s.moderation_status,
           s.moderation_version, s.created_at,
           count(r.id)       AS open_reports,
           min(r.created_at) AS oldest_report_at,
           coalesce(jsonb_agg(jsonb_build_object(
               'reason', r.reason, 'comment', r.comment, 'created_at', r.created_at)
             ORDER BY r.created_at) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS reports
      FROM public.styles s
      LEFT JOIN public.style_reports r ON r.style_id = s.id AND r.status = 'open'
     WHERE s.moderation_status = p_status
       AND s.user_id IS NOT NULL            -- system presets are never moderated
     GROUP BY s.id
     ORDER BY open_reports DESC, oldest_report_at ASC NULLS LAST, s.created_at ASC, s.id ASC
     LIMIT c_limit + 1 OFFSET p_offset
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'name', name, 'category', category, 'prompt', prompt, 'description', description,
           'author_short_id', left(user_id::text, 8),
           'moderation_status', moderation_status, 'version', moderation_version,
           'open_reports', open_reports, 'oldest_report_at', oldest_report_at,
           'reports', reports)
         ORDER BY open_reports DESC, oldest_report_at ASC NULLS LAST, created_at ASC, id ASC), '[]'::jsonb)
    INTO v_items FROM agg;

  RETURN jsonb_build_object(
    'items',     (SELECT coalesce(jsonb_agg(e ORDER BY i), '[]'::jsonb)
                    FROM (SELECT e, i FROM jsonb_array_elements(v_items) WITH ORDINALITY t(e, i)
                          WHERE i <= c_limit) x),
    'truncated', jsonb_array_length(v_items) > c_limit);
END;
$$;
REVOKE ALL ON FUNCTION public.moderation_queue(TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderation_queue(TEXT, INT) TO authenticated;
