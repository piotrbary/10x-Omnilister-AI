import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { isModerator } from "@/lib/auth/roles";
import { nextOffset, parseQueueQuery, type QueueItem, type QueueResponse } from "@/lib/moderation-queue";

// US-03 (#16): GET /api/moderation/queue?status=under_review|hidden&offset=N
// Middleware already gates /api/moderation (401 guest, 403 non-moderator); the
// handler checks again (defence in depth) and the RPC checks the role a third time.

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

export const GET: APIRoute = async (context) => {
  if (!context.locals.user) return json(401, { error: "unauthorized" });
  if (!isModerator(context.locals)) return json(403, { error: "forbidden" });

  const query = parseQueueQuery(new URL(context.request.url).searchParams);
  if (!query.ok) return json(400, { error: query.error });

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return json(503, { error: "service_unavailable" });

  const { data, error } = await supabase.rpc("moderation_queue", { p_status: query.status, p_offset: query.offset });
  if (error) {
    if (error.message === "forbidden") return json(403, { error: "forbidden" });
    return json(500, { error: "internal_error" }); // never leak raw DB messages
  }

  const result = data as unknown as { items: QueueItem[]; truncated: boolean };
  const body: QueueResponse = { items: result.items, next_offset: nextOffset(query.offset, result.truncated) };
  return json(200, body, result.truncated ? { "X-Truncated": "true" } : {});
};
