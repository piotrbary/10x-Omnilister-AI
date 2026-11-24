import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.generated";

// The original-photos bucket is private (migration 20261124000001). `photos.original_url`
// keeps whatever was stored at upload time — older rows hold the old public URL, newer
// ones may hold the bare storage path — so every reader goes through these helpers and
// hands out short-lived signed URLs instead.

export const ORIGINAL_PHOTOS_BUCKET = "original-photos";

/** Signed URLs for <img> tags: long enough for an editing session. */
export const DISPLAY_URL_TTL_SECONDS = 60 * 60;
/** Signed URLs handed to an AI provider: only as long as the call needs. */
export const PROVIDER_URL_TTL_SECONDS = 5 * 60;

const MARKERS = [
  `/storage/v1/object/public/${ORIGINAL_PHOTOS_BUCKET}/`,
  `/storage/v1/object/sign/${ORIGINAL_PHOTOS_BUCKET}/`,
  `/storage/v1/object/${ORIGINAL_PHOTOS_BUCKET}/`,
];

/** Storage path (`{user_id}/{object_id}/{file}`) from a stored public/signed URL or a bare path. */
export function originalPhotoPath(stored: string): string {
  for (const marker of MARKERS) {
    const index = stored.indexOf(marker);
    if (index >= 0) {
      const rest = stored.slice(index + marker.length).split("?")[0] ?? "";
      return decodeURIComponent(rest);
    }
  }
  return stored;
}

type Client = SupabaseClient<Database>;

/**
 * Signs many stored values in one request. Returns stored value → signed URL; values that
 * could not be signed are missing from the map (the caller decides the fallback).
 */
export async function signOriginalPhotoUrls(
  supabase: Client,
  stored: string[],
  ttlSeconds = DISPLAY_URL_TTL_SECONDS,
): Promise<Map<string, string>> {
  const unique = [...new Set(stored)];
  const result = new Map<string, string>();
  if (unique.length === 0) return result;

  const { data, error } = await supabase.storage
    .from(ORIGINAL_PHOTOS_BUCKET)
    .createSignedUrls(unique.map(originalPhotoPath), ttlSeconds);
  if (error) return result;

  // Same order as the input; failed entries come back without a URL.
  data.forEach((entry, index) => {
    if (entry.signedUrl) result.set(unique[index], entry.signedUrl);
  });
  return result;
}

/** Signs one stored value; throws when the photo cannot be signed (for server-side AI calls). */
export async function signOriginalPhotoUrl(
  supabase: Client,
  stored: string,
  ttlSeconds = PROVIDER_URL_TTL_SECONDS,
): Promise<string> {
  const signed = (await signOriginalPhotoUrls(supabase, [stored], ttlSeconds)).get(stored);
  if (!signed) throw new Error("Could not sign original photo URL");
  return signed;
}

/** Replaces `originalUrl` on photo records with signed display URLs ("" if signing failed). */
export async function withSignedOriginals<T extends { originalUrl: string }>(
  supabase: Client,
  photos: T[],
): Promise<T[]> {
  const signed = await signOriginalPhotoUrls(
    supabase,
    photos.map((p) => p.originalUrl),
  );
  return photos.map((p) => ({ ...p, originalUrl: signed.get(p.originalUrl) ?? "" }));
}
