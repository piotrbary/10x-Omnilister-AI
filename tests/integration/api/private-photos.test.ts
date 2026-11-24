import { describe, it, expect, afterAll } from "vitest";
import type { APIContext } from "astro";
import { SUPABASE_URL } from "astro:env/server";
import { GET as listPhotos, POST as confirmUpload } from "@/pages/api/objects/[objectId]/photos/index";
import { GET as getOriginal } from "@/pages/api/photos/[photoId]/original";
import { signOriginalPhotoUrls } from "@/lib/photo-urls";
import { cookieHeaderFor, signInAs, TEST_USERS, uniqueId, withSql } from "../setup";

// security-notes.md §5b: the original-photos bucket is private. Pages and APIs give the
// owner a stable URL (/api/photos/[id]/original) that checks ownership and is cacheable
// in the browser; the old public URL no longer serves the file, and another user can
// neither sign the path nor read it through the endpoint. Real local Supabase Storage.

const noopCookies = { get: () => undefined, set: () => undefined, delete: () => undefined, has: () => false };
// 1×1 transparent PNG
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

const cleanup: (() => Promise<void>)[] = [];
afterAll(async () => {
  for (const fn of cleanup.reverse()) await fn();
});

async function ctx(objectId: string, body?: unknown): Promise<APIContext> {
  const headers = new Headers({ Cookie: await cookieHeaderFor("A") });
  const init: RequestInit = { method: body === undefined ? "GET" : "POST", headers };
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(body);
  }
  return {
    request: new Request(`http://localhost/api/objects/${objectId}/photos`, init),
    params: { objectId },
    cookies: noopCookies,
    locals: { user: { id: TEST_USERS.A.id } },
  } as unknown as APIContext;
}

async function originalCtx(who: "A" | "B" | null, photoId: string): Promise<APIContext> {
  const headers = new Headers(who ? { Cookie: await cookieHeaderFor(who) } : {});
  return {
    request: new Request(`http://localhost/api/photos/${photoId}/original`, { headers }),
    params: { photoId },
    cookies: noopCookies,
    locals: { user: who ? { id: TEST_USERS[who].id } : null },
  } as unknown as APIContext;
}

describe("private original-photos bucket", () => {
  it("bucket is not public", async () => {
    const isPublic = await withSql(async (sql) => {
      const r = await sql.query<{ public: boolean }>("select public from storage.buckets where id = 'original-photos'");
      return r.rows[0]?.public;
    });
    expect(isPublic).toBe(false);
  });

  it("owner gets a working signed URL; the public URL and other users get nothing", async () => {
    const a = await signInAs("A");
    const { data: object, error: objErr } = await a
      .from("objects")
      .insert({ user_id: TEST_USERS.A.id, name: uniqueId("private-photo") })
      .select("id")
      .single();
    if (objErr) throw new Error(objErr.message);
    cleanup.push(async () => {
      await a.from("objects").delete().eq("id", object.id);
    });

    const path = `${TEST_USERS.A.id}/${object.id}/${uniqueId("p")}.png`;
    const upload = await a.storage.from("original-photos").upload(path, PNG, { contentType: "image/png" });
    expect(upload.error).toBeNull();
    cleanup.push(async () => {
      await a.storage.from("original-photos").remove([path]);
    });

    // Confirm upload through the real handler: stores the path, returns the stable URL.
    const confirmed = await confirmUpload(
      await ctx(object.id, { path, fileName: "p.png", mimeType: "image/png", fileSize: PNG.byteLength }),
    );
    expect(confirmed.status).toBe(201);
    const { photo } = (await confirmed.json()) as { photo: { id: string; originalUrl: string } };
    expect(photo.originalUrl).toBe(`/api/photos/${photo.id}/original`);

    // Listing returns the same stable URL (no per-request token → browser cache works).
    const listed = (await (await listPhotos(await ctx(object.id))).json()) as { photos: { originalUrl: string }[] };
    expect(listed.photos.map((p) => p.originalUrl)).toEqual([`/api/photos/${photo.id}/original`]);

    // The endpoint serves the owner's bytes with a private, long-lived cache policy.
    const owner = await getOriginal(await originalCtx("A", photo.id));
    expect(owner.status).toBe(200);
    expect(owner.headers.get("Content-Type")).toBe("image/png");
    expect(owner.headers.get("Cache-Control")).toBe("private, max-age=604800, immutable");
    expect(new Uint8Array(await owner.arrayBuffer())).toEqual(PNG);

    // Another seller and a guest get nothing; a malformed id is refused.
    const other = await getOriginal(await originalCtx("B", photo.id));
    expect(other.status).toBe(404);
    expect(other.headers.get("Cache-Control")).toBe("no-store");
    expect((await getOriginal(await originalCtx(null, photo.id))).status).toBe(401);
    expect((await getOriginal(await originalCtx("A", "not-a-uuid"))).status).toBe(400);

    // Server-side signing still works for the owner (used for AI providers).
    const signed = (await signOriginalPhotoUrls(a, [path])).get(path) ?? "";
    expect((await fetch(signed)).status).toBe(200);

    // The old-style public URL no longer serves the file.
    const publicUrl = `${SUPABASE_URL ?? ""}/storage/v1/object/public/original-photos/${path}`;
    expect((await fetch(publicUrl)).status).not.toBe(200);

    // B cannot sign A's path (storage RLS), so B gets no URL at all.
    const b = await signInAs("B");
    expect((await signOriginalPhotoUrls(b, [path])).size).toBe(0);
  });
});
