import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { PROVIDER_URL_TTL_SECONDS, signOriginalPhotoUrl } from "@/lib/photo-urls";

// GET /api/photos/[photoId]/original — the owner's original photo at a stable URL.
//
// The original-photos bucket is private. Handing the browser a fresh signed URL on every
// page load made it re-download every original each time (new token → cache miss).
// This endpoint keeps one URL per photo, checks ownership (RLS + user_id) on every
// request, and streams the file with a long *private* cache lifetime: stored files never
// change (each upload gets a new random name), so the browser may reuse it.

const CACHE_CONTROL = "private, max-age=604800, immutable"; // 7 days, this browser only

const json = (status: number, error: string): Response =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const GET: APIRoute = async (context) => {
  const user = context.locals.user;
  if (!user) return json(401, "unauthorized");

  const photoId = z.uuid().safeParse(context.params.photoId);
  if (!photoId.success) return json(400, "invalid_photo_id");

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return json(503, "service_unavailable");

  const { data: photo } = await supabase
    .from("photos")
    .select("original_url, mime_type")
    .eq("id", photoId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!photo) return json(404, "photo_not_found"); // someone else's photo looks missing

  let upstream: Response;
  try {
    upstream = await fetch(await signOriginalPhotoUrl(supabase, photo.original_url, PROVIDER_URL_TTL_SECONDS));
  } catch {
    return json(502, "storage_unavailable");
  }
  if (!upstream.ok || !upstream.body) return json(upstream.status === 404 ? 404 : 502, "storage_unavailable");

  const headers = new Headers({
    "Content-Type": upstream.headers.get("Content-Type") ?? photo.mime_type,
    "Cache-Control": CACHE_CONTROL,
    "X-Content-Type-Options": "nosniff",
  });
  const length = upstream.headers.get("Content-Length");
  if (length) headers.set("Content-Length", length);
  const etag = upstream.headers.get("ETag");
  if (etag) headers.set("ETag", etag);

  return new Response(upstream.body, { status: 200, headers });
};
