import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin } from "@/lib/admin.server";
import { providerForPlanId } from "@/lib/esim-rules";
import {
  applyCustomerPrices,
  miniAppOrdersSchema,
  type MiniAppCustomerPrices,
  type MiniAppCustomerPricesInput,
  type MiniAppItem,
  type MiniAppOrder,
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
  items: MiniAppItem[] | null;
};

// The generated database types do not know these tables yet; rows are typed by hand until they do.
const table = (client: Client) => (client as unknown as SupabaseClient).from("mini_app_services");
const priceTable = (client: Client) =>
  (client as unknown as SupabaseClient).from("mini_app_customer_prices");

/** All services; parts that are services themselves carry their current name. */
async function loadServices(client: Client): Promise<MiniAppService[]> {
  const { data, error } = await table(client).select("*").order("created_at").order("name");
  if (error) throw error;
  const rows = data as Row[];
  const names = new Map(rows.map((row) => [row.id, row.name]));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    priceCents: row.price_cents,
    active: row.active,
    items: (row.items ?? []).map((item) =>
      item.type === "service" ? { ...item, label: names.get(item.id) ?? item.label } : item,
    ),
  }));
}

export async function loadMiniAppServices(
  supabase: Client,
  userId: string,
): Promise<MiniAppService[]> {
  await assertAdmin(supabase, userId);
  return loadServices(supabase);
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
    items: input.items,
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

/** What the Mini App may offer: active services only. Package contents carry no plan ID and no provider. */
export async function loadActiveMiniAppServices() {
  return (await loadServices(supabaseAdmin))
    .filter((service) => service.active)
    .map(({ active: _active, items, ...service }) => ({
      ...service,
      items: items.map(({ label }) => ({ label })),
    }));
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

/**
 * Active services with the prices that apply to this phone number. `ref` names provider and plan ID, so the owner
 * can fulfil the order; the Mini App's server keeps it to itself.
 */
export async function loadServicesForCustomer(phone: string) {
  const [services, own] = await Promise.all([
    loadServices(supabaseAdmin),
    priceTable(supabaseAdmin).select("prices").eq("phone", phone).maybeSingle(),
  ]);
  if (own.error) throw own.error;
  return applyCustomerPrices(
    services.filter((service) => service.active),
    (own.data as { prices: Record<string, number> } | null)?.prices ?? {},
  ).map(({ active: _active, items, ...service }) => ({
    ...service,
    items: items.map(({ type, id, label }) =>
      type === "esim"
        ? { label, ref: `${providerForPlanId(id) === "firsty" ? "Firsty" : "Legacy"} ${id}` }
        : { label },
    ),
  }));
}

/** Orders live in the Mini App's own storage; its server hands them out to this one with the shared token. */
export async function loadMiniAppOrders(supabase: Client, userId: string): Promise<MiniAppOrder[]> {
  await assertAdmin(supabase, userId);
  const url = process.env["MINI_APP_URL"];
  const token = process.env["MINI_APP_TOKEN"];
  if (!url || !token) throw new Error("MINI_APP_URL and MINI_APP_TOKEN must be set");
  const response = await fetch(new URL("/api/admin/orders", url), {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    console.error("[mini-app] orders could not be read", response.status);
    throw new Error("Mini App refused the request");
  }
  return miniAppOrdersSchema.parse(await response.json());
}
