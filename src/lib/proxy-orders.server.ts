// Proxy sales in the shop: catalogue, checkout, payment confirmation, purchase at the supplier and the buyer's link. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin, type ActionResult } from "./admin.server";
import { ACCESS_TOKEN_PATTERN } from "./esim-account";
import { loadUsdToEurRate } from "./exchange-rate.server";
import { countryLabel } from "./format";
import {
  PROXY_MAX_QUANTITY,
  PROXY_TYPE_NAMES,
  proxyOfferLabel,
  proxyTotalCents,
  resolveProxyLinkState,
  type AdminProxySale,
  type PrivateProxyView,
  type ProxyOffer,
} from "./proxy-shop";
import { createRampexLink, getRampexStatus, isRampexConfigured } from "./rampex.server";
import { rampexPaymentMatches } from "./sms-rules";
import {
  loadProxySettings,
  PROXY_TYPES,
  t7,
  t7ErrorMessage,
  t7proxyConfigured,
  type T7Plan,
} from "./t7proxy.server";
import { generateAccessToken, hashAccessToken } from "./tokens.server";

type Client = SupabaseClient<Database>;
// The table lives only in the self-hosted database (deploy/sql), not in Lovable's generated types.
const orders = () => (supabaseAdmin as unknown as SupabaseClient).from("proxy_orders");
const stamp = () => new Date().toISOString();
const RETRY_AFTER_MS = 2 * 60_000;

function toOffer(plan: T7Plan, priceCents: number): ProxyOffer {
  const perIp = plan.type !== "resident";
  return {
    productId: plan.product_id,
    type: plan.type,
    typeName: PROXY_TYPE_NAMES[plan.type] ?? plan.type_name,
    countryCode: plan.country_code ? plan.country_code.toLowerCase() : null,
    carrier: plan.carrier,
    periodDays: plan.period_days,
    trafficGb: plan.traffic_gb,
    priceCents,
    perIp,
    minQuantity: perIp ? Math.max(plan.min_quantity, 1) : 1,
    maxQuantity: perIp ? PROXY_MAX_QUANTITY : 1,
  };
}

/** Plans the owner switched on with an own price, as the shop sells them. Purchase prices never leave this function. */
async function shopPlans(): Promise<{ offer: ProxyOffer; plan: T7Plan }[]> {
  if (!t7proxyConfigured()) return [];
  const settings = await loadProxySettings(supabaseAdmin);
  const wanted = [...settings.entries()].filter(
    ([, setting]) => !setting.hidden && setting.priceCents != null,
  );
  if (wanted.length === 0) return [];
  const plans = (await Promise.all(PROXY_TYPES.map((type) => t7.plans(type)))).flat();
  return plans.flatMap((plan) => {
    const setting = settings.get(plan.product_id);
    return plan.buyable && setting && !setting.hidden && setting.priceCents != null
      ? [{ offer: toOffer(plan, setting.priceCents), plan }]
      : [];
  });
}

export async function loadProxyShop(): Promise<{
  offers: ProxyOffer[];
  bookable: boolean;
  unavailable: boolean;
}> {
  try {
    const offers = (await shopPlans()).map((entry) => entry.offer);
    return { offers, bookable: offers.length > 0 && isRampexConfigured(), unavailable: false };
  } catch (error) {
    console.error("[proxy-shop] catalogue unavailable", error);
    return { offers: [], bookable: false, unavailable: true };
  }
}

export type ProxyCheckoutStart = { paymentUrl: string; accessToken: string } | { error: string };

/** Creates the order at the owner's price and starts the Rampex payment. Nothing is bought here. */
export async function startProxyCheckout(input: {
  productId: number;
  quantity: number;
  email: string;
}): Promise<ProxyCheckoutStart> {
  if (!isRampexConfigured())
    return {
      error: "Die Bezahlung ist gerade nicht möglich. Bitte versuche es später noch einmal.",
    };
  let entry: { offer: ProxyOffer; plan: T7Plan } | undefined;
  try {
    entry = (await shopPlans()).find((candidate) => candidate.offer.productId === input.productId);
  } catch (error) {
    console.error("[proxy-checkout] catalogue unavailable", error);
    return { error: "Proxys sind gerade nicht buchbar. Bitte versuche es später noch einmal." };
  }
  if (!entry) return { error: "Dieser Tarif ist nicht mehr buchbar." };
  const { offer } = entry;
  const quantity = offer.perIp ? input.quantity : 1;
  if (quantity < offer.minQuantity || quantity > offer.maxQuantity)
    return { error: `Bitte wähle zwischen ${offer.minQuantity} und ${offer.maxQuantity} Proxys.` };
  const priceCents = proxyTotalCents(offer, quantity);
  const label = proxyOfferLabel(
    offer,
    offer.countryCode ? countryLabel(offer.countryCode, offer.countryCode.toUpperCase()) : null,
  );

  const token = generateAccessToken();
  const { data: order, error: insertError } = await orders()
    .insert({
      product_id: offer.productId,
      label,
      proxy_type: offer.type,
      country_code: offer.countryCode,
      quantity,
      price_cents: priceCents,
      buyer_email: input.email,
      access_token_hash: await hashAccessToken(token),
      terms_accepted_at: stamp(),
    })
    .select("id")
    .single();
  if (insertError || !order) {
    console.error("[proxy-checkout] could not create order", insertError);
    return { error: "Die Bestellung konnte nicht angelegt werden. Bitte versuche es erneut." };
  }
  const orderId = (order as { id: string }).id;
  try {
    const link = await createRampexLink({
      orderId,
      amountCents: priceCents,
      currency: "eur",
      email: input.email,
      description: `Proxy ${label} × ${quantity}`,
    });
    const { error } = await orders()
      .update({ rampex_link_id: link.linkId, updated_at: stamp() })
      .eq("id", orderId);
    if (error) throw new Error(`Could not store payment link: ${error.message}`);
    return { paymentUrl: link.redirectUrl, accessToken: token };
  } catch (error) {
    console.error("[proxy-checkout] could not start Rampex payment", orderId, error);
    await orders().update({ payment_status: "failed", updated_at: stamp() }).eq("id", orderId);
    return {
      error: "Die Zahlung über Rampex konnte nicht gestartet werden. Bitte versuche es erneut.",
    };
  }
}

async function markReview(orderId: string, message: string): Promise<void> {
  const { error } = await orders()
    .update({ fulfillment_status: "needs_review", error_message: message, updated_at: stamp() })
    .eq("id", orderId);
  if (error) console.error("[proxy-orders] could not mark order for review", orderId, error);
}

interface ClaimedOrder {
  id: string;
  product_id: number;
  quantity: number;
  price_cents: number;
}

/**
 * Buys at the supplier for an order this caller has claimed. The request key is derived from the order ID,
 * so a retry after a timeout returns the order already placed instead of buying twice.
 */
async function buyClaimed(order: ClaimedOrder): Promise<void> {
  try {
    const quote = await t7.quote(order.product_id, order.quantity);
    if (quote.quantity !== order.quantity) {
      await markReview(
        order.id,
        `Der Anbieter verkauft diesen Tarif nur ab ${quote.quantity} Stück.`,
      );
      return;
    }
    const rate = await loadUsdToEurRate();
    // Never buy at a loss without the owner looking at it.
    if (rate && Math.round(quote.total_usd * rate * 100) > order.price_cents) {
      await markReview(
        order.id,
        `Der Einkauf (${quote.total_usd.toFixed(2)} $) liegt über dem Verkaufspreis. „Bereitstellen“ kauft trotzdem.`,
      );
      return;
    }
    if (!quote.enough_balance) {
      await markReview(
        order.id,
        `Das Guthaben beim Anbieter reicht nicht (${quote.total_usd.toFixed(2)} $ nötig). Lade auf und klicke „Bereitstellen“.`,
      );
      return;
    }
    await placeAtSupplier(order, quote.total_usd);
  } catch (error) {
    console.error("[proxy-orders] supplier purchase failed", order.id, error);
    await markReview(order.id, `${t7ErrorMessage(error)} „Bereitstellen“ versucht es erneut.`);
  }
}

async function placeAtSupplier(order: ClaimedOrder, expectedTotalUsd?: number): Promise<void> {
  const result = await t7.buy({
    product_id: order.product_id,
    quantity: order.quantity,
    expected_total_usd: expectedTotalUsd,
    request_key: `smsfux-proxy-${order.id}`,
  });
  const { error } = await orders()
    .update({
      fulfillment_status: "ready",
      t7_order_id: result.order.order_id,
      error_message: null,
      updated_at: stamp(),
    })
    .eq("id", order.id);
  if (error) {
    console.error("[proxy-orders] bought but not stored", order.id, result.order.order_id, error);
    await markReview(
      order.id,
      `Gekauft (Anbieter-Bestellung #${result.order.order_id}), aber nicht gespeichert. „Bereitstellen“ holt sie ohne neuen Kauf.`,
    );
  }
}

const CLAIM_FIELDS = "id, product_id, quantity, price_cents";

/** Called after a confirmed payment. Safe to call repeatedly: only the first caller claims the order. */
export async function fulfillPaidProxyOrder(orderId: string): Promise<void> {
  const { data, error } = await orders()
    .update({ fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() })
    .eq("id", orderId)
    .eq("payment_status", "paid")
    .eq("fulfillment_status", "none")
    .select(CLAIM_FIELDS);
  if (error) throw new Error(`Could not claim proxy order: ${error.message}`);
  const order = (data as ClaimedOrder[] | null)?.[0];
  if (order) await buyClaimed(order);
}

/** The owner buys again for a paid order that needs review or is stuck. Skips the price check: the owner decided. */
export async function retryProxyOrder(
  supabase: Client,
  userId: string,
  orderId: string,
): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const claim = { fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() };
  let { data } = await orders()
    .update(claim)
    .eq("id", orderId)
    .eq("payment_status", "paid")
    .eq("fulfillment_status", "needs_review")
    .select(CLAIM_FIELDS);
  if (!data?.length) {
    ({ data } = await orders()
      .update(claim)
      .eq("id", orderId)
      .eq("payment_status", "paid")
      .eq("fulfillment_status", "provisioning")
      .lt("claimed_at", new Date(Date.now() - RETRY_AFTER_MS).toISOString())
      .select(CLAIM_FIELDS));
  }
  const order = (data as ClaimedOrder[] | null)?.[0];
  if (!order)
    return { ok: false, error: "Diese Bestellung kann gerade nicht bereitgestellt werden." };
  try {
    await placeAtSupplier(order);
    return { ok: true };
  } catch (error) {
    const message = t7ErrorMessage(error);
    await markReview(order.id, `${message} „Bereitstellen“ versucht es erneut.`);
    return { ok: false, error: message };
  }
}

/** Rampex notification for a proxy order. Returns false when the link belongs to no proxy order. */
export async function handleProxyRampexEvent(payload: {
  event: string;
  link_id: string;
  txid_in?: string | undefined;
}): Promise<boolean> {
  const { data, error } = await orders()
    .select("id, price_cents, currency")
    .eq("rampex_link_id", payload.link_id)
    .maybeSingle();
  if (error) throw new Error(`Could not load proxy order: ${error.message}`);
  const order = data as { id: string; price_cents: number; currency: string } | null;
  if (!order) return false;

  const suffix = payload.event === "payment.extra_deposit" ? `:${payload.txid_in ?? "?"}` : "";
  await supabaseAdmin.from("payment_events").upsert(
    {
      event_id: `rampex:${payload.link_id}:${payload.event}${suffix}`,
      event_type: payload.event,
      environment: "live",
    },
    { onConflict: "event_id", ignoreDuplicates: true },
  );
  if (payload.event === "payment.expired") {
    await orders()
      .update({ payment_status: "expired", updated_at: stamp() })
      .eq("id", order.id)
      .eq("payment_status", "pending");
    return true;
  }
  if (payload.event !== "payment.completed") return true;

  // A notification alone never buys: status and amount are confirmed with Rampex.
  const status = await getRampexStatus(payload.link_id);
  if (status.status !== "completed") {
    console.error(
      "[rampex-webhook] Rampex does not confirm the proxy payment",
      order.id,
      status.status,
    );
    return true;
  }
  if (!rampexPaymentMatches(status, { priceCents: order.price_cents, currency: order.currency })) {
    console.error("[rampex-webhook] paid amount does not match the proxy order", order.id);
    await orders()
      .update({
        payment_status: "paid",
        fulfillment_status: "needs_review",
        error_message: "Der bezahlte Betrag passt nicht zur Bestellung.",
        updated_at: stamp(),
      })
      .eq("id", order.id)
      .eq("fulfillment_status", "none");
    return true;
  }
  const { error: paidError } = await orders()
    .update({ payment_status: "paid", updated_at: stamp() })
    .eq("id", order.id)
    .neq("payment_status", "paid");
  if (paidError) throw new Error(`Could not mark proxy order paid: ${paidError.message}`);
  await fulfillPaidProxyOrder(order.id);
  return true;
}

export async function loadProxySales(supabase: Client, userId: string): Promise<AdminProxySale[]> {
  await assertAdmin(supabase, userId);
  const { data, error } = await (supabase as unknown as SupabaseClient)
    .from("proxy_orders")
    .select(
      "id, created_at, buyer_email, label, quantity, price_cents, payment_status, fulfillment_status, error_message, t7_order_id",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load proxy orders: ${error.message}`);
  return (data as Record<string, unknown>[]).map((row) => ({
    id: row["id"] as string,
    createdAt: row["created_at"] as string,
    buyerEmail: row["buyer_email"] as string,
    label: row["label"] as string,
    quantity: row["quantity"] as number,
    priceCents: row["price_cents"] as number,
    paymentStatus: row["payment_status"] as string,
    fulfillmentStatus: row["fulfillment_status"] as string,
    errorMessage: (row["error_message"] as string | null) ?? null,
    supplierOrderId: (row["t7_order_id"] as number | null) ?? null,
  }));
}

const EMPTY: PrivateProxyView = {
  state: "not_found",
  label: null,
  quantity: null,
  supplierStatus: null,
  expiresAt: null,
  proxies: [],
};

/** The buyer's view behind the private link. Logins are read live from the supplier and never stored. */
export async function fetchPrivateProxy(token: string): Promise<PrivateProxyView> {
  if (!ACCESS_TOKEN_PATTERN.test(token)) return EMPTY;
  const { data, error } = await orders()
    .select("label, quantity, payment_status, fulfillment_status, access_revoked_at, t7_order_id")
    .eq("access_token_hash", await hashAccessToken(token))
    .maybeSingle();
  if (error) throw new Error(`Could not check proxy link: ${error.message}`);
  const row = data as {
    label: string;
    quantity: number;
    payment_status: string;
    fulfillment_status: string;
    access_revoked_at: string | null;
    t7_order_id: number | null;
  } | null;
  if (!row) return EMPTY;
  const state = resolveProxyLinkState({
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    revoked: row.access_revoked_at !== null,
  });
  const base: PrivateProxyView = {
    state,
    label: row.label,
    quantity: row.quantity,
    supplierStatus: null,
    expiresAt: null,
    proxies: [],
  };
  if (state !== "ready" || !row.t7_order_id) return base;
  const order = await t7.order(row.t7_order_id);
  return {
    ...base,
    supplierStatus: order.status,
    expiresAt: order.expires_at ?? null,
    proxies: order.live
      ? (order.proxies ?? []).map((proxy) => ({
          host: proxy.host,
          httpPort: proxy.http_port ?? null,
          socksPort: proxy.socks5_port ?? null,
          login: proxy.login ?? null,
          password: proxy.password ?? null,
        }))
      : [],
  };
}
