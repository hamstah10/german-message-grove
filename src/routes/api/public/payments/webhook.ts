import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { isCheckoutPaid } from "@/lib/sms-rules";
import { type StripeEnv, type StripeWebhookEvent, verifyWebhook } from "@/lib/stripe.server";

// Public by design: the payment provider sends no session. Security is the signature check in verifyWebhook.

const sessionSchema = z.object({
  id: z.string().min(1).max(255),
  payment_status: z.string().optional(),
  amount_total: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  metadata: z.object({ order_id: z.string().uuid() }).passthrough(),
});

async function handleEvent(event: StripeWebhookEvent, env: StripeEnv) {
  const relevant = [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
  ];
  if (!relevant.includes(event.type)) return;

  const parsed = sessionSchema.safeParse(event.data.object);
  if (!parsed.success) {
    console.log("[webhook] session without a shop order, ignored", event.type);
    return;
  }
  const session = parsed.data;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("id, price_cents, currency, environment, stripe_session_id, payment_status")
    .eq("id", session.metadata.order_id)
    .maybeSingle();
  if (error) throw new Error(`Could not load order: ${error.message}`);
  if (!order || order.environment !== env || order.stripe_session_id !== session.id) {
    console.error("[webhook] event does not match an order", event.id);
    return;
  }

  // Audit trail; a repeated delivery hits the primary key and is simply skipped here.
  await supabaseAdmin
    .from("payment_events")
    .upsert(
      { event_id: event.id, event_type: event.type, environment: env, order_id: order.id },
      { onConflict: "event_id", ignoreDuplicates: true },
    );

  const now = new Date().toISOString();
  if (event.type === "checkout.session.async_payment_failed") {
    await supabaseAdmin
      .from("orders")
      .update({ payment_status: "failed", updated_at: now })
      .eq("id", order.id)
      .eq("payment_status", "pending");
    return;
  }
  if (event.type === "checkout.session.expired") {
    await supabaseAdmin
      .from("orders")
      .update({ payment_status: "expired", updated_at: now })
      .eq("id", order.id)
      .eq("payment_status", "pending");
    return;
  }

  const paid =
    event.type === "checkout.session.async_payment_succeeded" ||
    isCheckoutPaid(session.payment_status);
  if (!paid) return;

  const amountOk =
    (session.amount_total ?? 0) >= order.price_cents &&
    (session.currency ?? "").toLowerCase() === order.currency.toLowerCase();
  if (!amountOk) {
    console.error("[webhook] paid amount does not match the order", order.id);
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

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawEnv = new URL(request.url).searchParams.get("env");
        if (rawEnv !== "sandbox" && rawEnv !== "live") {
          console.error("Webhook received with invalid or missing env query parameter:", rawEnv);
          return Response.json({ received: true, ignored: "invalid env" });
        }
        const env: StripeEnv = rawEnv;
        let event: StripeWebhookEvent;
        try {
          event = await verifyWebhook(request, env);
        } catch (error) {
          console.error("Webhook signature rejected:", error);
          return new Response("Webhook error", { status: 400 });
        }
        try {
          await handleEvent(event, env);
          return Response.json({ received: true });
        } catch (error) {
          // A 500 makes the provider deliver the event again later.
          console.error("Webhook processing failed:", error);
          return new Response("Webhook processing failed", { status: 500 });
        }
      },
    },
  },
});
