import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin } from "@/lib/admin.server";
import type { MiniAppService, MiniAppServiceInput } from "@/lib/mini-app-services";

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
// The generated database types do not know this table yet; rows are typed by hand until they do.
const table = (client: Client) => (client as unknown as SupabaseClient).from("mini_app_services");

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
