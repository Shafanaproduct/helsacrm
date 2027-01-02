/**
 * End a visitor-owned widget session before presenting post-chat feedback.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { verifyVisitor, checkWidgetRate } from "@/lib/widget/widget-runtime.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

const BodySchema = z.object({
  sessionId: z.string().uuid(),
  visitorToken: z.string().min(10).max(200),
});

export const Route = createFileRoute("/api/public/widget/end")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      POST: async ({ request }) => {
        const ip =
          request.headers.get("cf-connecting-ip") ??
          request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
          "unknown";
        if (!checkWidgetRate(`end:${ip}`, 10)) return json(429, { error: "Too many attempts" });

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json(400, { error: "Invalid JSON" });
        }
        const parsed = BodySchema.safeParse(body);
        if (!parsed.success) return json(400, { error: "Invalid input" });

        const { sessionId, visitorToken } = parsed.data;
        if (!verifyVisitor(sessionId, visitorToken)) return json(401, { error: "Invalid session" });

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
        const { error } = await supabaseAdmin
          .from("chatbot_sessions")
          .update({ status: "closed", last_message_at: new Date().toISOString() })
          .eq("id", sessionId)
          .in("status", ["active", "handed_off"]);
        if (error) return json(500, { error: "Could not end chat session" });
        return json(200, { ok: true });
      },
    },
  },
});
