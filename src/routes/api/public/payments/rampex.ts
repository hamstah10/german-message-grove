import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { rampexPaymentMatches } from "@/lib/sms-rules";

// Public by design: Rampex sends no session. Security is the signature check below,
// and a completed payment is confirmed once more with Rampex before anything is bought.

const eventSchema = z.object({
  event: z.string().min(1).max(100),
  link_id: z.string().min(1).max(255),
  txid_in: z.string().max(255).optional(),
});

async function handleEvent(payload: z.infer<typeof eventSchema>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("id, price_cents, currency, payment_status")
    .eq("rampex_link_id", payload.link_id)
    .eq("payment_provider", "rampex")
    .maybeSingle();
  if (error) throw new Error(`Could not load order: ${error.message}`);
  if (!order) {
    // Not a number order: the link may belong to an eSIM order, which has its own table and fulfilment.
    const { handleEsimRampexEvent } = await import("@/lib/esim-orders.server");
    if (await handleEsimRampexEvent(payload)) return;
    const { handleAliasRampexEvent } = await import("@/lib/alias-orders.server");
    if (await handleAliasRampexEvent(payload)) return;
    const { handleProxyRampexEvent } = await import("@/lib/proxy-orders.server");
    if (await handleProxyRampexEvent(payload)) return;
    console.error("[rampex-webhook] event does not match an order", payload.link_id);
    return;
  }

  // Audit trail; a repeated delivery hits the primary key and is simply skipped here.
  const suffix = payload.event === "payment.extra_deposit" ? `:${payload.txid_in ?? "?"}` : "";
  await supabaseAdmin.from("payment_events").upsert(
    {
      event_id: `rampex:${payload.link_id}:${payload.event}${suffix}`,
      event_type: payload.event,
      environment: "live",
      order_id: order.id,
    },
    { onConflict: "event_id", ignoreDuplicates: true },
  );

  const now = new Date().toISOString();
  if (payload.event === "payment.expired") {
    await supabaseAdmin
      .from("orders")
      .update({ payment_status: "expired", updated_at: now })
      .eq("id", order.id)
      .eq("payment_status", "pending");
    return;
  }
  if (payload.event !== "payment.completed") return;

  const { getRampexStatus } = await import("@/lib/rampex.server");
  const status = await getRampexStatus(payload.link_id);
  if (status.status !== "completed") {
    console.error("[rampex-webhook] Rampex does not confirm the payment", order.id, status.status);
    return;
  }

  if (!rampexPaymentMatches(status, { priceCents: order.price_cents, currency: order.currency })) {
    console.error("[rampex-webhook] paid amount does not match the order", order.id);
    await supabaseAdmin
      .from("orders")
      .update({
        payment_status: "paid",
        fulfillment_status: "needs_review",
        error_code: "amount_mismatch",
        error_message: "Der bezahlte Betrag passt nicht zur Bestellung.",
        updated_at: now,
      })
      .eq("id", order.id)
      .eq("fulfillment_status", "none");
    return;
  }

  const { error: paidError } = await supabaseAdmin
    .from("orders")
    .update({ payment_status: "paid", updated_at: now })
    .eq("id", order.id)
    .neq("payment_status", "paid");
  if (paidError) throw new Error(`Could not mark order paid: ${paidError.message}`);

  // Safe to call on every delivery: only the first caller claims the order and buys.
  const { fulfillPaidOrder } = await import("@/lib/fulfillment.server");
  await fulfillPaidOrder(order.id);
}

export const Route = createFileRoute("/api/public/payments/rampex")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["RAMPEX_WEBHOOK_SECRET"];
        if (!secret) {
          console.error("[rampex-webhook] webhook secret is not configured");
          return new Response("Not configured", { status: 503 });
        }
        const rawBody = await request.text();
        const signature =
          request.headers.get("x-rampex-signature") ?? request.headers.get("x-webhook-signature");
        const { verifyRampexSignature } = await import("@/lib/rampex.server");
        if (!(await verifyRampexSignature(rawBody, signature, secret))) {
          return new Response("Invalid signature", { status: 401 });
        }

        let payload: z.infer<typeof eventSchema>;
        try {
          payload = eventSchema.parse(JSON.parse(rawBody));
        } catch {
          return Response.json({ received: true, ignored: "unknown payload" });
        }
        try {
          await handleEvent(payload);
          return Response.json({ received: true });
        } catch (error) {
          // A 500 makes Rampex deliver the event again later.
          console.error("[rampex-webhook] processing failed:", error);
          return new Response("Webhook processing failed", { status: 500 });
        }
      },
    },
  },
});
