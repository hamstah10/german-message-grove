// Alias E-Mail sales: prices, checkout, payment confirmation, creation of the address and the private views. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin, type ActionResult } from "./admin.server";
import {
  aliasDurationLabel, aliasExpiry, aliasOffers, berlinDay, isAliasExpired, resolveAliasLinkState,
  type AdminAliasOrder, type AliasInboxResult, type AliasMailResult, type AliasOffer, type PrivateAliasView,
} from "./alias-email";
import { aliasReadFailed, FOREIGN_MAIL, readAliasInbox, readAliasMail } from "./alias-email.server";
import { ACCESS_TOKEN_PATTERN } from "./esim-account";
import { customerIdForToken } from "./esim-customers.server";
import { createRampexLink, getRampexStatus, isRampexConfigured } from "./rampex.server";
import { aliasServerConfigured, createRandomAlias, deleteAlias, describeSafeAliasError } from "./safealias.server";
import { createPublicClient } from "./shop.server";
import { rampexPaymentMatches } from "./sms-rules";
import { generateAccessToken, hashAccessToken } from "./tokens.server";

type Client = SupabaseClient<Database>;
const TABLE = "alias_orders";
const stamp = () => new Date().toISOString();
/** An order stuck in "provisioning" may be started again by the owner after this long. */
const RETRY_AFTER_MS = 2 * 60_000;
const INVALID_LINK = "Dieser Link ist nicht mehr gültig.";

async function storedPrices(client: Client): Promise<{ durationHours: number; priceCents: number }[]> {
  const { data, error } = await client.from("alias_prices").select("duration_hours, price_cents");
  if (error) throw new Error(`Could not load alias prices: ${error.message}`);
  return data.map((row) => ({ durationHours: row.duration_hours, priceCents: row.price_cents }));
}

/** Public: what can be booked right now. Nothing is offered while the alias server or the payment is not connected. */
export async function loadAliasShop(): Promise<{ offers: AliasOffer[]; bookable: boolean }> {
  const offers = aliasOffers(await storedPrices(createPublicClient()));
  return { offers, bookable: offers.length > 0 && aliasServerConfigured() && isRampexConfigured() };
}

export async function setAliasPrice(supabase: Client, userId: string, input: { durationHours: number; priceCents: number | null }): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const { error } = input.priceCents === null
    ? await supabase.from("alias_prices").delete().eq("duration_hours", input.durationHours)
    : await supabase.from("alias_prices").upsert({ duration_hours: input.durationHours, price_cents: input.priceCents, updated_at: stamp() });
  if (error) {
    console.error("[alias-orders] could not store price", error);
    return { ok: false, error: "Der Preis konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

export type AliasCheckoutStart = { paymentUrl: string; accessToken: string } | { error: string };

/** Creates the order with the owner's stored price and starts the Rampex payment. No address is created here. */
export async function startAliasCheckout(input: { durationHours: number; email: string }): Promise<AliasCheckoutStart> {
  if (!aliasServerConfigured()) return { error: "Alias E-Mail ist gerade nicht buchbar." };
  if (!isRampexConfigured()) return { error: "Die Bezahlung ist gerade nicht möglich. Bitte versuche es später noch einmal." };
  // The price comes from the owner's list, never from the browser.
  const offer = aliasOffers(await storedPrices(supabaseAdmin)).find((entry) => entry.durationHours === input.durationHours);
  if (!offer) return { error: "Diese Laufzeit ist nicht mehr buchbar." };

  const token = generateAccessToken();
  const { data: order, error: insertError } = await supabaseAdmin
    .from(TABLE)
    .insert({ duration_hours: offer.durationHours, price_cents: offer.priceCents, buyer_email: input.email, access_token_hash: await hashAccessToken(token), terms_accepted_at: stamp() })
    .select("id")
    .single();
  if (insertError || !order) {
    console.error("[alias-checkout] could not create order", insertError);
    return { error: "Die Bestellung konnte nicht angelegt werden. Bitte versuche es erneut." };
  }
  try {
    const link = await createRampexLink({
      orderId: order.id, amountCents: offer.priceCents, currency: "eur", email: input.email, description: `Alias E-Mail ${offer.label}`,
    });
    const { error } = await supabaseAdmin.from(TABLE).update({ rampex_link_id: link.linkId, updated_at: stamp() }).eq("id", order.id);
    if (error) throw new Error(`Could not store payment link: ${error.message}`);
    return { paymentUrl: link.redirectUrl, accessToken: token };
  } catch (error) {
    console.error("[alias-checkout] could not start Rampex payment", order.id, error);
    await supabaseAdmin.from(TABLE).update({ payment_status: "failed", updated_at: stamp() }).eq("id", order.id);
    return { error: "Die Zahlung über Rampex konnte nicht gestartet werden. Bitte versuche es erneut." };
  }
}

async function markReview(orderId: string, message: string): Promise<void> {
  const { error } = await supabaseAdmin.from(TABLE).update({ fulfillment_status: "needs_review", error_message: message, updated_at: stamp() }).eq("id", orderId);
  if (error) console.error("[alias-orders] could not mark order for review", orderId, error);
}

/** Creates the address for an order this caller has claimed. The run time starts now. Every outcome ends in "ready" or "needs review". */
async function createClaimed(order: { id: string; duration_hours: number }): Promise<void> {
  let alias: { id: number; email: string };
  try {
    alias = await createRandomAlias(`Shop-Buchung ${order.id}`);
  } catch (error) {
    console.error("[alias-orders] alias server did not create an address", order.id, error);
    await markReview(order.id, `${describeSafeAliasError(error)} „Bereitstellen“ versucht es erneut.`);
    return;
  }
  const expires = aliasExpiry(new Date(), order.duration_hours);
  const row = await supabaseAdmin.from("email_aliases").insert({
    address: alias.email, sl_alias_id: alias.id, expires_at: expires.toISOString(), valid_until: berlinDay(expires),
    note: `Shop-Buchung, ${aliasDurationLabel(order.duration_hours)}`,
  }).select("id").single();
  const saved = row.data
    ? await supabaseAdmin.from(TABLE).update({ fulfillment_status: "ready", alias_id: row.data.id, error_message: null, updated_at: stamp() }).eq("id", order.id)
    : null;
  if (!row.data || saved?.error) {
    console.error("[alias-orders] address created but not stored", order.id, row.error ?? saved?.error);
    // Take the address back so a new attempt does not leave a second one running.
    if (row.data) await supabaseAdmin.from("email_aliases").delete().eq("id", row.data.id);
    try { await deleteAlias(alias.id); } catch (cleanup) { console.error("[alias-orders] could not remove unsaved alias", alias.id, cleanup); }
    await markReview(order.id, "Die Adresse konnte nicht gespeichert werden. „Bereitstellen“ versucht es erneut.");
  }
}

/** Called after a confirmed payment. Safe to call repeatedly: only the first caller claims the order. */
export async function fulfillPaidAliasOrder(orderId: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .update({ fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() })
    .eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "none")
    .select("id, duration_hours");
  if (error) throw new Error(`Could not claim alias order: ${error.message}`);
  const order = data?.[0];
  if (order) await createClaimed(order);
}

/** The owner starts the creation again for a paid order that needs review or is stuck. */
export async function retryAliasOrder(supabase: Client, userId: string, orderId: string): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const claim = { fulfillment_status: "provisioning", claimed_at: stamp(), updated_at: stamp() };
  let { data } = await supabaseAdmin.from(TABLE).update(claim).eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "needs_review").select("id, duration_hours");
  if (!data?.length) {
    ({ data } = await supabaseAdmin.from(TABLE).update(claim).eq("id", orderId).eq("payment_status", "paid").eq("fulfillment_status", "provisioning")
      .lt("claimed_at", new Date(Date.now() - RETRY_AFTER_MS).toISOString()).select("id, duration_hours"));
  }
  const order = data?.[0];
  if (!order) return { ok: false, error: "Diese Buchung kann gerade nicht bereitgestellt werden." };
  await createClaimed(order);
  const { data: after } = await supabaseAdmin.from(TABLE).select("fulfillment_status, error_message").eq("id", order.id).maybeSingle();
  return after?.fulfillment_status === "ready" ? { ok: true } : { ok: false, error: after?.error_message ?? "Die Adresse konnte nicht angelegt werden." };
}

/** Rampex notification for an alias order. Returns false when the link belongs to no alias order. */
export async function handleAliasRampexEvent(payload: { event: string; link_id: string; txid_in?: string | undefined }): Promise<boolean> {
  const { data: order, error } = await supabaseAdmin.from(TABLE).select("id, price_cents, currency").eq("rampex_link_id", payload.link_id).maybeSingle();
  if (error) throw new Error(`Could not load alias order: ${error.message}`);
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

  // A notification alone never creates an address: status and amount are confirmed with Rampex.
  const status = await getRampexStatus(payload.link_id);
  if (status.status !== "completed") {
    console.error("[rampex-webhook] Rampex does not confirm the alias payment", order.id, status.status);
    return true;
  }
  if (!rampexPaymentMatches(status, { priceCents: order.price_cents, currency: order.currency })) {
    console.error("[rampex-webhook] paid amount does not match the alias order", order.id);
    await supabaseAdmin.from(TABLE)
      .update({ payment_status: "paid", fulfillment_status: "needs_review", error_message: "Der bezahlte Betrag passt nicht zur Bestellung.", updated_at: stamp() })
      .eq("id", order.id).eq("fulfillment_status", "none");
    return true;
  }
  const { error: paidError } = await supabaseAdmin.from(TABLE).update({ payment_status: "paid", updated_at: stamp() }).eq("id", order.id).neq("payment_status", "paid");
  if (paidError) throw new Error(`Could not mark alias order paid: ${paidError.message}`);
  await fulfillPaidAliasOrder(order.id);
  return true;
}

export async function loadAliasOrders(supabase: Client, userId: string): Promise<AdminAliasOrder[]> {
  await assertAdmin(supabase, userId);
  const { data, error } = await supabase.from(TABLE)
    .select("id, created_at, buyer_email, duration_hours, price_cents, payment_status, fulfillment_status, error_message, email_aliases(address)")
    .order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(`Could not load alias orders: ${error.message}`);
  return data.map((row) => ({
    id: row.id, createdAt: row.created_at, buyerEmail: row.buyer_email, durationHours: row.duration_hours, priceCents: row.price_cents,
    paymentStatus: row.payment_status, fulfillmentStatus: row.fulfillment_status, errorMessage: row.error_message, address: row.email_aliases?.address ?? null,
  }));
}

/** The buyer's order behind the private link, with its alias when one is running. */
async function orderForToken(token: string) {
  if (!ACCESS_TOKEN_PATTERN.test(token)) return null;
  const { data, error } = await supabaseAdmin.from(TABLE)
    .select("duration_hours, payment_status, fulfillment_status, access_revoked_at, email_aliases(address, expires_at)")
    .eq("access_token_hash", await hashAccessToken(token)).maybeSingle();
  if (error) throw new Error(`Could not check alias link: ${error.message}`);
  if (!data) return null;
  const validUntil = data.email_aliases?.expires_at ?? null;
  const state = resolveAliasLinkState(
    { paymentStatus: data.payment_status, fulfillmentStatus: data.fulfillment_status, revoked: data.access_revoked_at !== null, aliasValidUntil: validUntil },
    new Date(),
  );
  return { state, durationHours: data.duration_hours, address: state === "ready" ? data.email_aliases?.address ?? null : null, validUntil: state === "ready" ? validUntil : null };
}

export async function fetchPrivateAlias(token: string): Promise<PrivateAliasView> {
  return (await orderForToken(token)) ?? { state: "not_found", durationHours: null, address: null, validUntil: null };
}

async function inboxOf(address: string | null): Promise<AliasInboxResult> {
  if (!address) return { ok: false, error: INVALID_LINK };
  try {
    return { ok: true, mails: await readAliasInbox(address) };
  } catch (error) {
    return aliasReadFailed("could not load inbox", error);
  }
}

async function mailOf(address: string | null, messageId: string): Promise<AliasMailResult> {
  if (!address) return { ok: false, error: INVALID_LINK };
  try {
    // No download path for buyers and customers: attachments are listed by name only.
    const mail = await readAliasMail(address, messageId, null);
    return mail ? { ok: true, mail } : { ok: false, error: FOREIGN_MAIL };
  } catch (error) {
    return aliasReadFailed("could not load mail", error);
  }
}

export const fetchPrivateAliasInbox = async (token: string) => inboxOf((await orderForToken(token))?.address ?? null);
export const fetchPrivateAliasMail = async (token: string, messageId: string) => mailOf((await orderForToken(token))?.address ?? null, messageId);

/** A customer's own running alias behind their profile link; an expired or foreign one yields null. */
async function profileAliasAddress(token: string, aliasId: string): Promise<string | null> {
  const customer = await customerIdForToken(token);
  if (!customer) return null;
  const { data, error } = await supabaseAdmin.from("email_aliases").select("address, expires_at, valid_until").eq("id", aliasId).eq("customer_id", customer.id).maybeSingle();
  if (error) throw new Error(`Could not load profile alias: ${error.message}`);
  if (!data || isAliasExpired(data.expires_at ?? `${data.valid_until}T23:59:59Z`, new Date())) return null;
  return data.address;
}

export const fetchProfileAliasInbox = async (token: string, aliasId: string) => inboxOf(await profileAliasAddress(token, aliasId));
export const fetchProfileAliasMail = async (token: string, aliasId: string, messageId: string) => mailOf(await profileAliasAddress(token, aliasId), messageId);
