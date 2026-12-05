import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { cleanupExpiredAliases } from "@/lib/alias-email.server";

// Called once a day by the managed schedule; removes expired alias addresses.
export const Route = createFileRoute("/api/public/jobs/cleanup-expired-aliases")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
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
