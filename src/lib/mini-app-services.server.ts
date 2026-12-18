import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin } from "@/lib/admin.server";
import { providerForPlanId } from "@/lib/esim-rules";
import {
  applyCustomerPrices,
  miniAppAllowListSchema,
  miniAppOrdersSchema,
  type MiniAppAllowEntry,
  type MiniAppCustomerPrices,
  type MiniAppCustomerPricesInput,
  type MiniAppItem,
  type MiniAppOrder,
  type MiniAppService,
  type MiniAppServiceInput,
} from "@/lib/mini-app-services";

type Client = SupabaseClient<Database>;
type ActionResult = { ok: true } | { ok: false; error: string };
type PriceRow = {
  phone: string;
  label: string;
  customer_id?: string | null;
  prices: Record<string, number>;
};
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
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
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
  return { ok: true, id: (data[0] as { id: string }).id };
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
  const { data, error } = await priceTable(supabase).select("*").order("created_at");
  if (error) throw error;
  return (data as PriceRow[]).map((row) => ({
    phone: row.phone,
    label: row.label,
    customerId: row.customer_id ?? null,
    prices: row.prices,
  }));
}

export async function saveMiniAppCustomerPrices(
  supabase: Client,
  userId: string,
  input: MiniAppCustomerPricesInput,
): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const values = {
    customer_id: input.customerId,
    prices: input.prices,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = input.isNew
    ? await priceTable(supabase)
        .insert({ phone: input.phone, ...values })
        .select("phone")
    : await priceTable(supabase).update(values).eq("phone", input.phone).select("phone");
  if (error?.code === "23505") return { ok: false, error: "Diese Nummer ist schon eingetragen." };
  if (error || !data?.length) {
    console.error("[mini-app] could not store customer prices", error);
    return { ok: false, error: "Die Nummer konnte nicht gespeichert werden." };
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
 * Active services with the prices that apply to this phone number, and the customer it is released for. `ref` names provider and plan ID, so the owner
 * can fulfil the order; the Mini App's server keeps it to itself.
 */
export async function loadServicesForCustomer(phone: string) {
  const [services, own] = await Promise.all([
    loadServices(supabaseAdmin),
    priceTable(supabaseAdmin).select("*").eq("phone", phone).maybeSingle(),
  ]);
  if (own.error) throw own.error;
  const entry = own.data as PriceRow | null;
  let customer: { id: string; name: string } | null = null;
  if (entry?.customer_id) {
    const found = await supabaseAdmin
      .from("esim_customers")
      .select("id, name")
      .eq("id", entry.customer_id)
      .maybeSingle();
    if (found.error) throw found.error;
    customer = found.data;
  }
  const priced = applyCustomerPrices(
    services.filter((service) => service.active),
    entry?.prices ?? {},
  ).map(({ active: _active, items, ...service }) => ({
    ...service,
    items: items.map(({ type, id, label }) =>
      type === "esim"
        ? { label, ref: `${providerForPlanId(id) === "firsty" ? "Firsty" : "Legacy"} ${id}` }
        : { label },
    ),
  }));
  return { services: priced, customer };
}

/** Reads from the Mini App's own storage; its server answers only this one, with the shared token. */
async function readMiniApp(path: string): Promise<unknown> {
  const url = process.env["MINI_APP_URL"];
  const token = process.env["MINI_APP_TOKEN"];
  if (!url || !token) throw new Error("MINI_APP_URL and MINI_APP_TOKEN must be set");
  const response = await fetch(new URL(path, url), {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    console.error(`[mini-app] ${path} could not be read`, response.status);
    throw new Error("Mini App refused the request");
  }
  return response.json();
}

export async function loadMiniAppOrders(supabase: Client, userId: string): Promise<MiniAppOrder[]> {
  await assertAdmin(supabase, userId);
  return miniAppOrdersSchema.parse(await readMiniApp("/api/admin/orders"));
}

export async function loadMiniAppAllowList(
  supabase: Client,
  userId: string,
): Promise<MiniAppAllowEntry[]> {
  await assertAdmin(supabase, userId);
  return miniAppAllowListSchema.parse(await readMiniApp("/api/admin/allow"));
}
