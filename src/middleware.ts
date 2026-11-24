import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";
import { isModeratorRoute, isUnder, toRole } from "@/lib/auth/roles";
import { getLimiter, rateLimitedResponse, rateLimitKey, rateLimitRule } from "@/lib/rate-limit";

// Route protection lives here only (AGENTS.md hard rule) — never per page.
const PROTECTED_ROUTES = ["/dashboard", "/objects", "/moderation"];

const json = (status: number, error: string): Response =>
  new Response(JSON.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });

const page = (status: number, title: string, message: string): Response =>
  new Response(
    `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${title}</title></head>` +
      `<body style="font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem">` +
      `<h1>${title}</h1><p>${message}</p><p><a href="/objects">Wróć do moich obiektów</a></p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = createClient(context.request.headers, context.cookies);
  context.locals.user = null;
  context.locals.role = null;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    context.locals.user = user ?? null;

    if (user) {
      const { data, error } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (error) {
        context.locals.roleError = true; // fail closed on moderator routes below
      } else {
        context.locals.role = toRole(data?.role);
      }
    }
  }

  const path = context.url.pathname;
  const isApi = isUnder(path, "/api");

  // Costly / brute-forceable endpoints (src/lib/rate-limit.ts). Fails open when the
  // binding is missing or errors: availability over protection for these limits.
  const rule = rateLimitRule(context.request.method, path);
  if (rule) {
    try {
      const limiter = await getLimiter(rule.limiter);
      if (limiter) {
        const key = rateLimitKey(
          rule,
          context.request.headers.get("CF-Connecting-IP"),
          context.locals.user?.id ?? null,
        );
        if (key) {
          const { success } = await limiter.limit({ key });
          if (!success) return rateLimitedResponse(context.request);
        }
      }
    } catch (err) {
      console.error("rate limit check failed", err);
    }
  }

  if (isModeratorRoute(path)) {
    if (!context.locals.user) {
      return isApi ? json(401, "unauthorized") : context.redirect("/auth/signin");
    }
    if (context.locals.roleError) {
      return isApi
        ? json(503, "role_unavailable")
        : page(503, "Usługa chwilowo niedostępna", "Nie udało się sprawdzić uprawnień. Spróbuj za chwilę.");
    }
    if (context.locals.role !== "moderator") {
      return isApi
        ? json(403, "forbidden")
        : page(403, "Brak uprawnień", "Ta strona jest dostępna tylko dla moderatorów.");
    }
  }

  if (PROTECTED_ROUTES.some((route) => isUnder(path, route)) && !context.locals.user) {
    return context.redirect("/auth/signin");
  }

  return next();
});
