// The customer database: customers with the eSIMs and SMS numbers the owner records by hand. Server only; the tables are admin-only through RLS.
import { isAliasExpired } from "@/lib/alias-email";
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { ACCESS_TOKEN_PATTERN, canPlaceCustomerOrder, isCustomerOrderKind, isCustomerRequest, MAX_OPEN_CUSTOMER_ORDERS, type CustomerOrder, type CustomerOrderInput, type CustomerProfile, type CustomerRequest, type CustomerRequestTarget, type OwnNumberInput, type OwnCustomer, type OwnCustomerInput, type OwnEsimInput, type ProfileEsim, type TopupIncome } from "@/lib/esim-account";
import { loadShopEsimSettings } from "@/lib/esim-admin.server";
import { esimProviderConfigured, getEsimInfo, listProviderPlans } from "@/lib/esim-provider.server";
import type { ProviderRef } from "@/lib/esim-providers/types";
import { esimPlanLabel, parseProviderPlan, shopEsimPlan } from "@/lib/esim-rules";
import { countryLabel } from "@/lib/format";
import { fetchOffer } from "@/lib/shop.server";
import { durationLabel, numberTypeLabel } from "@/lib/sms-rules";
import { generateAccessToken, hashAccessToken } from "@/lib/tokens.server";
import { canAddTopup, MAX_OPEN_TOPUPS, type BookTopupInput, type CustomerCreditInput, type SettleWishInput, type TopupInput } from "@/lib/customer-credit";

type Client = SupabaseClient<Database>;
type Result = { ok: true } | { ok: false; error: string };

const failed = (what: string, error: { code?: string; message: string }): Result => {
  console.error(`[esim-customers] ${what}`, error);
  return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
};

const ORDER_COLUMNS = "id, kind, item_label, price_cents, note, created_at";
type OrderRow = { id: string; kind: string; item_label: string; price_cents: number | null; note: string | null; created_at: string };
const toOrders = (rows: OrderRow[]): CustomerOrder[] => rows.flatMap((row) => (isCustomerOrderKind(row.kind)
  ? [{ id: row.id, kind: row.kind, itemLabel: row.item_label, priceCents: row.price_cents, note: row.note, createdAt: row.created_at }]
  : []));

type IncomeRow = { id: string; customer_id: string | null; customer_name: string; amount_cents: number; stated_cents: number; code_end: string; code: string | null; redeemed_at: string | null; created_at: string };
const toIncome = (row: IncomeRow): TopupIncome => ({ id: row.id, customerId: row.customer_id, customerName: row.customer_name, amountCents: row.amount_cents, statedCents: row.stated_cents, codeEnd: row.code_end, code: row.code, redeemedAt: row.redeemed_at, bookedAt: row.created_at });

export const TOPUP_INCOME_LIMIT = 1000;
/** Booked top-ups of all customers, deleted ones included, newest first. */
export async function loadTopupIncome(supabase: Client): Promise<{ entries: TopupIncome[]; truncated: boolean }> {
  const { data, error } = await supabase
    .from("customer_topup_income")
    .select("id, customer_id, customer_name, amount_cents, stated_cents, code_end, code, redeemed_at, created_at")
    .order("created_at", { ascending: false })
    .limit(TOPUP_INCOME_LIMIT + 1);
  if (error) throw new Error(`Could not load topup income: ${error.message}`);
  const rows = data ?? [];
  return { entries: rows.slice(0, TOPUP_INCOME_LIMIT).map(toIncome), truncated: rows.length > TOPUP_INCOME_LIMIT };
}

/** Books income and transfers the full code into the booking, without redeeming it. */
export async function bookCustomerTopup(supabase: Client, input: BookTopupInput): Promise<Result> {
  const { data, error } = await supabase.rpc("book_customer_topup", { _id: input.id, _amount_cents: input.amountCents });
  if (error) return failed("could not book topup", error);
  if (data === "ok") return { ok: true };
  if (data === "gone") return { ok: false, error: "Diese Aufladung ist nicht mehr offen." };
  return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
}

/** Explicit owner confirmation after external redemption; no amount or credit changes. */
export async function markCustomerTopupRedeemed(supabase: Client, id: string): Promise<Result> {
  const { data, error } = await supabase.rpc("mark_customer_topup_redeemed", { _id: id });
  if (error) return failed("could not mark topup redeemed", error);
  return data === "ok" ? { ok: true } : { ok: false, error: "Dieser Code ist nicht mehr zum Einlösen verfügbar." };
}

/** Removes a booking made by mistake, including any retained code; credit is not changed. */
export async function deleteTopupIncome(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("customer_topup_income").delete().eq("id", id);
  return error ? failed("could not delete topup income", error) : { ok: true };
}

function simVariant(ref: unknown): "sandbox" | "travel_ota" | null {
  const variant = ref && typeof ref === "object" && !Array.isArray(ref) ? (ref as Record<string, unknown>)["esimVariant"] : null;
  return variant === "sandbox" || variant === "travel_ota" ? variant : null;
}

export async function loadOwnCustomers(supabase: Client): Promise<OwnCustomer[]> {
  const { data, error } = await supabase
    .from("esim_customers")
    .select("id, name, email, note, credit_cents, installfux_id, created_at, access_token_hash, access_created_at, esim_customer_sims(id, iccid, plan_label, valid_until, note, created_at, customer_request, customer_requested_at, provider, provider_ref), customer_numbers(id, phone_number, plan_label, valid_until, note, created_at, customer_request, customer_requested_at), esim_customer_orders(id, kind, item_label, price_cents, note, created_at), customer_credit_entries(id, amount_cents, balance_after_cents, request, target, item_label, created_at), customer_topups(id, code, amount_cents, created_at), customer_topup_income(id, customer_id, customer_name, amount_cents, stated_cents, code_end, code, redeemed_at, created_at)")
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "esim_customer_sims", ascending: false })
    .order("created_at", { referencedTable: "customer_numbers", ascending: false })
    .order("created_at", { referencedTable: "esim_customer_orders", ascending: false })
    .order("created_at", { referencedTable: "customer_credit_entries", ascending: false })
    .order("created_at", { referencedTable: "customer_topups", ascending: false })
    .order("created_at", { referencedTable: "customer_topup_income", ascending: false });
  if (error) throw new Error(`Could not load own eSIM customers: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    note: row.note,
    creditCents: row.credit_cents,
    installfuxId: row.installfux_id,
    creditEntries: row.customer_credit_entries.flatMap((entry) => (isCustomerRequest(entry.request) && (entry.target === "esim" || entry.target === "number")
      ? [{ id: entry.id, amountCents: entry.amount_cents, balanceAfterCents: entry.balance_after_cents, request: entry.request, target: entry.target, itemLabel: entry.item_label, createdAt: entry.created_at }]
      : [])),
    topupIncome: row.customer_topup_income.map(toIncome),
    topups: row.customer_topups.map((topup) => ({ id: topup.id, code: topup.code, amountCents: topup.amount_cents, createdAt: topup.created_at })),
    createdAt: row.created_at,
    // Only whether a link exists leaves the server, never its hash.
    hasLink: row.access_token_hash !== null,
    linkCreatedAt: row.access_created_at,
    esims: row.esim_customer_sims.map((sim) => ({
      id: sim.id, iccid: sim.iccid, planLabel: sim.plan_label, validUntil: sim.valid_until, note: sim.note, createdAt: sim.created_at,
      request: isCustomerRequest(sim.customer_request) ? sim.customer_request : null,
      requestedAt: sim.customer_requested_at,
      // Owner-only: this list is never sent to a customer's profile link.
      provider: sim.provider === "firsty" ? "firsty" as const : "legacy" as const,
      variant: simVariant(sim.provider_ref),
    })),
    numbers: row.customer_numbers.map((number) => ({
      id: number.id, phoneNumber: number.phone_number, planLabel: number.plan_label, validUntil: number.valid_until, note: number.note, createdAt: number.created_at,
      request: isCustomerRequest(number.customer_request) ? number.customer_request : null,
      requestedAt: number.customer_requested_at,
    })),
    orders: toOrders(row.esim_customer_orders),
  }));
}

export async function createOwnCustomer(supabase: Client, input: OwnCustomerInput): Promise<Result> {
  const { error } = await supabase.from("esim_customers").insert({ name: input.name, email: input.email, note: input.note });
  return error ? failed("could not create customer", error) : { ok: true };
}

export async function setCustomerCredit(supabase: Client, input: CustomerCreditInput): Promise<Result> {
  const { data, error } = await supabase.from("esim_customers").update({ credit_cents: input.creditCents }).eq("id", input.customerId).select("id");
  if (error) return failed("could not set customer credit", error);
  if (!data?.length) return { ok: false, error: "Dieser Kunde existiert nicht mehr." };
  return { ok: true };
}

/** Removes the customer together with the eSIMs recorded for them; nothing changes at the partner. */
export async function deleteOwnCustomer(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("esim_customers").delete().eq("id", id);
  return error ? failed("could not delete customer", error) : { ok: true };
}

export async function addOwnEsim(supabase: Client, input: OwnEsimInput): Promise<Result> {
  const { error } = await supabase.from("esim_customer_sims").insert({
    customer_id: input.customerId,
    iccid: input.iccid,
    plan_label: input.planLabel,
    valid_until: input.validUntil,
    note: input.note,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: false, error: "Diese ICCID ist bereits bei einem Kunden eingetragen." };
  if (error.code === "23503") return { ok: false, error: "Dieser Kunde existiert nicht mehr." };
  return failed("could not add eSIM", error);
}

export async function removeOwnEsim(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("esim_customer_sims").delete().eq("id", id);
  return error ? failed("could not remove eSIM", error) : { ok: true };
}

export async function addOwnNumber(supabase: Client, input: OwnNumberInput): Promise<Result> {
  const { error } = await supabase.from("customer_numbers").insert({
    customer_id: input.customerId, phone_number: input.phoneNumber, plan_label: input.planLabel, valid_until: input.validUntil, note: input.note,
  });
  if (!error) return { ok: true };
  if (error.code === "23503") return { ok: false, error: "Dieser Kunde existiert nicht mehr." };
  return failed("could not add number", error);
}

export async function removeOwnNumber(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("customer_numbers").delete().eq("id", id);
  return error ? failed("could not remove number", error) : { ok: true };
}

/** Creates the customer's profile link. Only the hash is stored, so the link is returned this once; an earlier link stops working. */
export async function createCustomerLink(supabase: Client, id: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const token = generateAccessToken();
  const { data, error } = await supabase
    .from("esim_customers")
    .update({ access_token_hash: await hashAccessToken(token), access_created_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return failed("could not create profile link", error) as { ok: false; error: string };
  if (!data || data.length === 0) return { ok: false, error: "Dieser Kunde existiert nicht mehr." };
  return { ok: true, token };
}

export async function revokeCustomerLink(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("esim_customers").update({ access_token_hash: null, access_created_at: null }).eq("id", id);
  return error ? failed("could not revoke profile link", error) : { ok: true };
}

const NO_REQUEST = { customer_request: null, customer_requested_at: null };

/** The owner marks a customer's wish as done. */
export async function clearEsimRequest(supabase: Client, id: string, target: CustomerRequestTarget): Promise<Result> {
  const { error } = target === "number"
    ? await supabase.from("customer_numbers").update(NO_REQUEST).eq("id", id)
    : await supabase.from("esim_customer_sims").update(NO_REQUEST).eq("id", id);
  return error ? failed("could not clear request", error) : { ok: true };
}

/** The owner closes an extend or cancel wish; the amount leaves the customer's credit in the same database transaction. */
export async function settleCustomerWish(supabase: Client, input: SettleWishInput): Promise<Result> {
  const { data, error } = await supabase.rpc("settle_customer_wish", { _target: input.target, _id: input.id, _amount_cents: input.amountCents });
  if (error) return failed("could not settle wish", error);
  if (data === "ok") return { ok: true };
  if (data === "insufficient") return { ok: false, error: "Das Guthaben des Kunden reicht für diesen Betrag nicht. Bitte zuerst das Guthaben erhöhen oder einen kleineren Betrag abziehen." };
  if (data === "no_wish") return { ok: false, error: "Dieser Wunsch ist nicht mehr offen." };
  return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
}

/** The owner discards a handed-in paysafe code (invalid or withdrawn); the stored code is removed, nothing is booked, and the same code is refused if handed in again. */
export async function clearCustomerTopup(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.rpc("discard_customer_topup", { _id: id });
  return error ? failed("could not clear topup", error) : { ok: true };
}

/** The owner marks a customer's order for a new package or number as done; the entry is removed. */
export async function clearCustomerOrder(supabase: Client, orderId: string): Promise<Result> {
  const { error } = await supabase.from("esim_customer_orders").delete().eq("id", orderId);
  return error ? failed("could not clear order", error) : { ok: true };
}

// ---- Behind the customer's link: no session, so the token is the only proof and is checked here every time. ----

const MAX_LIVE_READS = 10;

export async function customerIdForToken(token: string): Promise<{ id: string; name: string; credit_cents: number } | null> {
  if (!ACCESS_TOKEN_PATTERN.test(token)) return null;
  const { data, error } = await supabaseAdmin.from("esim_customers").select("id, name, credit_cents").eq("access_token_hash", await hashAccessToken(token)).maybeSingle();
  if (error) throw new Error(`Could not check profile link: ${error.message}`);
  return data;
}

async function liveFigures(ref: ProviderRef): Promise<ProfileEsim["live"]> {
  try {
    const esim = await getEsimInfo(ref);
    return { status: esim.status_qr, activatedAt: esim.plan_activated_at, expiresAt: esim.plan_expired_at, packageMb: esim.data_package_mb, usedMb: esim.data_used_mb, leftMb: esim.data_left_mb };
  } catch (error) {
    console.error("[esim-customers] live read failed", error);
    return null;
  }
}

export async function fetchCustomerProfile(token: string): Promise<CustomerProfile> {
  const customer = await customerIdForToken(token);
  if (!customer) return { state: "not_found" };
  const { data, error } = await supabaseAdmin
    .from("esim_customer_sims")
    .select("id, iccid, plan_label, valid_until, customer_request, customer_requested_at, provider, provider_ref")
    .eq("customer_id", customer.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  const orders = await supabaseAdmin.from("esim_customer_orders").select(ORDER_COLUMNS).eq("customer_id", customer.id).order("created_at", { ascending: false });
  if (orders.error) throw new Error(`Could not load profile orders: ${orders.error.message}`);
  // Example data must never be shown to a customer as their own eSIM, so live figures need the real partner access.
  const esims = await Promise.all((data ?? []).map(async (sim, index): Promise<ProfileEsim> => {
    const provider = sim.provider === "firsty" ? "firsty" : "legacy";
    const stored = sim.provider_ref && typeof sim.provider_ref === "object" && !Array.isArray(sim.provider_ref) ? sim.provider_ref : {};
    const ref: ProviderRef = { provider, iccid: sim.iccid };
    if (typeof stored["profileReference"] === "string") ref.profileReference = stored["profileReference"];
    if (typeof stored["esimReference"] === "string") ref.esimReference = stored["esimReference"];
    const readable = provider === "legacy" || Boolean(ref.profileReference && ref.esimReference);
    return {
      id: sim.id, iccid: sim.iccid, planLabel: sim.plan_label, validUntil: sim.valid_until,
      request: isCustomerRequest(sim.customer_request) ? sim.customer_request : null,
      requestedAt: sim.customer_requested_at,
      live: readable && esimProviderConfigured(provider) && index < MAX_LIVE_READS ? await liveFigures(ref) : null,
    };
  }));
  const numbers = await supabaseAdmin
    .from("customer_numbers")
    .select("id, phone_number, plan_label, valid_until, customer_request, customer_requested_at")
    .eq("customer_id", customer.id)
    .order("created_at", { ascending: false });
  if (numbers.error) throw new Error(`Could not load profile numbers: ${numbers.error.message}`);
  const topups = await supabaseAdmin.from("customer_topups").select("id, code, amount_cents, created_at").eq("customer_id", customer.id).order("created_at", { ascending: false });
  if (topups.error) throw new Error(`Could not load profile topups: ${topups.error.message}`);
  const aliases = await supabaseAdmin.from("email_aliases").select("id, address, expires_at, valid_until").eq("customer_id", customer.id).order("created_at", { ascending: false });
  if (aliases.error) throw new Error(`Could not load profile aliases: ${aliases.error.message}`);
  const now = new Date();
  return {
    state: "ready", name: customer.name, creditCents: customer.credit_cents,
    aliases: (aliases.data ?? []).map((alias) => {
      const validUntil = alias.expires_at ?? `${alias.valid_until}T23:59:59Z`;
      return { id: alias.id, address: alias.address, validUntil, isExpired: isAliasExpired(validUntil, now) };
    }),
    // The full code never goes back to the browser.
    topups: (topups.data ?? []).map((topup) => ({ id: topup.id, codeEnd: topup.code.slice(-4), amountCents: topup.amount_cents, createdAt: topup.created_at })),
    esims, orders: toOrders(orders.data ?? []),
    numbers: (numbers.data ?? []).map((number) => ({
      id: number.id, phoneNumber: number.phone_number, planLabel: number.plan_label, validUntil: number.valid_until,
      request: isCustomerRequest(number.customer_request) ? number.customer_request : null,
      requestedAt: number.customer_requested_at,
    })),
  };
}

/** Records the customer's wish for one of their own eSIMs or numbers. The conditional update keeps it to one open wish. */
export async function requestEsimChange(token: string, id: string, request: CustomerRequest, target: CustomerRequestTarget): Promise<Result> {
  const customer = await customerIdForToken(token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const wish = { customer_request: request, customer_requested_at: new Date().toISOString() };
  const { data, error } = target === "number"
    ? await supabaseAdmin.from("customer_numbers").update(wish).eq("id", id).eq("customer_id", customer.id).is("customer_request", null).select("id")
    : await supabaseAdmin.from("esim_customer_sims").update(wish).eq("id", id).eq("customer_id", customer.id).is("customer_request", null).select("id");
  if (error) return failed("could not record request", error);
  if (!data || data.length === 0) return { ok: false, error: "Dafür gibt es bereits einen offenen Wunsch." };
  return { ok: true };
}

export async function withdrawEsimRequest(token: string, id: string, target: CustomerRequestTarget): Promise<Result> {
  const customer = await customerIdForToken(token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const { error } = target === "number"
    ? await supabaseAdmin.from("customer_numbers").update(NO_REQUEST).eq("id", id).eq("customer_id", customer.id)
    : await supabaseAdmin.from("esim_customer_sims").update(NO_REQUEST).eq("id", id).eq("customer_id", customer.id);
  return error ? failed("could not withdraw request", error) : { ok: true };
}

/** What the customer picked, read from the shop's own catalogue so the label and price never come from the browser. */
async function catalogueItem(kind: CustomerOrderInput["kind"], itemId: string): Promise<{ label: string; priceCents: number | null } | null> {
  if (kind === "sms_number") {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId)) return null;
    const offer = await fetchOffer(itemId);
    if (!offer) return null;
    return { label: `SMS Nummer ${countryLabel(offer.countryCode, offer.countryName)} · ${numberTypeLabel(offer.numberType)} · ${durationLabel(offer.duration)}`, priceCents: offer.priceCents };
  }
  const [{ plans, demo }, settings] = await Promise.all([listProviderPlans(), loadShopEsimSettings()]);
  const plan = plans.flatMap((entry) => parseProviderPlan(entry) ?? []).find((entry) => entry.id === itemId);
  const shown = plan && shopEsimPlan(plan, settings.get(plan.id));
  if (!shown) return null;
  // Example tariffs carry no real price, so none is promised to the customer.
  return { label: esimPlanLabel(shown), priceCents: demo ? null : shown.priceCents };
}

/** Records the customer's order for a new package or number. Nothing is bought or charged; the owner takes it from here. */
export async function placeCustomerOrder(input: CustomerOrderInput): Promise<Result> {
  const customer = await customerIdForToken(input.token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  let item;
  try {
    item = await catalogueItem(input.kind, input.itemId);
  } catch (error) {
    console.error("[esim-customers] catalogue unavailable", error);
    return { ok: false, error: "Die Auswahl konnte gerade nicht geprüft werden. Bitte versuche es gleich noch einmal." };
  }
  if (!item) return { ok: false, error: "Diese Auswahl ist nicht mehr verfügbar. Bitte wähle neu." };
  const open = await supabaseAdmin.from("esim_customer_orders").select("id", { count: "exact", head: true }).eq("customer_id", customer.id);
  if (open.error) return failed("could not count orders", open.error);
  if (!canPlaceCustomerOrder(open.count ?? 0)) return { ok: false, error: `Du hast bereits ${MAX_OPEN_CUSTOMER_ORDERS} offene Aufträge. Bitte warte, bis wir sie bearbeitet haben.` };
  const { error } = await supabaseAdmin.from("esim_customer_orders").insert({ customer_id: customer.id, kind: input.kind, item_label: item.label, price_cents: item.priceCents, note: input.note });
  return error ? failed("could not record order", error) : { ok: true };
}

export async function withdrawCustomerOrder(token: string, orderId: string): Promise<Result> {
  const customer = await customerIdForToken(token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const { error } = await supabaseAdmin.from("esim_customer_orders").delete().eq("id", orderId).eq("customer_id", customer.id);
  return error ? failed("could not withdraw order", error) : { ok: true };
}

/** Stores a paysafe code the customer hands in. Nothing is redeemed or credited; the owner takes it from here. */
export async function addCustomerTopup(input: TopupInput): Promise<Result> {
  const customer = await customerIdForToken(input.token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const open = await supabaseAdmin.from("customer_topups").select("id", { count: "exact", head: true }).eq("customer_id", customer.id);
  if (open.error) return failed("could not count topups", open.error);
  if (!canAddTopup(open.count ?? 0)) return { ok: false, error: `Du hast bereits ${MAX_OPEN_TOPUPS} Aufladungen eingereicht. Bitte warte, bis wir sie geprüft haben.` };
  const { error } = await supabaseAdmin.from("customer_topups").insert({ customer_id: customer.id, code: input.code, amount_cents: input.amountCents });
  if (error?.code === "23505") return { ok: false, error: "Dieser Code wurde bereits eingereicht." };
  // The code itself must not end up in the logs.
  return error ? failed("could not store topup", { code: error.code, message: "insert failed" }) : { ok: true };
}

export async function withdrawCustomerTopup(token: string, id: string): Promise<Result> {
  const customer = await customerIdForToken(token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const { error } = await supabaseAdmin.from("customer_topups").delete().eq("id", id).eq("customer_id", customer.id);
  return error ? failed("could not withdraw topup", error) : { ok: true };
}
