// eSIM sales: checkout, payment confirmation, issue of the eSIM and the buyer's private link. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import type { ManualEsimSale } from "@/lib/esim-account";
import { loadEsimSettings } from "@/lib/esim-admin.server";
import { EsimProviderError, esimProviderConfigured, findIssuedEsim, getEsimInfo, issueEsim, listProviderPlans } from "@/lib/esim-provider.server";
import { esimPlanLabel, issuedIccid, parseProviderPlan, resolveEsimLinkState, shopEsimPlan, ESIM_RETRY_AFTER_MS, type EsimLinkState } from "@/lib/esim-rules";
import { createRampexLink, getRampexStatus, isRampexConfigured } from "@/lib/rampex.server";
import { createPublicClient } from "@/lib/shop.server";
import { rampexPaymentMatches } from "@/lib/sms-rules";
import { generateAccessToken, hashAccessToken } from "@/lib/tokens.server";

const TABLE = "esim_orders";
const stamp = () => new Date().toISOString();

export type EsimCheckoutStart = { paymentUrl: string; accessToken: string } | { error: string };

/** Creates the order from the live price list and starts the Rampex payment. Nothing is issued here. */
export async function startEsimCheckout(input: { planId: string; email: string }): Promise<EsimCheckoutStart> {
  // Example tariffs are never sold: without the partner connection there is nothing to deliver.
  if (!esimProviderConfigured()) return { error: "Die eSIM-Buchung ist noch nicht freigeschaltet." };
  if (!isRampexConfigured()) return { error: "Die Bezahlung ist gerade nicht möglich. Bitte versuche es später noch einmal." };

  let plan;
  let priceCents: number;
  try {
    const [{ plans }, settings] = await Promise.all([listProviderPlans(), loadEsimSettings(createPublicClient())]);
    plan = plans.flatMap((entry) => parseProviderPlan(entry) ?? []).find((entry) => entry.id === input.planId);
    const shown = plan && shopEsimPlan(plan, settings.get(plan.id));
    if (!plan || !shown) return { error: "Dieser Tarif ist nicht mehr verfügbar." };
    // The price comes from the live list and the owner's settings, never from the browser.
    priceCents = shown.priceCents;
  } catch (error) {
    console.error("[esim-checkout] price list unavailable", error);
    return { error: "Der Tarif konnte gerade nicht geprüft werden. Bitte versuche es gleich noch einmal." };
  }

  const token = generateAccessToken();
  const { data: order, error: insertError } = await supabaseAdmin
    .from(TABLE)
    .insert({
      plan_id: plan.id,
      region: plan.region,
      days: plan.days,
      gb: plan.gb,
      price_cents: priceCents,
      cost_cents: plan.costCents,
      buyer_email: input.email,
      access_token_hash: await hashAccessToken(token),
      terms_accepted_at: stamp(),
    })
    .select("id")
    .single();
  if (insertError || !order) {
    console.error("[esim-checkout] could not create order", insertError);
    return { error: "Die Bestellung konnte nicht angelegt werden. Bitte versuche es erneut." };
  }

  try {
    const link = await createRampexLink({
      orderId: order.id,
      amountCents: priceCents,
      currency: "eur",
      email: input.email,
      description: esimPlanLabel(plan),
    });
    const { error } = await supabaseAdmin.from(TABLE).update({ rampex_link_id: link.linkId, updated_at: stamp() }).eq("id", order.id);
    if (error) throw new Error(`Could not store payment link: ${error.message}`);
    return { paymentUrl: link.redirectUrl, accessToken: token };
  } catch (error) {
    console.error("[esim-checkout] could not start Rampex payment", order.id, error);
    await supabaseAdmin.from(TABLE).update({ payment_status: "failed", updated_at: stamp() }).eq("id", order.id);
    return { error: "Die Zahlung über Rampex konnte nicht gestartet werden. Bitte versuche es erneut." };
  }
}

async function markReview(orderId: string, message: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from(TABLE)
    .update({ fulfillment_status: "needs_review", error_message: message, updated_at: stamp() })
    .eq("id", orderId);
  if (error) console.error("[esim] could not mark order for review", orderId, error);
}

async function markReady(orderId: string, iccid: string): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from(TABLE)
    .update({ fulfillment_status: "ready", iccid, error_message: null, updated_at: stamp() })
    .eq("id", orderId);
  if (error) console.error("[esim] issued but could not store the eSIM", orderId, error);
  return !error;
}

/** Issues the eSIM for an order this caller has claimed. Every outcome ends in "ready" or "needs review". */
async function issueClaimed(order: { id: string; plan_id: string }): Promise<void> {
  try {
    // The order ID travels as the partner's payment reference, so an issued eSIM can be found again.
    const iccid = issuedIccid(await issueEsim(order.plan_id, order.id));
    if (!iccid) {
      await markReview(order.id, "Der Partner hat keine eSIM ausgegeben (zum Beispiel ausverkauft).");
      return;
    }
    if (!(await markReady(order.id, iccid))) {
      await markReview(order.id, "Die eSIM wurde ausgegeben, konnte aber nicht gespeichert werden. „Bereitstellen“ übernimmt sie, ohne neu zu kaufen.");
    }
  } catch (error) {
    const refused = error instanceof EsimProviderError && error.status >= 400 && error.status < 500;
    console.error("[esim] issue failed", order.id, error);
    await markReview(
      order.id,
      refused
        ? "Der Partner hat die Ausgabe abgelehnt (zum Beispiel zu wenig Guthaben)."
        : "Das Ergebnis der Ausgabe ist unklar. „Bereitstellen“ prüft zuerst, ob die eSIM schon ausgegeben wurde.",
    );
  }
}

/** Called after a confirmed payment. Safe to call repeatedly: only the first caller claims the order and buys. */
export async function fulfillPaidEsimOrder(orderId: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .update({ fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() })
    .eq("id", orderId)
    .eq("payment_status", "paid")
    .eq("fulfillment_status", "none")
    .select("id, plan_id");
  if (error) throw new Error(`Could not claim eSIM order: ${error.message}`);
  const order = data?.[0];
  if (order) await issueClaimed(order);
}

export type EsimActionResult = { ok: true } | { ok: false; error: string };

/** The owner starts the issue again. An eSIM the partner already issued for this order is adopted, not bought twice. */
export async function retryEsimOrder(orderId: string): Promise<EsimActionResult> {
  const claim = { fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() };
  let { data } = await supabaseAdmin
    .from(TABLE).update(claim).eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "needs_review").select("id, plan_id");
  if (!data?.length) {
    ({ data } = await supabaseAdmin
      .from(TABLE).update(claim).eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "provisioning")
      .lt("claimed_at", new Date(Date.now() - ESIM_RETRY_AFTER_MS).toISOString()).select("id, plan_id"));
  }
  const order = data?.[0];
  if (!order) return { ok: false, error: "Diese Bestellung kann gerade nicht bereitgestellt werden." };

  try {
    const existing = await findIssuedEsim(order.id);
    if (existing) {
      if (await markReady(order.id, existing)) return { ok: true };
      await markReview(order.id, "Die eSIM wurde ausgegeben, konnte aber nicht gespeichert werden.");
      return { ok: false, error: "Die eSIM konnte nicht gespeichert werden. Bitte erneut versuchen." };
    }
  } catch (error) {
    console.error("[esim] could not check for an issued eSIM", order.id, error);
    await markReview(order.id, "Es konnte nicht geprüft werden, ob die eSIM schon ausgegeben wurde. Bitte später erneut versuchen.");
    return { ok: false, error: "Der Partner ist gerade nicht erreichbar. Es wurde nichts gekauft." };
  }

  await issueClaimed(order);
  const { data: after } = await supabaseAdmin.from(TABLE).select("fulfillment_status, error_message").eq("id", order.id).maybeSingle();
  return after?.fulfillment_status === "ready"
    ? { ok: true }
    : { ok: false, error: after?.error_message ?? "Die eSIM konnte nicht ausgegeben werden." };
}

/** Rampex notification for an eSIM order. Returns false when the link belongs to no eSIM order. */
export async function handleEsimRampexEvent(payload: { event: string; link_id: string; txid_in?: string | undefined }): Promise<boolean> {
  const { data: order, error } = await supabaseAdmin
    .from(TABLE)
    .select("id, price_cents, currency")
    .eq("rampex_link_id", payload.link_id)
    .maybeSingle();
  if (error) throw new Error(`Could not load eSIM order: ${error.message}`);
  if (!order) return false;

  const suffix = payload.event === "payment.extra_deposit" ? `:${payload.txid_in ?? "?"}` : "";
  await supabaseAdmin.from("payment_events").upsert(
    { event_id: `rampex:${payload.link_id}:${payload.event}${suffix}`, event_type: payload.event, environment: "live" },
    { onConflict: "event_id", ignoreDuplicates: true },
  );

  if (payload.event === "payment.expired") {
    await supabaseAdmin.from(TABLE).update({ payment_status: "expired", updated_at: stamp() }).eq("id", order.id).eq("payment_status", "pending");
    return true;
  }
  if (payload.event !== "payment.completed") return true;

  // A notification alone never issues an eSIM: status and amount are confirmed with Rampex.
  const status = await getRampexStatus(payload.link_id);
  if (status.status !== "completed") {
    console.error("[rampex-webhook] Rampex does not confirm the eSIM payment", order.id, status.status);
    return true;
  }
  if (!rampexPaymentMatches(status, { priceCents: order.price_cents, currency: order.currency })) {
    console.error("[rampex-webhook] paid amount does not match the eSIM order", order.id);
    await supabaseAdmin
      .from(TABLE)
      .update({ payment_status: "paid", fulfillment_status: "needs_review", error_message: "Der bezahlte Betrag passt nicht zur Bestellung.", updated_at: stamp() })
      .eq("id", order.id)
      .eq("fulfillment_status", "none");
    return true;
  }
  const { error: paidError } = await supabaseAdmin.from(TABLE).update({ payment_status: "paid", updated_at: stamp() }).eq("id", order.id).neq("payment_status", "paid");
  if (paidError) throw new Error(`Could not mark eSIM order paid: ${paidError.message}`);
  await fulfillPaidEsimOrder(order.id);
  return true;
}

export interface AdminEsimSale {
  id: string;
  createdAt: string;
  buyerEmail: string;
  region: string;
  days: number;
  gb: number | null;
  priceCents: number;
  costCents: number;
  paymentStatus: string;
  fulfillmentStatus: string;
  claimedAt: string | null;
  iccid: string | null;
  errorMessage: string | null;
  /** True for a sale the owner recorded by hand; it never went through the shop's payment or the partner. */
  manual: boolean;
}

const MANUAL = "manual";

/**
 * Records a sale the owner made outside the shop. It is stored as paid and done, so it can never start a purchase at the partner,
 * and its private link is closed from the start: nobody holds the token.
 */
export async function addManualEsimSale(sale: ManualEsimSale): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = stamp();
  const { error } = await supabaseAdmin.from(TABLE).insert({
    plan_id: MANUAL, payment_provider: MANUAL, payment_status: "paid", fulfillment_status: "ready",
    region: sale.region, days: sale.days, gb: sale.gb, price_cents: sale.priceCents, cost_cents: sale.costCents,
    buyer_email: sale.buyer, iccid: sale.iccid,
    access_token_hash: await hashAccessToken(generateAccessToken()), access_revoked_at: now, terms_accepted_at: now,
    ...(sale.soldOn ? { created_at: `${sale.soldOn}T12:00:00Z` } : {}),
  });
  if (error) {
    console.error("[esim-sales] could not add manual sale", error);
    return { ok: false, error: "Der Verkauf konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

/** Removes a hand-recorded sale. Shop sales stay: they belong to a real payment. */
export async function deleteManualEsimSale(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabaseAdmin.from(TABLE).delete().eq("id", id).eq("payment_provider", MANUAL).select("id");
  if (error) {
    console.error("[esim-sales] could not delete manual sale", error);
    return { ok: false, error: "Der Verkauf konnte nicht gelöscht werden." };
  }
  if (!data || data.length === 0) return { ok: false, error: "Nur von Hand eingetragene Verkäufe können gelöscht werden." };
  return { ok: true };
}

/** The shop's eSIM sales for the owner, read with the owner's own rights. */
export async function loadEsimSales(supabase: SupabaseClient<Database>): Promise<AdminEsimSale[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select("id, created_at, buyer_email, region, days, gb, price_cents, cost_cents, payment_status, fulfillment_status, claimed_at, iccid, error_message, payment_provider")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load eSIM sales: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id, createdAt: row.created_at, buyerEmail: row.buyer_email, region: row.region, days: row.days, gb: row.gb,
    priceCents: row.price_cents, costCents: row.cost_cents, paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status, claimedAt: row.claimed_at, iccid: row.iccid, errorMessage: row.error_message, manual: row.payment_provider === MANUAL,
  }));
}

const liveEsimSchema = z.object({
  qrcode: z.string().regex(/^LPA:1\$[^\s$]+\$[^\s]+$/).nullable().optional(),
  status_qr: z.string().nullable().optional(),
  plan_activated_at: z.string().nullable().optional(),
  plan_expired_at: z.string().nullable().optional(),
  data_left_mb: z.coerce.number().finite().nonnegative().nullable().optional(),
  data_package_mb: z.coerce.number().finite().nonnegative().nullable().optional(),
  data_used_mb: z.coerce.number().finite().nonnegative().nullable().optional(),
});

export interface PrivateEsimView {
  state: EsimLinkState;
  region: string | null;
  days: number | null;
  gb: number | null;
  /** Activation code for the device ("LPA:1$…"); read live, never stored. */
  activationCode: string | null;
  status: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  dataPackageMb: number | null;
  dataUsedMb: number | null;
  dataLeftMb: number | null;
  /** False when the eSIM could not be read from the partner right now. */
  liveAvailable: boolean;
  checkedAt: string;
}

const EMPTY: Omit<PrivateEsimView, "state" | "checkedAt"> = {
  region: null, days: null, gb: null, activationCode: null, status: null, activatedAt: null, expiresAt: null,
  dataPackageMb: null, dataUsedMb: null, dataLeftMb: null, liveAvailable: true,
};

/** What the secret link shows. The token is only compared as a hash. */
export async function fetchPrivateEsim(token: string): Promise<PrivateEsimView> {
  const checkedAt = stamp();
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { ...EMPTY, state: "not_found", checkedAt };
  const { data: order, error } = await supabaseAdmin
    .from(TABLE)
    .select("region, days, gb, payment_status, fulfillment_status, access_revoked_at, iccid")
    .eq("access_token_hash", await hashAccessToken(token))
    .maybeSingle();
  if (error) throw new Error(`Could not load eSIM order: ${error.message}`);
  if (!order) return { ...EMPTY, state: "not_found", checkedAt };

  const state = resolveEsimLinkState({
    paymentStatus: order.payment_status, fulfillmentStatus: order.fulfillment_status,
    revoked: order.access_revoked_at != null, iccid: order.iccid,
  });
  if (state === "revoked") return { ...EMPTY, state, checkedAt };
  const base = { ...EMPTY, state, region: order.region, days: order.days, gb: order.gb, checkedAt };
  if (state !== "ready" || !order.iccid) return base;

  try {
    const live = liveEsimSchema.parse(await getEsimInfo(order.iccid));
    return {
      ...base,
      activationCode: live.qrcode ?? null,
      status: live.status_qr ?? null,
      activatedAt: live.plan_activated_at ?? null,
      expiresAt: live.plan_expired_at ?? null,
      dataPackageMb: live.data_package_mb ?? null,
      dataUsedMb: live.data_used_mb ?? null,
      dataLeftMb: live.data_left_mb ?? null,
    };
  } catch (error) {
    console.error("[esim] could not read the buyer's eSIM", error);
    return { ...base, liveAvailable: false };
  }
}
