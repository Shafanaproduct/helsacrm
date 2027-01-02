import { createFileRoute } from "@tanstack/react-router";
import { guardCronRequest } from "@/lib/api/request-guards";

export const Route = createFileRoute("/api/public/hooks/auto-resolve-conversations")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = guardCronRequest(request);
        if (denied) return denied;
        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { scanAndResolveInactiveConversations } = await import(
            "@/lib/inbox/auto-resolve.server"
          );
          const result = await scanAndResolveInactiveConversations(supabaseAdmin);
          return Response.json({ ok: true, ...result });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error("auto-resolve-conversations failed:", message);
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
      GET: async () => Response.json({ ok: true, hint: "POST to run scan" }),
    },
  },
});
