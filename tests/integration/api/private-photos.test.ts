import { describe, it, expect, afterAll } from "vitest";
import type { APIContext } from "astro";
import { SUPABASE_URL } from "astro:env/server";
import { GET as listPhotos, POST as confirmUpload } from "@/pages/api/objects/[objectId]/photos/index";
import { signOriginalPhotoUrls } from "@/lib/photo-urls";
import { cookieHeaderFor, signInAs, TEST_USERS, uniqueId, withSql } from "../setup";

// security-notes.md §9 gap 2 (fixed): the original-photos bucket is private. Owners get
// short-lived signed URLs from the API; the old public URL no longer serves the file,
// and another user cannot sign someone else's path. Real local Supabase Storage.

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

    // Confirm upload through the real handler: stores the path, returns a signed URL.
    const confirmed = await confirmUpload(
      await ctx(object.id, { path, fileName: "p.png", mimeType: "image/png", fileSize: PNG.byteLength }),
    );
    expect(confirmed.status).toBe(201);
    const { photo } = (await confirmed.json()) as { photo: { originalUrl: string } };
    expect(photo.originalUrl).toContain("/storage/v1/object/sign/original-photos/");

    // Listing returns a signed URL too, and it serves the image.
    const listed = (await (await listPhotos(await ctx(object.id))).json()) as { photos: { originalUrl: string }[] };
    expect(listed.photos).toHaveLength(1);
    const signedUrl = listed.photos[0]?.originalUrl ?? "";
    expect(signedUrl).toContain("token=");
    const ok = await fetch(signedUrl);
    expect(ok.status).toBe(200);
    expect(new Uint8Array(await ok.arrayBuffer())).toEqual(PNG);

    // The old-style public URL no longer serves the file.
    const publicUrl = `${SUPABASE_URL ?? ""}/storage/v1/object/public/original-photos/${path}`;
    expect((await fetch(publicUrl)).status).not.toBe(200);

    // B cannot sign A's path (storage RLS), so B gets no URL at all.
    const b = await signInAs("B");
    expect((await signOriginalPhotoUrls(b, [path])).size).toBe(0);
  });
});
