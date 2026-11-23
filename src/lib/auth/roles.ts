export type Role = "user" | "moderator";

/** Routes reserved for moderators. Pages and API share the same gate in middleware. */
export const MODERATOR_ROUTES = ["/moderation", "/api/moderation"] as const;

/**
 * True when `path` is `base` itself or lives under it (`base/…`).
 * Plain `startsWith` would also match `/moderationXYZ`.
 */
export function isUnder(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

export function isModeratorRoute(path: string): boolean {
  return MODERATOR_ROUTES.some((base) => isUnder(path, base));
}

export function isModerator(locals: Pick<App.Locals, "role">): boolean {
  return locals.role === "moderator";
}

/** Maps the raw `profiles.role` value to a Role; anything unexpected is treated as `user`. */
export function toRole(value: unknown): Role {
  return value === "moderator" ? "moderator" : "user";
}
