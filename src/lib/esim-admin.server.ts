// eSIM management for the owner and the stored per-plan settings. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { listProviderPlans } from "@/lib/esim-provider.server";
import { esimSalePriceCents, parseProviderPlan, type EsimPlanCost, type EsimPlanSetting } from "@/lib/esim-rules";

type Client = SupabaseClient<Database>;
export type EsimActionResult = { ok: true } | { ok: false; error: string };

/** Private owner settings; caller is an authorized admin or the server-side catalogue filter. */
export async function loadEsimSettings(supabase: Client): Promise<Map<string, EsimPlanSetting>> {
  const { data, error } = await supabase.from("esim_plan_settings").select("plan_id, hidden, price_cents");
  if (error) throw new Error(`Could not load eSIM settings: ${error.message}`);
  return new Map((data ?? []).map((row) => [row.plan_id, { hidden: row.hidden, priceCents: row.price_cents }]));
}

/** Internal configuration for filtering/pricing only. Never return this map to a visitor. */
export async function loadShopEsimSettings(): Promise<Map<string, EsimPlanSetting>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return loadEsimSettings(supabaseAdmin);
}

/** One plan as the owner sees it, including the private purchase cost. */
export interface AdminEsimPlan extends EsimPlanCost {
  standardPriceCents: number;
  ownPriceCents: number | null;
  hidden: boolean;
}

export interface AdminEsim {
  plans: AdminEsimPlan[];
  /** True while the list is example data because no provider access is connected yet. */
  demo: boolean;
  unavailable: boolean;
}

export async function loadAdminEsim(supabase: Client): Promise<AdminEsim> {
  const settings = await loadEsimSettings(supabase);
  try {
    const { plans, demo } = await listProviderPlans();
    return {
      plans: plans.flatMap((plan) => {
        const parsed = parseProviderPlan(plan);
        if (!parsed) return [];
        const setting = settings.get(parsed.id);
        return [{
          ...parsed,
          standardPriceCents: esimSalePriceCents(parsed.costCents),
          ownPriceCents: setting?.priceCents ?? null,
          hidden: setting?.hidden ?? false,
        }];
      }),
      demo,
      unavailable: false,
    };
  } catch (error) {
    console.error("[esim] admin price list unavailable", error);
    return { plans: [], demo: false, unavailable: true };
  }
}

async function store(supabase: Client, row: Database["public"]["Tables"]["esim_plan_settings"]["Insert"]): Promise<EsimActionResult> {
  const { error } = await supabase.from("esim_plan_settings").upsert({ ...row, updated_at: new Date().toISOString() });
  if (error) {
    console.error("[esim] could not store plan setting", error);
    return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

/** Sets the owner's own sale price for a plan; null returns to the standard price. */
export function setEsimPlanPrice(supabase: Client, planId: string, priceCents: number | null): Promise<EsimActionResult> {
  return store(supabase, { plan_id: planId, price_cents: priceCents });
}

export function setEsimPlanHidden(supabase: Client, planId: string, hidden: boolean): Promise<EsimActionResult> {
  return store(supabase, { plan_id: planId, hidden });
}
