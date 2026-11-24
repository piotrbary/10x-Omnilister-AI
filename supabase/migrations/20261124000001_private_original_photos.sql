-- security-notes.md §9 gap 2: original photos were readable by anyone holding a URL
-- (20260601000001 made the bucket public). Make it private again; the app now hands out
-- short-lived signed URLs (src/lib/photo-urls.ts). The owner-only storage policy
-- "original-photos owner" (FOR ALL) still governs reads, writes and signing.
--
-- Rollback (docs/rollback.md): a Worker older than this release builds public URLs, so
-- rolling the Worker back past it also needs a forward migration setting public = true.
UPDATE storage.buckets
SET public = false
WHERE id = 'original-photos';
