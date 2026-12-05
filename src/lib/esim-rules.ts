// Pure rules for the eSIM catalogue: which provider plans the shop shows and what they cost. Client-safe.
import { suggestSalePriceCents } from "@/lib/sms-rules";

/** Surcharge on the purchase cost; the result is rounded up to a whole euro like the number offers. */
export const ESIM_MARKUP_PERCENT = 100;

export type EsimRegion = "de" | "eu";
export const ESIM_REGIONS: readonly EsimRegion[] = ["de", "eu"];
export const ESIM_REGION_NAMES: Record<EsimRegion, string> = { de: "Deutschland", eu: "Europa" };

/** A plan as the provider's price list sends it (all values arrive as strings). */
export type ProviderPlan = Record<string, unknown>;

/** Server-side view of a plan, including the private purchase cost. */
export interface EsimPlanCost {
  id: string;
  region: EsimRegion;
  days: number;
  /** null means unlimited data. */
  gb: number | null;
  costCents: number;
}

/** What visitors see: never contains the purchase cost. */
export interface EsimPlan {
  id: string;
  region: EsimRegion;
  days: number;
  gb: number | null;
  priceCents: number;
}

export interface EsimFilters {
  region: string;
  volume: string;
  days: string;
}

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function planRegion(plan: ProviderPlan): EsimRegion | null {
  const type = text(plan["plan_type"]).toLowerCase();
  if (type === "country") return text(plan["countryIso2"]).toUpperCase() === "DE" ? "de" : null;
  if (type === "region") return /^europe\b/i.test(text(plan["name"])) ? "eu" : null;
  return null;
}

/** Reads one provider plan; returns null for plans outside the shop's regions or with unusable values. */
export function parseProviderPlan(plan: ProviderPlan): EsimPlanCost | null {
  const id = text(plan["id"]);
  const region = planRegion(plan);
  const days = Number(text(plan["days"]));
  const price = Number(text(plan["price"]));
  if (!id || !region || !Number.isInteger(days) || days <= 0 || !Number.isFinite(price) || price <= 0) return null;

  const data = text(plan["data"]);
  const amount = Number(data);
  let gb: number | null;
  if (data !== "" && Number.isFinite(amount) && amount > 0) gb = amount;
  else if (/unlimited/i.test(`${data} ${text(plan["name"])}`)) gb = null;
  else return null;

  return { id, region, days, gb, costCents: Math.round(price * 100) };
}

export function esimSalePriceCents(costCents: number): number {
  return suggestSalePriceCents(costCents / 100, ESIM_MARKUP_PERCENT);
}

export function toPublicPlan(plan: EsimPlanCost): EsimPlan {
  return { id: plan.id, region: plan.region, days: plan.days, gb: plan.gb, priceCents: esimSalePriceCents(plan.costCents) };
}

/** What the owner set for one plan in the admin area. */
export interface EsimPlanSetting {
  hidden: boolean;
  /** The owner's own sale price; null keeps the standard price. */
  priceCents: number | null;
}

/** What the shop shows for a plan: nothing when the owner hid it, and the owner's own price before the standard one. */
export function shopEsimPlan(plan: EsimPlanCost, setting?: EsimPlanSetting): EsimPlan | null {
  if (setting?.hidden) return null;
  const standard = toPublicPlan(plan);
  return setting?.priceCents != null ? { ...standard, priceCents: setting.priceCents } : standard;
}

export function volumeLabel(gb: number | null): string {
  if (gb === null) return "Unbegrenzt";
  return gb < 1 ? `${Math.round(gb * 1000)} MB` : `${gb} GB`;
}

export function filterEsimPlans(plans: EsimPlan[], filters: EsimFilters): EsimPlan[] {
  return plans
    .filter((plan) => filters.region === "all" || plan.region === filters.region)
    .filter((plan) => filters.volume === "all" || (filters.volume === "unlimited" ? plan.gb === null : plan.gb === Number(filters.volume)))
    .filter((plan) => filters.days === "all" || plan.days === Number(filters.days))
    .sort((a, b) => ESIM_REGIONS.indexOf(a.region) - ESIM_REGIONS.indexOf(b.region)
      || a.days - b.days || (a.gb ?? Infinity) - (b.gb ?? Infinity));
}
