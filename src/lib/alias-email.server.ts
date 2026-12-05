import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { AliasInput, AliasValidityInput, EmailAlias } from "@/lib/alias-email";

type Client = SupabaseClient<Database>;
type Result = { ok: true } | { ok: false; error: string };

const failed = (what: string, error: { code?: string; message: string }): Result => {
  console.error(`[alias-email] ${what}`, error);
  return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
};

export async function loadAliases(supabase: Client): Promise<EmailAlias[]> {
  const { data, error } = await supabase
    .from("email_aliases")
    .select("id, address, customer_id, valid_until, note, created_at, esim_customers(name)")
    .order("valid_until", { ascending: true })
    .limit(500);
  if (error) {
    console.error("[alias-email] could not load aliases", error);
    throw new Error("Alias-Adressen konnten nicht geladen werden.");
  }
  return data.map((row) => ({
    id: row.id,
    address: row.address,
    customerId: row.customer_id,
    customerName: row.esim_customers?.name ?? null,
    validUntil: row.valid_until,
    note: row.note,
    createdAt: row.created_at,
  }));
}

export async function addAlias(supabase: Client, input: AliasInput): Promise<Result> {
  const { error } = await supabase.from("email_aliases").insert({
    address: input.address,
    customer_id: input.customerId,
    valid_until: input.validUntil,
    note: input.note,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: false, error: "Diese Adresse ist schon eingetragen." };
  if (error.code === "23503") return { ok: false, error: "Dieser Kunde existiert nicht mehr." };
  return failed("could not add alias", error);
}

export async function setAliasValidity(supabase: Client, input: AliasValidityInput): Promise<Result> {
  const { data, error } = await supabase
    .from("email_aliases")
    .update({ valid_until: input.validUntil })
    .eq("id", input.id)
    .select("id");
  if (error) return failed("could not change alias validity", error);
  return data.length > 0 ? { ok: true } : { ok: false, error: "Diese Adresse gibt es nicht mehr." };
}

export async function removeAlias(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("email_aliases").delete().eq("id", id);
  return error ? failed("could not remove alias", error) : { ok: true };
}
