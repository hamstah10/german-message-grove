// eSIM sales: checkout, payment confirmation, issue of the eSIM and the buyer's private link. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import type { ManualEsimSale } from "@/lib/esim-account";
import { loadShopCatalogue } from "@/lib/esim-admin.server";
import { EsimProviderError, NO_ESIM_ISSUED_STATUS, esimProviderConfigured, findIssuedEsim, getEsimInfo, issueEsim, listProviderPlans, readBuyerEsim } from "@/lib/esim-provider.server";
import type { EsimVariant, ProviderId, ProviderRef } from "@/lib/esim-providers/types";
import { checkFirstyOrder, esimBookable, esimPlanLabel, firstyLiveAllowed, parseFirstyPlan, providerForPlanId, resolveEsimLinkState, ESIM_RETRY_AFTER_MS, FIRSTY_SANDBOX_WARNING, type EsimLinkState } from "@/lib/esim-rules";
import { createRampexLink, getRampexStatus, isRampexConfigured } from "@/lib/rampex.server";
import { rampexPaymentMatches } from "@/lib/sms-rules";
import { generateAccessToken, hashAccessToken } from "@/lib/tokens.server";

const TABLE = "esim_orders";
const stamp = () => new Date().toISOString();

type OrderRow = { id: string; plan_id: string; provider: string; provider_ref: unknown };
const CLAIM_COLUMNS = "id, plan_id, provider, provider_ref";

const providerOf = (row: { provider: string }): ProviderId => (row.provider === "firsty" ? "firsty" : "legacy");

/** The provider reference of an order row: ICCID for the legacy partner, profile and eSIM reference for the second provider. */
function orderRef(row: { provider: string; provider_ref: unknown; iccid?: string | null }): ProviderRef {
  const stored = row.provider_ref && typeof row.provider_ref === "object" && !Array.isArray(row.provider_ref) ? (row.provider_ref as Record<string, unknown>) : {};
  const value = (key: string) => (typeof stored[key] === "string" ? (stored[key] as string) : undefined);
  const profileReference = value("profileReference");
  const esimReference = value("esimReference");
  const variant = value("esimVariant");
  return {
    provider: providerOf(row),
    ...(row.iccid ? { iccid: row.iccid } : {}),
    ...(profileReference ? { profileReference } : {}),
    ...(esimReference ? { esimReference } : {}),
    ...(variant === "sandbox" || variant === "travel_ota" ? { esimVariant: variant } : {}),
  };
}

export type EsimCheckoutStart = { paymentUrl: string; accessToken: string } | { error: string };

/** Creates the order from the live price list and starts the Rampex payment. Nothing is issued here. */
export async function startEsimCheckout(input: { planId: string; email: string }): Promise<EsimCheckoutStart> {
  // The tariff decides the provider. Example tariffs are never sold: without the connection there is nothing to deliver.
  const provider = providerForPlanId(input.planId);
  // The shop never picks the real variant: an order at the second provider starts as sandbox and waits for the owner.
  const variant: EsimVariant = "sandbox";
  if (!esimProviderConfigured(provider) || !esimBookable({ demo: false, paymentAvailable: true, provider, variant })) return { error: "Die eSIM-Buchung ist noch nicht freigeschaltet." };
  if (!isRampexConfigured()) return { error: "Die Bezahlung ist gerade nicht möglich. Bitte versuche es später noch einmal." };

  let plan;
  let priceCents: number;
  try {
    const entry = (await loadShopCatalogue()).entries.find((candidate) => candidate.plan.id === input.planId && candidate.provider === provider);
    if (!entry) return { error: "Dieser Tarif ist nicht mehr verfügbar." };
    plan = entry.plan;
    // The price comes from the live list and the owner's settings, never from the browser.
    priceCents = entry.shown.priceCents;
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
      provider,
      ...(provider === "firsty" ? { provider_ref: { esimVariant: variant } } : {}),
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

async function markReady(orderId: string, iccid: string, ref: ProviderRef): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from(TABLE)
    .update({ fulfillment_status: "ready", iccid, error_message: null, updated_at: stamp(), ...(ref.provider === "firsty" ? { provider_ref: { ...ref, iccid } } : {}) })
    .eq("id", orderId);
  if (error) console.error("[esim] issued but could not store the eSIM", orderId, error);
  return !error;
}

/** Issues the eSIM for an order this caller has claimed, at the order's own provider. Every outcome ends in "ready" or "needs review".
 *  Returns the provider's warning (sandbox eSIM) for the owner, when there is one. */
async function issueClaimed(order: OrderRow, variant?: EsimVariant): Promise<string | undefined> {
  const provider = providerOf(order);
  try {
    // The order ID travels as the provider's payment reference, so an issued eSIM can be found again.
    const issued = await issueEsim(provider, { paymentId: order.id, planId: order.plan_id, externalProfileId: order.id, ...(variant ? { variant } : {}) });
    if (!(await markReady(order.id, issued.iccid, issued.ref))) {
      await markReview(order.id, "Die eSIM wurde ausgegeben, konnte aber nicht gespeichert werden. „Bereitstellen“ übernimmt sie, ohne neu zu kaufen.");
    }
    return issued.warning;
  } catch (error) {
    console.error("[esim] issue failed", order.id, error);
    if (error instanceof EsimProviderError && error.status === NO_ESIM_ISSUED_STATUS && provider === "legacy") {
      await markReview(order.id, "Der Partner hat keine eSIM ausgegeben (zum Beispiel ausverkauft).");
      return undefined;
    }
    const refused = error instanceof EsimProviderError && error.status >= 400 && error.status < 500;
    await markReview(
      order.id,
      // The second provider's refusals (locked variant, sandbox plan) are worded for the owner already; only he reads this note.
      refused && provider === "firsty" ? error.message
        : refused ? "Der Partner hat die Ausgabe abgelehnt (zum Beispiel zu wenig Guthaben)."
        : "Das Ergebnis der Ausgabe ist unklar. „Bereitstellen“ prüft zuerst, ob die eSIM schon ausgegeben wurde.",
    );
    return undefined;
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
    .select(CLAIM_COLUMNS);
  if (error) throw new Error(`Could not claim eSIM order: ${error.message}`);
  const order = data?.[0];
  if (!order) return;
  if (providerOf(order) === "firsty") {
    // A real eSIM of the second provider needs the owner's explicit choice, and a sandbox eSIM is useless to a buyer:
    // a paid order waits for the owner instead of being issued by the payment notification.
    await markReview(order.id, "Bezahlt. Bitte unter „Bereitstellen“ die eSIM-Variante wählen und die eSIM ausgeben.");
    return;
  }
  await issueClaimed(order);
}

export type EsimActionResult = { ok: true; warning?: string } | { ok: false; error: string };

/** The owner starts the issue again. An eSIM the provider already issued for this order is adopted, not bought twice.
 *  `variant` is the owner's choice for the second provider; without it the order goes out as sandbox. */
export async function retryEsimOrder(orderId: string, variant?: EsimVariant): Promise<EsimActionResult> {
  const claim = { fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() };
  let { data } = await supabaseAdmin
    .from(TABLE).update(claim).eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "needs_review").select(CLAIM_COLUMNS);
  if (!data?.length) {
    ({ data } = await supabaseAdmin
      .from(TABLE).update(claim).eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "provisioning")
      .lt("claimed_at", new Date(Date.now() - ESIM_RETRY_AFTER_MS).toISOString()).select(CLAIM_COLUMNS));
  }
  const order = data?.[0];
  if (!order) return { ok: false, error: "Diese Bestellung kann gerade nicht bereitgestellt werden." };

  const provider = providerOf(order);
  const stored = orderRef(order);
  try {
    const found = await findIssuedEsim(provider, order.id);
    if (found) {
      const existing: ProviderRef = { ...found, ...(stored.esimVariant ? { esimVariant: stored.esimVariant } : {}) };
      const iccid = existing.iccid ?? (await getEsimInfo(existing)).iccid;
      if (/^\d{18,22}$/.test(iccid) && await markReady(order.id, iccid, existing)) {
        return existing.esimVariant === "sandbox" ? { ok: true, warning: FIRSTY_SANDBOX_WARNING } : { ok: true };
      }
      await markReview(order.id, "Die eSIM wurde ausgegeben, konnte aber nicht gespeichert werden.");
      return { ok: false, error: "Die eSIM konnte nicht gespeichert werden. Bitte erneut versuchen." };
    }
  } catch (error) {
    console.error("[esim] could not check for an issued eSIM", order.id, error);
    await markReview(order.id, "Es konnte nicht geprüft werden, ob die eSIM schon ausgegeben wurde. Bitte später erneut versuchen.");
    return { ok: false, error: "Der Partner ist gerade nicht erreichbar. Es wurde nichts gekauft." };
  }

  let chosen: EsimVariant | undefined;
  if (provider === "firsty") {
    // The variant is checked before anything is sent, and the owner's choice is kept on the order.
    const check = checkFirstyOrder(order.plan_id, variant, firstyLiveAllowed());
    if (!check.ok) {
      await markReview(order.id, check.error);
      return { ok: false, error: check.error };
    }
    chosen = check.variant;
    await supabaseAdmin.from(TABLE).update({ provider_ref: { esimVariant: chosen }, updated_at: stamp() }).eq("id", order.id);
  }

  const warning = await issueClaimed(order, chosen);
  const { data: after } = await supabaseAdmin.from(TABLE).select("fulfillment_status, error_message").eq("id", order.id).maybeSingle();
  return after?.fulfillment_status === "ready"
    ? (warning ? { ok: true, warning } : { ok: true })
    : { ok: false, error: after?.error_message ?? "Die eSIM konnte nicht ausgegeben werden." };
}

export type OwnerFirstyOrderResult = { ok: true; iccid: string; warning?: string } | { ok: false; error: string };

/**
 * The owner orders an eSIM at the second provider outside any shop sale (for example to try the sandbox).
 * Nothing is recorded as a sale; the references are kept under an owner payment reference for the provider's order list.
 */
export async function orderOwnerFirstyEsim(input: { planId: string; variant: EsimVariant }): Promise<OwnerFirstyOrderResult> {
  if (!esimProviderConfigured("firsty")) return { ok: false, error: "Firsty ist noch nicht verbunden. Es wurde nichts bestellt." };
  try {
    const known = (await listProviderPlans("firsty")).plans.some((plan) => parseFirstyPlan(plan)?.id === input.planId);
    if (!known) return { ok: false, error: "Dieser Tarif steht nicht mehr in der Tarifliste." };
    const paymentId = `owner-${crypto.randomUUID()}`;
    const issued = await issueEsim("firsty", { paymentId, planId: input.planId, externalProfileId: paymentId, variant: input.variant });
    return { ok: true, iccid: issued.iccid, ...(issued.warning ? { warning: issued.warning } : {}) };
  } catch (error) {
    console.error("[esim] owner order at the second provider failed", error);
    // Only the owner reads this; the provider's refusal says what to change.
    return { ok: false, error: error instanceof EsimProviderError && error.status >= 400 && error.status < 500 ? error.message : "Das Ergebnis der Bestellung ist unklar. Bitte im Partnerkonto prüfen, bevor du erneut bestellst." };
  }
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
  /** Owner-only: which provider the eSIM comes from and, for the second provider, the variant. */
  provider: ProviderId;
  variant: EsimVariant | null;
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
    .select("id, created_at, buyer_email, region, days, gb, price_cents, cost_cents, payment_status, fulfillment_status, claimed_at, iccid, error_message, payment_provider, provider, provider_ref")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load eSIM sales: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id, createdAt: row.created_at, buyerEmail: row.buyer_email, region: row.region, days: row.days, gb: row.gb,
    priceCents: row.price_cents, costCents: row.cost_cents, paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status, claimedAt: row.claimed_at, iccid: row.iccid, errorMessage: row.error_message, manual: row.payment_provider === MANUAL,
    provider: providerOf(row), variant: orderRef(row).esimVariant ?? null,
  }));
}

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
    .select("region, days, gb, payment_status, fulfillment_status, access_revoked_at, iccid, provider, provider_ref")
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
    return { ...base, ...await readBuyerEsim(orderRef(order)) };
  } catch (error) {
    console.error("[esim] could not read the buyer's eSIM", error);
    return { ...base, liveAvailable: false };
  }
}
