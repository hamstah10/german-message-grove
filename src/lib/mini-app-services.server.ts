import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin } from "@/lib/admin.server";
import {
  applyCustomerPrices,
  type MiniAppCustomerPrices,
  type MiniAppCustomerPricesInput,
  type MiniAppService,
  type MiniAppServiceInput,
} from "@/lib/mini-app-services";

type Client = SupabaseClient<Database>;
type ActionResult = { ok: true } | { ok: false; error: string };
type Row = {
  id: string;
  name: string;
  description: string;
  price_cents: number | null;
  active: boolean;
};

const COLUMNS = "id, name, description, price_cents, active";
// The generated database types do not know these tables yet; rows are typed by hand until they do.
const table = (client: Client) => (client as unknown as SupabaseClient).from("mini_app_services");
const priceTable = (client: Client) =>
  (client as unknown as SupabaseClient).from("mini_app_customer_prices");

const fromRow = (row: Row): MiniAppService => ({
  id: row.id,
  name: row.name,
  description: row.description,
  priceCents: row.price_cents,
  active: row.active,
});

export async function loadMiniAppServices(
  supabase: Client,
  userId: string,
): Promise<MiniAppService[]> {
  await assertAdmin(supabase, userId);
  const { data, error } = await table(supabase).select(COLUMNS).order("created_at").order("name");
  if (error) throw error;
  return (data as Row[]).map(fromRow);
}

export async function saveMiniAppService(
  supabase: Client,
  userId: string,
  input: MiniAppServiceInput,
): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const values = {
    name: input.name,
    description: input.description,
    price_cents: input.priceCents,
    active: input.active,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = input.id
    ? await table(supabase).update(values).eq("id", input.id).select("id")
    : await table(supabase).insert(values).select("id");
  if (error || !data?.length) {
    console.error("[mini-app] could not store service", error);
    return { ok: false, error: "Die Leistung konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

/** What the Mini App may offer: active services only. */
export async function loadActiveMiniAppServices(): Promise<Omit<MiniAppService, "active">[]> {
  const { data, error } = await table(supabaseAdmin)
    .select(COLUMNS)
    .eq("active", true)
    .order("created_at")
    .order("name");
  if (error) throw error;
  return (data as Row[]).map((row) => {
    const { active: _active, ...service } = fromRow(row);
    return service;
  });
}

export async function loadMiniAppCustomerPrices(
  supabase: Client,
  userId: string,
): Promise<MiniAppCustomerPrices[]> {
  await assertAdmin(supabase, userId);
  const { data, error } = await priceTable(supabase)
    .select("phone, label, prices")
    .order("created_at");
  if (error) throw error;
  return data as MiniAppCustomerPrices[];
}

export async function saveMiniAppCustomerPrices(
  supabase: Client,
  userId: string,
  input: MiniAppCustomerPricesInput,
): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const values = { label: input.label, prices: input.prices, updated_at: new Date().toISOString() };
  const { data, error } = input.isNew
    ? await priceTable(supabase)
        .insert({ phone: input.phone, ...values })
        .select("phone")
    : await priceTable(supabase).update(values).eq("phone", input.phone).select("phone");
  if (error?.code === "23505")
    return { ok: false, error: "Für diese Nummer gibt es schon eigene Preise." };
  if (error || !data?.length) {
    console.error("[mini-app] could not store customer prices", error);
    return { ok: false, error: "Die Preise konnten nicht gespeichert werden." };
  }
  return { ok: true };
}

export async function deleteMiniAppCustomerPrices(
  supabase: Client,
  userId: string,
  phone: string,
): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const { error } = await priceTable(supabase).delete().eq("phone", phone);
  if (error) {
    console.error("[mini-app] could not delete customer prices", error);
    return { ok: false, error: "Der Eintrag konnte nicht gelöscht werden." };
  }
  return { ok: true };
}

/** Active services with the prices that apply to this phone number. */
export async function loadServicesForCustomer(phone: string) {
  const [services, own] = await Promise.all([
    loadActiveMiniAppServices(),
    priceTable(supabaseAdmin).select("prices").eq("phone", phone).maybeSingle(),
  ]);
  if (own.error) throw own.error;
  return applyCustomerPrices(
    services,
    (own.data as { prices: Record<string, number> } | null)?.prices ?? {},
  );
}
