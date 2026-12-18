import { createFileRoute } from "@tanstack/react-router";

const unavailable = () => Response.json({ error: "Leistungen nicht verfügbar" }, { status: 503 });
const reply = (body: object) => Response.json(body, { headers: { "Cache-Control": "no-store" } });

// Only the Mini App's server knows MINI_APP_TOKEN; without it nobody can look up a customer's own prices.
async function fromMiniApp(request: Request): Promise<boolean> {
  const secret = process.env["MINI_APP_TOKEN"];
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!secret || !token) return false;
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(token), digest(secret));
}

// Read by the Telegram Mini App (own container): active services with their sale price, nothing else.
export const Route = createFileRoute("/api/public/mini-app/services")({
  server: {
    handlers: {
      // Standard prices.
      GET: async () => {
        // Server-only module: loaded here so it never reaches the browser bundle.
        const { loadActiveMiniAppServices } = await import("@/lib/mini-app-services.server");
        try {
          return reply({ services: await loadActiveMiniAppServices() });
        } catch (error) {
          console.error("[mini-app] services could not be read", error);
          return unavailable();
        }
      },
      // Customer and prices for one number; the phone number travels in the body so it never lands in access logs.
      POST: async ({ request }) => {
        if (!(await fromMiniApp(request)))
          return Response.json({ error: "Kein Zugriff" }, { status: 401 });
        const body = (await request.json().catch(() => null)) as { phone?: unknown } | null;
        const { normalizePhone } = await import("@/lib/mini-app-services");
        const phone = typeof body?.phone === "string" ? normalizePhone(body.phone) : null;
        if (!phone) return Response.json({ error: "Ungültige Nummer" }, { status: 400 });
        const { loadServicesForCustomer } = await import("@/lib/mini-app-services.server");
        try {
          return reply(await loadServicesForCustomer(phone));
        } catch (error) {
          console.error("[mini-app] customer prices could not be read", error);
          return unavailable();
        }
      },
    },
  },
});
