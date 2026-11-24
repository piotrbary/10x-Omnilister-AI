import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { ReportInput } from "@/lib/style-moderation";

// US-02 (#15): report someone else's public style. All rules (visibility, own /
// system style, one open report per user, auto-hide at 3) live in the
// report_style() RPC — this handler validates input and maps errors to HTTP.

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const RPC_ERRORS: Record<string, [number, string]> = {
  style_not_found: [404, "style_not_found"],
  cannot_report_own_style: [400, "cannot_report_own_style"],
  cannot_report_system_style: [400, "cannot_report_system_style"],
  unauthorized: [401, "unauthorized"],
};

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) return json(401, { error: "unauthorized" });

  const styleId = z.string().uuid().safeParse(context.params.styleId);
  if (!styleId.success) return json(400, { error: "invalid_style_id" });

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const input = ReportInput.safeParse(body);
  if (!input.success) return json(400, { error: "invalid_input", details: input.error.flatten() });

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return json(503, { error: "service_unavailable" });

  const { data, error } = await supabase.rpc("report_style", {
    p_style_id: styleId.data,
    p_reason: input.data.reason,
    p_comment: input.data.comment ?? undefined,
  });

  if (error) {
    const mapped = RPC_ERRORS[error.message];
    if (mapped) return json(mapped[0], { error: mapped[1] });
    if (error.code === "23514") return json(400, { error: "invalid_input" }); // CHECK constraint
    return json(500, { error: "internal_error" }); // never leak raw DB messages
  }

  const created = (data as { created?: boolean } | null)?.created === true;
  return json(created ? 201 : 200, { ok: true });
};
