import { createFileRoute } from "@tanstack/react-router";

// Read by the Telegram Mini App (own container): active services with their sale price, nothing else.
export const Route = createFileRoute("/api/public/mini-app/services")({
  server: {
    handlers: {
      GET: async () => {
        // Server-only module: loaded here so it never reaches the browser bundle.
        const { loadActiveMiniAppServices } = await import("@/lib/mini-app-services.server");
        try {
          return Response.json(
            { services: await loadActiveMiniAppServices() },
            { headers: { "Cache-Control": "no-store" } },
          );
        } catch (error) {
          console.error("[mini-app] services could not be read", error);
          return Response.json({ error: "Leistungen nicht verfügbar" }, { status: 503 });
        }
      },
    },
  },
});
