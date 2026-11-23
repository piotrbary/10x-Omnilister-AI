import { describe, it, expect } from "vitest";
import { isModerator, isModeratorRoute, isUnder, toRole } from "./roles";

describe("isUnder", () => {
  it.each([
    ["/moderation", "/moderation", true],
    ["/moderation/", "/moderation", true],
    ["/moderation/queue", "/moderation", true],
    ["/moderationx", "/moderation", false],
    ["/moderation-old", "/moderation", false],
    ["/objects", "/moderation", false],
  ])("isUnder(%s, %s) = %s", (path, base, expected) => {
    expect(isUnder(path, base)).toBe(expected);
  });
});

describe("isModeratorRoute", () => {
  it("covers the page and the API namespace, nothing else", () => {
    expect(isModeratorRoute("/moderation")).toBe(true);
    expect(isModeratorRoute("/api/moderation/queue")).toBe(true);
    expect(isModeratorRoute("/api/moderations")).toBe(false);
    expect(isModeratorRoute("/api/styles")).toBe(false);
  });
});

describe("isModerator / toRole", () => {
  it("only the exact 'moderator' value grants the role", () => {
    expect(isModerator({ role: "moderator" })).toBe(true);
    expect(isModerator({ role: "user" })).toBe(false);
    expect(isModerator({ role: null })).toBe(false);
  });

  it("maps unknown / missing profile values to 'user'", () => {
    expect(toRole("moderator")).toBe("moderator");
    expect(toRole("user")).toBe("user");
    expect(toRole("admin")).toBe("user");
    expect(toRole(undefined)).toBe("user");
    expect(toRole(null)).toBe("user");
  });
});
