import type { APIRoute } from "astro";
import { findOverrideAttempt, PROMPT_REJECTED } from "@/lib/prompt-safety";
import { z } from "zod";
import { createClient } from "@/lib/supabase";

const VALID_CATEGORIES = ["car", "real-estate", "item"] as const;

const CreateStyleSchema = z.object({
  name: z.string().min(1).max(80),
  category: z.enum(VALID_CATEGORIES),
  prompt: z.string().min(10).max(2000),
  description: z.string().max(300).optional(),
  is_public: z.boolean().optional().default(false),
});

export const GET: APIRoute = async (context) => {
  const user = context.locals.user;
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const url = new URL(context.request.url);
  const category = url.searchParams.get("category");
  const publicOnly = url.searchParams.get("public_only") === "true";

  if (!category || !VALID_CATEGORIES.includes(category as (typeof VALID_CATEGORIES)[number])) {
    return new Response(JSON.stringify({ error: "category is required and must be one of: car, real-estate, item" }), {
      status: 400,
    });
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return new Response(JSON.stringify({ error: "Service unavailable" }), { status: 503 });
  }

  let query = supabase
    .from("styles")
    .select("id, name, category, prompt, description, is_public, usage_count, moderation_status, user_id, created_at")
    .eq("category", category)
    .order("usage_count", { ascending: false })
    .order("created_at", { ascending: false });

  if (publicOnly) {
    query = query.eq("is_public", true);
  }

  const { data, error } = await query;

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  // US-02: which of THESE styles did the caller report (open reports only)? Filtered by
  // reporter AND by the ids on this page, so PostgREST's max_rows can't drop flags.
  const rows = data ?? [];
  const reportedByMe = new Set<string>();
  if (rows.length > 0) {
    const { data: mine, error: reportsError } = await supabase
      .from("style_reports")
      .select("style_id")
      .eq("status", "open")
      .eq("reporter_user_id", user.id)
      .in(
        "style_id",
        rows.map((row) => row.id),
      );
    if (reportsError) {
      return new Response(JSON.stringify({ error: "internal_error" }), { status: 500 });
    }
    for (const report of mine) reportedByMe.add(report.style_id);
  }

  const styles = rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    prompt: row.prompt,
    description: row.description,
    is_public: row.is_public,
    usage_count: row.usage_count,
    is_mine: row.user_id === user.id,
    is_system: row.user_id === null,
    reported_by_me: reportedByMe.has(row.id),
    // Moderation state is the author's business only (others never see hidden styles).
    moderation_status: row.user_id === user.id ? row.moderation_status : undefined,
    created_at: row.created_at,
  }));

  return new Response(JSON.stringify({ styles }), { status: 200 });
};

export const POST: APIRoute = async (context) => {
  const user = context.locals.user;
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), { status: 400 });
  }

  const parsed = CreateStyleSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: parsed.error.flatten() }), { status: 400 });
  }

  const { name, category, prompt, description, is_public } = parsed.data;

  // Styles can be shared with every seller: refuse instruction-override text up front
  // (security-notes.md §11.2). Plain style descriptions pass.
  if ([name, prompt, description].some((text) => findOverrideAttempt(text))) {
    return new Response(JSON.stringify({ error: PROMPT_REJECTED }), { status: 400 });
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return new Response(JSON.stringify({ error: "Service unavailable" }), { status: 503 });
  }

  const { data, error } = await supabase
    .from("styles")
    .insert({ name, category, prompt, description: description ?? null, is_public, user_id: user.id })
    .select("id, name, category, prompt, description, is_public, usage_count, created_at")
    .single();

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ style: data }), { status: 201 });
};
