// Pure rules for the eSIM catalogue: which provider plans the shop shows and what they cost. Client-safe.
import type { EsimVariant, ProviderId } from "@/lib/esim-providers/types";
import { suggestSalePriceCents } from "@/lib/sms-rules";

/** Where the owner tops up the second provider's balance; shown only in the owner's area. */
export const FIRSTY_TOPUP_URL = "https://partner-area.test.firsty.app/telco-billing/top-up";
/** Shown to the owner on every sandbox row and after every sandbox order. Never shown in the shop. */
export const FIRSTY_SANDBOX_WARNING = "Sandbox-eSIM von Firsty — kann nicht aufs Handy installiert werden, daher liefert kein Tarif darauf echte Daten. Für echte eSIMs Guthaben aufladen: https://partner-area.test.firsty.app/telco-billing/top-up";
/** The only plan a sandbox eSIM accepts. */
export const FIRSTY_SANDBOX_PLAN_ID = "SG050GB030DGLN";
export const FIRSTY_LIVE_BLOCKED = "Firsty travel_ota ist in dieser Umgebung gesperrt";
// Coded IDs such as `SG050GB030DGLN`, or the opaque plan references of API v3 such as `LBKC9EPPU3JNYN`.
export const FIRSTY_PLAN_ID_PATTERN = /^(?:[A-Z]{2}\d{3,}[A-Z]{2,}\d*[A-Z]*|(?=[A-Z0-9]*[A-Z])[A-Z0-9]{12,16})$/;

/** The provider a tariff belongs to, read from the shape of its ID (for example `SG050GB030DGLN`). */
export function providerForPlanId(planId: string): ProviderId {
  return FIRSTY_PLAN_ID_PATTERN.test(planId) ? "firsty" : "legacy";
}

/** True only when the server environment explicitly allows real (travel_ota) eSIMs. Always false in the browser. */
export function firstyLiveAllowed(): boolean {
  return typeof process !== "undefined" && process.env["FIRSTY_ALLOW_LIVE"] === "true";
}

/**
 * Decides the variant of an order at the second provider. Everything goes out as `sandbox` unless real eSIMs are
 * allowed and the owner explicitly picked `travel_ota`; a sandbox eSIM only takes the sandbox plan.
 */
export function checkFirstyOrder(planId: string, requested: EsimVariant | undefined, liveAllowed: boolean): { ok: true; variant: EsimVariant } | { ok: false; error: string } {
  if (requested === "travel_ota") return liveAllowed ? { ok: true, variant: "travel_ota" } : { ok: false, error: FIRSTY_LIVE_BLOCKED };
  if (planId !== FIRSTY_SANDBOX_PLAN_ID) return { ok: false, error: FIRSTY_SANDBOX_WARNING };
  return { ok: true, variant: "sandbox" };
}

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

/** The one shape a tariff ID may have: the price list, the URL (`tarif`) and the checkout all use it.
 *  It covers both providers' IDs (the second provider's upper-case codes such as `SG050GB030DGLN` included). */
export const ESIM_PLAN_ID_PATTERN = /^[\w.:-]{1,100}$/;
export function isEsimPlanId(value: unknown): value is string {
  return typeof value === "string" && ESIM_PLAN_ID_PATTERN.test(value);
}

/** A plan of the second provider as the owner sees it; not limited to the shop's regions. */
export interface FirstyPlan {
  id: string;
  name: string;
  /** ISO country code from the plan ID, lower case. */
  country: string;
  days: number | null;
  gb: number | null;
  /** Purchase cost in cents and its currency, when the price list names them. */
  costCents: number | null;
  currency: string | null;
  /** The shop region this plan would be sold under, or null when it is outside the shop's regions. */
  region: EsimRegion | null;
  /** Coverage name from the price list (API v3), e.g. "Andorra" or "Europe". */
  coverage?: string | null;
}

function nested(plan: ProviderPlan, key: string): Record<string, unknown> {
  const value = plan[key];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Reads one plan of the second provider. Country, volume and days fall back to what the plan ID encodes. */
export function parseFirstyPlan(plan: ProviderPlan): FirstyPlan | null {
  const id = [plan["planReference"], plan["reference"], plan["id"], plan["planId"], plan["code"]].map(text).find((value) => FIRSTY_PLAN_ID_PATTERN.test(value));
  if (!id) return null;
  const coded = /^([A-Z]{2})(\d{3})GB(\d{3})D/.exec(id);
  const positive = (...values: unknown[]): number | null => {
    for (const value of values) { const number = Number(text(value)); if (text(value) !== "" && Number.isFinite(number) && number > 0) return number; }
    return null;
  };
  const price = nested(plan, "price");
  const amount = positive(price["amount"], price["value"], plan["price"], plan["priceAmount"], plan["cost"]);
  const currency = text(price["currency"]) || text(plan["currency"]) || text(plan["priceCurrency"]);
  const megabytes = positive(plan["dataMb"], plan["dataAllowanceMb"], plan["dataMB"]);
  // API v3: { allowance: { unit: "mb", count }, validity: { unit: "day", count }, coverage: { regionName, countryCodes } }.
  const allowance = nested(plan, "allowance");
  const validity = nested(plan, "validity");
  const coverage = nested(plan, "coverage");
  const allowanceMb = text(allowance["unit"]).toLowerCase() === "mb" ? positive(allowance["count"]) : text(allowance["unit"]).toLowerCase() === "gb" ? (positive(allowance["count"]) ?? 0) * 1000 || null : null;
  const validityDays = text(validity["unit"]).toLowerCase().startsWith("day") ? positive(validity["count"]) : null;
  const codes = Array.isArray(coverage["countryCodes"]) ? coverage["countryCodes"].map(text).filter((code) => /^[A-Z]{2}$/i.test(code)) : [];
  const regionName = text(coverage["regionName"]);
  const country = ((codes.length === 1 ? codes[0] : undefined) ?? coded?.[1] ?? (codes.length > 1 ? "xx" : id.slice(0, 2))).toLowerCase();
  return {
    id,
    name: text(plan["name"]) || text(plan["title"]) || text(plan["displayName"]) || id,
    country,
    days: positive(plan["validityDays"], plan["durationDays"], plan["days"], validity["days"]) ?? validityDays ?? (coded ? Number(coded[3]) : null),
    gb: positive(plan["dataGb"], plan["dataAllowanceGb"], plan["dataGB"]) ?? (megabytes ? megabytes / 1024 : null) ?? (allowanceMb ? allowanceMb / 1000 : null) ?? (coded ? Number(coded[2]) : null),
    coverage: regionName || null,
    costCents: amount === null ? null : Math.round(amount * 100),
    currency: currency ? currency.toUpperCase() : null,
    region: country === "de" ? "de" : country === "eu" || /\beurop/i.test(regionName) ? "eu" : null,
  };
}

/** Reads one provider plan; returns null for plans outside the shop's regions or with unusable values.
 *  Without `provider` the legacy partner's format is read, exactly as before. */
export function parseProviderPlan(plan: ProviderPlan, provider: ProviderId = "legacy"): EsimPlanCost | null {
  if (provider === "firsty") {
    // Sold only with whole days, a volume and a shop region. API v3 states no purchase price: then the cost is 0
    // and the shop sells the plan only at the owner's own price (see loadShopCatalogue).
    const parsed = parseFirstyPlan(plan);
    if (!parsed || !isEsimPlanId(parsed.id) || !parsed.region || !parsed.gb || !parsed.days || !Number.isInteger(parsed.days)) return null;
    if (parsed.costCents !== null && parsed.currency !== "EUR") return null;
    return { id: parsed.id, region: parsed.region, days: parsed.days, gb: parsed.gb, costCents: parsed.costCents ?? 0 };
  }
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
  /** The provider recorded when the setting was first saved. */
  provider?: ProviderId;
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

/** A real eSIM can be sold only with live tariffs and a working payment method; example tariffs are never sold.
 *  A sandbox eSIM of the second provider cannot be installed, so it is never sold while real eSIMs are locked. */
export function esimBookable(state: { demo: boolean; paymentAvailable: boolean; provider?: ProviderId; variant?: EsimVariant }): boolean {
  if (state.provider === "firsty" && state.variant === "sandbox" && !firstyLiveAllowed()) return false;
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
