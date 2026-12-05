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

/** The one shape a tariff ID may have: the price list, the URL (`tarif`) and the checkout all use it. */
export const ESIM_PLAN_ID_PATTERN = /^[\w.:-]{1,100}$/;
export function isEsimPlanId(value: unknown): value is string {
  return typeof value === "string" && ESIM_PLAN_ID_PATTERN.test(value);
}

/** Reads one provider plan; returns null for plans outside the shop's regions or with unusable values. */
export function parseProviderPlan(plan: ProviderPlan): EsimPlanCost | null {
  const id = text(plan["id"]);
  if (!isEsimPlanId(id)) return null;
  // Prices are sold as euros and volumes shown as GB: a plan that names another unit is not offered.
  const currency = text(plan["currency"]);
  const unit = text(plan["data_unit"]);
  if ((currency && currency.toUpperCase() !== "EUR") || (unit && unit.toUpperCase() !== "GB")) return null;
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

/** A real eSIM can be sold only with live tariffs and a working payment method; example tariffs are never sold. */
export function esimBookable(state: { demo: boolean; paymentAvailable: boolean }): boolean {
  return !state.demo && state.paymentAvailable;
}

/** How long a purchase may stay "in progress" before the owner may start it again. */
export const ESIM_RETRY_AFTER_MS = 2 * 60_000;

/** Whether the owner may (re)start the issue of a paid eSIM. The server checks the same thing atomically. */
export function esimRetryAllowed(
  order: { paymentStatus: string; fulfillmentStatus: string; claimedAt: string | null },
  now: Date,
): boolean {
  if (order.paymentStatus !== "paid") return false;
  if (order.fulfillmentStatus === "needs_review") return true;
  if (order.fulfillmentStatus !== "provisioning") return false;
  const claimed = order.claimedAt ? new Date(order.claimedAt).getTime() : Number.NaN;
  return Number.isFinite(claimed) && now.getTime() - claimed >= ESIM_RETRY_AFTER_MS;
}

/** The ICCID from the partner's answer to an issue request, or null when no eSIM was issued (e.g. out of stock). */
export function issuedIccid(response: unknown): string | null {
  if (!response || typeof response !== "object" || Array.isArray(response)) return null;
  const iccid = text((response as Record<string, unknown>)["iccid"]);
  return /^\d{18,22}$/.test(iccid) ? iccid : null;
}

export type EsimLinkState =
  | "not_found"
  | "revoked"
  | "awaiting_payment"
  | "payment_failed"
  | "provisioning"
  | "needs_review"
  | "ready";

/** What the buyer's private eSIM link shows. Activation data is released only for a paid, issued eSIM. */
export function resolveEsimLinkState(order: {
  paymentStatus: string;
  fulfillmentStatus: string;
  revoked: boolean;
  iccid: string | null;
}): Exclude<EsimLinkState, "not_found"> {
  if (order.revoked) return "revoked";
  if (order.paymentStatus === "pending") return "awaiting_payment";
  if (order.paymentStatus !== "paid") return "payment_failed";
  if (order.fulfillmentStatus === "ready" && order.iccid) return "ready";
  if (order.fulfillmentStatus === "needs_review") return "needs_review";
  return "provisioning";
}

export function esimPlanLabel(plan: { region: string; days: number; gb: number | null }): string {
  const region = plan.region === "de" || plan.region === "eu" ? ESIM_REGION_NAMES[plan.region] : plan.region;
  return `eSIM ${region} · ${volumeLabel(plan.gb)} · ${plan.days} ${plan.days === 1 ? "Tag" : "Tage"}`;
}

/** The plan the home page advertises: 10 GB for Europe when there is one, else the cheapest data package. */
export function featuredEsimPlan(plans: EsimPlan[]): EsimPlan | null {
  const packages = plans.filter((plan) => plan.gb !== null);
  const pool = packages.length > 0 ? packages : plans;
  const preferred = pool.filter((plan) => plan.region === "eu" && plan.gb === 10);
  const candidates = preferred.length > 0 ? preferred : pool;
  return candidates.reduce<EsimPlan | null>((best, plan) => (best === null || plan.priceCents < best.priceCents ? plan : best), null);
}
