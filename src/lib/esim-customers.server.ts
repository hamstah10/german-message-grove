// Customers and eSIMs the owner records by hand. Server only; the tables are admin-only through RLS.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { ACCESS_TOKEN_PATTERN, isCustomerRequest, type CustomerProfile, type CustomerRequest, type OwnCustomer, type OwnCustomerInput, type OwnEsimInput, type ProfileEsim } from "@/lib/esim-account";
import { esimProviderConfigured, readEsimDetails } from "@/lib/esim-provider.server";
import { generateAccessToken, hashAccessToken } from "@/lib/tokens.server";

type Client = SupabaseClient<Database>;
type Result = { ok: true } | { ok: false; error: string };

const failed = (what: string, error: { code?: string; message: string }): Result => {
  console.error(`[esim-customers] ${what}`, error);
  return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
};

export async function loadOwnCustomers(supabase: Client): Promise<OwnCustomer[]> {
  const { data, error } = await supabase
    .from("esim_customers")
    .select("id, name, email, note, created_at, access_token_hash, access_created_at, esim_customer_sims(id, iccid, plan_label, valid_until, note, created_at, customer_request, customer_requested_at)")
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "esim_customer_sims", ascending: false });
  if (error) throw new Error(`Could not load own eSIM customers: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    note: row.note,
    createdAt: row.created_at,
    // Only whether a link exists leaves the server, never its hash.
    hasLink: row.access_token_hash !== null,
    linkCreatedAt: row.access_created_at,
    esims: row.esim_customer_sims.map((sim) => ({
      id: sim.id, iccid: sim.iccid, planLabel: sim.plan_label, validUntil: sim.valid_until, note: sim.note, createdAt: sim.created_at,
      request: isCustomerRequest(sim.customer_request) ? sim.customer_request : null,
      requestedAt: sim.customer_requested_at,
    })),
  }));
}

export async function createOwnCustomer(supabase: Client, input: OwnCustomerInput): Promise<Result> {
  const { error } = await supabase.from("esim_customers").insert({ name: input.name, email: input.email, note: input.note });
  return error ? failed("could not create customer", error) : { ok: true };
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

/** The owner marks a customer's wish as done. */
export async function clearEsimRequest(supabase: Client, simId: string): Promise<Result> {
  const { error } = await supabase.from("esim_customer_sims").update({ customer_request: null, customer_requested_at: null }).eq("id", simId);
  return error ? failed("could not clear request", error) : { ok: true };
}

// ---- Behind the customer's link: no session, so the token is the only proof and is checked here every time. ----

const MAX_LIVE_READS = 10;

async function customerIdForToken(token: string): Promise<{ id: string; name: string } | null> {
  if (!ACCESS_TOKEN_PATTERN.test(token)) return null;
  const { data, error } = await supabaseAdmin.from("esim_customers").select("id, name").eq("access_token_hash", await hashAccessToken(token)).maybeSingle();
  if (error) throw new Error(`Could not check profile link: ${error.message}`);
  return data;
}

async function liveFigures(iccid: string): Promise<ProfileEsim["live"]> {
  try {
    const { esim } = await readEsimDetails(iccid);
    return { status: esim.status_qr, expiresAt: esim.plan_expired_at, packageMb: esim.data_package_mb, usedMb: esim.data_used_mb, leftMb: esim.data_left_mb };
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
    .select("id, iccid, plan_label, valid_until, customer_request, customer_requested_at")
    .eq("customer_id", customer.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  // Example data must never be shown to a customer as their own eSIM, so live figures need the real partner access.
  const live = esimProviderConfigured();
  const esims = await Promise.all((data ?? []).map(async (sim, index): Promise<ProfileEsim> => ({
    id: sim.id, iccid: sim.iccid, planLabel: sim.plan_label, validUntil: sim.valid_until,
    request: isCustomerRequest(sim.customer_request) ? sim.customer_request : null,
    requestedAt: sim.customer_requested_at,
    live: live && index < MAX_LIVE_READS ? await liveFigures(sim.iccid) : null,
  })));
  return { state: "ready", name: customer.name, esims };
}

/** Records the customer's wish for one of their own eSIMs. The conditional update keeps it to one open wish. */
export async function requestEsimChange(token: string, simId: string, request: CustomerRequest): Promise<Result> {
  const customer = await customerIdForToken(token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const { data, error } = await supabaseAdmin
    .from("esim_customer_sims")
    .update({ customer_request: request, customer_requested_at: new Date().toISOString() })
    .eq("id", simId).eq("customer_id", customer.id).is("customer_request", null)
    .select("id");
  if (error) return failed("could not record request", error);
  if (!data || data.length === 0) return { ok: false, error: "Für diese eSIM gibt es bereits einen offenen Wunsch." };
  return { ok: true };
}

export async function withdrawEsimRequest(token: string, simId: string): Promise<Result> {
  const customer = await customerIdForToken(token);
  if (!customer) return { ok: false, error: "Dieser Link ist nicht mehr gültig." };
  const { error } = await supabaseAdmin
    .from("esim_customer_sims")
    .update({ customer_request: null, customer_requested_at: null })
    .eq("id", simId).eq("customer_id", customer.id);
  return error ? failed("could not withdraw request", error) : { ok: true };
}
