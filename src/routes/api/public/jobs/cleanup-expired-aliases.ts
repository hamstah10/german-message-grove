import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Called once a day by the managed schedule; removes expired alias addresses.
export const Route = createFileRoute("/api/public/jobs/cleanup-expired-aliases")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        // Server-only module: loaded here so it never reaches the browser bundle.
        const { cleanupExpiredAliases } = await import("@/lib/alias-email.server");
        try {
          return Response.json({ success: true, ...(await cleanupExpiredAliases()) });
        } catch (error) {
          console.error("[alias-email] cleanup failed", error);
          return Response.json({ success: false }, { status: 500 });
        }
      },
    },
  },
});
