import { describe, it, expect } from "vitest";
import { nextOffset, parseQueueQuery, QUEUE_PAGE_SIZE } from "./moderation-queue";

const q = (s: string) => parseQueueQuery(new URLSearchParams(s));

describe("parseQueueQuery", () => {
  it("defaults to under_review, offset 0", () => {
    expect(q("")).toEqual({ ok: true, status: "under_review", offset: 0 });
    expect(q("status=&offset=")).toEqual({ ok: true, status: "under_review", offset: 0 });
  });

  it("accepts hidden and a non-negative integer offset", () => {
    expect(q("status=hidden&offset=100")).toEqual({ ok: true, status: "hidden", offset: 100 });
  });

  it.each(["active", "HIDDEN", "under_review "])("rejects status %j", (status) => {
    expect(q(`status=${encodeURIComponent(status)}`)).toEqual({ ok: false, error: "invalid_status" });
  });

  it.each(["-1", "1.5", "abc", "1e400"])("rejects offset %j", (offset) => {
    expect(q(`offset=${offset}`)).toEqual({ ok: false, error: "invalid_offset" });
  });
});

describe("nextOffset", () => {
  it("advances by one page only when the RPC truncated", () => {
    expect(QUEUE_PAGE_SIZE).toBe(100);
    expect(nextOffset(0, true)).toBe(100);
    expect(nextOffset(100, true)).toBe(200);
    expect(nextOffset(0, false)).toBeNull();
  });
});
