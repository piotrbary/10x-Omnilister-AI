import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { isModerator } from "@/lib/auth/roles";
import { DecisionInput } from "@/lib/style-moderation";

// US-04 (#17): POST /api/moderation/styles/[styleId]/decision
// Body: { action: "hide" | "restore", version: int, note?: string }
// All rules (role, visibility, transition, optimistic version) live in moderate_style();
// this handler validates input and maps RPC errors to HTTP (spec §4).

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const RPC_ERRORS: Partial<Record<string, [number, string]>> = {
  forbidden: [403, "forbidden"],
  style_not_found: [404, "style_not_found"],
  invalid_transition: [409, "invalid_transition"],
  stale_version: [409, "stale_version"],
  invalid_action: [400, "invalid_input"],
  invalid_note: [400, "invalid_input"],
  invalid_input: [400, "invalid_input"],
};

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) return json(401, { error: "unauthorized" });
  if (!isModerator(context.locals)) return json(403, { error: "forbidden" });

  const styleId = z.uuid().safeParse(context.params.styleId);
  if (!styleId.success) return json(400, { error: "invalid_style_id" });

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const input = DecisionInput.safeParse(body);
  if (!input.success) return json(400, { error: "invalid_input" });

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return json(503, { error: "service_unavailable" });

  const { data, error } = await supabase.rpc("moderate_style", {
    p_style_id: styleId.data,
    p_action: input.data.action,
    p_expected_version: input.data.version,
    p_note: input.data.note ?? undefined,
  });

  if (error) {
    const mapped = RPC_ERRORS[error.message];
    if (mapped) return json(mapped[0], { error: mapped[1] });
    return json(500, { error: "internal_error" }); // never leak raw DB messages
  }

  return json(200, data);
};
