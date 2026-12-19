// eSIM management for the owner and the stored per-plan settings. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { esimProviderConfigured, listProviderPlans } from "@/lib/esim-provider.server";
import type { ProviderId } from "@/lib/esim-providers/types";
import { esimBookable, esimSalePriceCents, firstyLiveAllowed, parseFirstyPlan, parseProviderPlan, providerForPlanId, shopEsimPlan, type EsimPlan, type EsimPlanCost, type EsimPlanSetting, type FirstyPlan } from "@/lib/esim-rules";

type Client = SupabaseClient<Database>;
export type EsimActionResult = { ok: true } | { ok: false; error: string };

/** Private owner settings; caller is an authorized admin or the server-side catalogue filter. */
export async function loadEsimSettings(supabase: Client): Promise<Map<string, EsimPlanSetting>> {
  const { data, error } = await supabase.from("esim_plan_settings").select("plan_id, hidden, price_cents, provider");
  if (error) throw new Error(`Could not load eSIM settings: ${error.message}`);
  return new Map((data ?? []).map((row) => [row.plan_id, { hidden: row.hidden, priceCents: row.price_cents, provider: row.provider === "firsty" ? "firsty" : "legacy" }]));
}

/** Internal configuration for filtering/pricing only. Never return this map to a visitor. */
export async function loadShopEsimSettings(): Promise<Map<string, EsimPlanSetting>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return loadEsimSettings(supabaseAdmin);
}

export interface ShopEsimEntry { plan: EsimPlanCost; shown: EsimPlan; provider: ProviderId }

/**
 * What the shop sells: the legacy partner's plans as before, plus plans of the second provider only when it is
 * connected, real eSIMs are allowed and the owner switched the plan on. A failure there never hides the legacy plans.
 */
export async function loadShopCatalogue(): Promise<{ entries: ShopEsimEntry[]; demo: boolean }> {
  const [{ plans, demo }, settings] = await Promise.all([listProviderPlans("legacy"), loadShopEsimSettings()]);
  const entries: ShopEsimEntry[] = plans.flatMap((raw) => {
    const plan = parseProviderPlan(raw, "legacy");
    const shown = plan && shopEsimPlan(plan, settings.get(plan.id));
    return plan && shown ? [{ plan, shown, provider: "legacy" as const }] : [];
  });
  if (esimProviderConfigured("firsty") && esimBookable({ demo: false, paymentAvailable: true, provider: "firsty", variant: "sandbox" })) {
    try {
      for (const raw of (await listProviderPlans("firsty")).plans) {
        const plan = parseProviderPlan(raw, "firsty");
        const setting = plan && settings.get(plan.id);
        // Opt-in: a plan of the second provider is sold only after the owner saved a setting for it,
        // and without a stated purchase price only at the owner's own price.
        const shown = plan && setting && (plan.costCents > 0 || setting.priceCents != null) && shopEsimPlan(plan, setting);
        if (plan && shown && !entries.some((entry) => entry.plan.id === plan.id)) entries.push({ plan, shown, provider: "firsty" });
      }
    } catch (error) {
      console.error("[esim] second provider's price list unavailable", error);
    }
  }
  return { entries, demo };
}

/** One plan as the owner sees it, including the private purchase cost. */
export interface AdminEsimPlan extends EsimPlanCost {
  provider: ProviderId;
  standardPriceCents: number;
  ownPriceCents: number | null;
  hidden: boolean;
}

/** A plan of the second provider with the owner's settings: own sale price, shop visibility, and whether the shop can show it at all. */
export interface AdminFirstyPlan extends FirstyPlan {
  ownPriceCents: number | null;
  hidden: boolean;
  /** True when the plan fits a shop region with whole days and a volume, so it can appear in the shop. */
  shopable: boolean;
}

export interface AdminEsim {
  plans: AdminEsimPlan[];
  /** True while the list is example data because no provider access is connected yet. */
  demo: boolean;
  unavailable: boolean;
  /** The second provider's catalogue for the owner; `liveAllowed` says whether real (travel_ota) eSIMs may be ordered. */
  firsty: { plans: AdminFirstyPlan[]; demo: boolean; unavailable: boolean; liveAllowed: boolean };
}

async function loadFirstyCatalogue(settings: Map<string, EsimPlanSetting>): Promise<AdminEsim["firsty"] & { shopPlans: EsimPlanCost[] }> {
  const liveAllowed = firstyLiveAllowed();
  try {
    const { plans, demo } = await listProviderPlans("firsty");
    return {
      plans: plans.flatMap((plan) => {
        const parsed = parseFirstyPlan(plan);
        if (!parsed) return [];
        const setting = settings.get(parsed.id);
        return [{ ...parsed, ownPriceCents: setting?.priceCents ?? null, hidden: setting?.hidden ?? true, shopable: parseProviderPlan(plan, "firsty") !== null }];
      }),
      shopPlans: demo ? [] : plans.flatMap((plan) => parseProviderPlan(plan, "firsty") ?? []),
      demo, unavailable: false, liveAllowed,
    };
  } catch (error) {
    console.error("[esim] second provider's catalogue unavailable", error);
    return { plans: [], shopPlans: [], demo: false, unavailable: true, liveAllowed };
  }
}

export async function loadAdminEsim(supabase: Client): Promise<AdminEsim> {
  const settings = await loadEsimSettings(supabase);
  const { shopPlans, ...firsty } = await loadFirstyCatalogue(settings);
  const row = (parsed: EsimPlanCost, provider: ProviderId): AdminEsimPlan => {
    const setting = settings.get(parsed.id);
    return {
      ...parsed,
      provider,
      standardPriceCents: esimSalePriceCents(parsed.costCents),
      ownPriceCents: setting?.priceCents ?? null,
      // A plan of the second provider stays out of the shop until the owner switches it on.
      hidden: setting?.hidden ?? provider === "firsty",
    };
  };
  try {
    const { plans, demo } = await listProviderPlans("legacy");
    return {
      plans: [...plans.flatMap((plan) => { const parsed = parseProviderPlan(plan, "legacy"); return parsed ? [row(parsed, "legacy")] : []; }), ...shopPlans.map((plan) => row(plan, "firsty"))],
      demo,
      unavailable: false,
      firsty,
    };
  } catch (error) {
    console.error("[esim] admin price list unavailable", error);
    return { plans: [], demo: false, unavailable: true, firsty };
  }
}

async function store(supabase: Client, row: Database["public"]["Tables"]["esim_plan_settings"]["Insert"]): Promise<EsimActionResult> {
  // The provider follows from the plan ID and is written with the row; it never changes afterwards.
  const provider = providerForPlanId(row.plan_id);
  let values = { ...row, provider, updated_at: new Date().toISOString() };
  if (provider === "firsty" && row.hidden === undefined) {
    // A first price for a plan of the second provider must not switch it on in the shop by itself.
    const existing = await supabase.from("esim_plan_settings").select("plan_id").eq("plan_id", row.plan_id).maybeSingle();
    if (existing.error) return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
    if (!existing.data) values = { ...values, hidden: true };
  }
  const { error } = await supabase.from("esim_plan_settings").upsert(values);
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
