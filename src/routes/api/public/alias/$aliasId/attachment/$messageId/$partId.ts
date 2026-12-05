import { createFileRoute } from "@tanstack/react-router";

// Owner-only attachment download. The path is public, so the handler checks the session itself.
export const Route = createFileRoute("/api/public/alias/$aliasId/attachment/$messageId/$partId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        // Server-only module: loaded here so it never reaches the browser bundle.
        const { serveAliasAttachment } = await import("@/lib/alias-email.server");
        return serveAliasAttachment(request, params);
      },
    },
  },
});
