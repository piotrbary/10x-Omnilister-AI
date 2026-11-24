import { describe, it, expect } from "vitest";
import { originalPhotoPath } from "./photo-urls";

const PATH = "11111111-1111-1111-1111-111111111111/obj-1/photo 1.png";

describe("originalPhotoPath", () => {
  it("passes a bare storage path through", () => {
    expect(originalPhotoPath(PATH)).toBe(PATH);
  });

  it("extracts the path from the legacy public URL (URL-encoded)", () => {
    const url = `https://abc.supabase.co/storage/v1/object/public/original-photos/${encodeURI(PATH)}`;
    expect(originalPhotoPath(url)).toBe(PATH);
  });

  it("extracts the path from a signed URL and drops the token", () => {
    const url = `http://127.0.0.1:54321/storage/v1/object/sign/original-photos/${encodeURI(PATH)}?token=abc.def`;
    expect(originalPhotoPath(url)).toBe(PATH);
  });

  it("does not treat another bucket's URL as an original photo", () => {
    const url = "https://abc.supabase.co/storage/v1/object/public/transformed-photos/x/y.png";
    expect(originalPhotoPath(url)).toBe(url);
  });
});
