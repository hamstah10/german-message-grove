// Customers and eSIMs the owner records by hand. Server only; the tables are admin-only through RLS.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { OwnCustomer, OwnCustomerInput, OwnEsimInput } from "@/lib/esim-account";

type Client = SupabaseClient<Database>;
type Result = { ok: true } | { ok: false; error: string };

const failed = (what: string, error: { code?: string; message: string }): Result => {
  console.error(`[esim-customers] ${what}`, error);
  return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
};

export async function loadOwnCustomers(supabase: Client): Promise<OwnCustomer[]> {
  const { data, error } = await supabase
    .from("esim_customers")
    .select("id, name, email, note, created_at, esim_customer_sims(id, iccid, plan_label, valid_until, note, created_at)")
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "esim_customer_sims", ascending: false });
  if (error) throw new Error(`Could not load own eSIM customers: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    note: row.note,
    createdAt: row.created_at,
    esims: row.esim_customer_sims.map((sim) => ({ id: sim.id, iccid: sim.iccid, planLabel: sim.plan_label, validUntil: sim.valid_until, note: sim.note, createdAt: sim.created_at })),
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
