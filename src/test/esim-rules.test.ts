import { describe, expect, it } from "vitest";
import { esimSalePriceCents, filterEsimPlans, parseProviderPlan, shopEsimPlan, toPublicPlan, volumeLabel, type EsimFilters, type EsimPlan } from "@/lib/esim-rules";

const base = { id: "p1", name: "Germany 5GB", days: "30", data: "5", countryIso2: "DE", plan_type: "country", price: "4.50", currency: "EUR" };
const all: EsimFilters = { region: "all", volume: "all", days: "all" };
const plans: EsimPlan[] = [
  { id: "eu-u7", region: "eu", days: 7, gb: null, priceCents: 1700 },
  { id: "de-5", region: "de", days: 30, gb: 5, priceCents: 900 },
  { id: "de-1", region: "de", days: 30, gb: 1, priceCents: 300 },
  { id: "de-u7", region: "de", days: 7, gb: null, priceCents: 1600 },
];

describe("eSIM catalogue rules", () => {
  it("reads a provider plan for Germany", () => {
    expect(parseProviderPlan(base)).toEqual({ id: "p1", region: "de", days: 30, gb: 5, costCents: 450 });
  });
  it("offers only Germany and the Europe package", () => {
    expect(parseProviderPlan({ ...base, countryIso2: "AL", name: "Albania 5GB" })).toBeNull();
    expect(parseProviderPlan({ ...base, plan_type: "region", countryIso2: "", name: "Asia 5GB" })).toBeNull();
    expect(parseProviderPlan({ ...base, plan_type: "region", countryIso2: "", name: "Europe 5GB" })?.region).toBe("eu");
  });
  it("skips plans without a usable price, duration or volume", () => {
    expect(parseProviderPlan({ ...base, price: "0" })).toBeNull();
    expect(parseProviderPlan({ ...base, days: "x" })).toBeNull();
    expect(parseProviderPlan({ ...base, data: "" })).toBeNull();
  });
  it("treats a plan as unlimited only when the provider says so", () => {
    expect(parseProviderPlan({ ...base, data: "unlimited" })?.gb).toBeNull();
  });
  it("doubles the purchase cost and rounds up to a whole euro", () => {
    expect(esimSalePriceCents(450)).toBe(900);
    expect(esimSalePriceCents(462)).toBe(1000);
  });
  it("never passes the purchase cost on to visitors", () => {
    expect(toPublicPlan({ id: "p1", region: "de", days: 30, gb: 5, costCents: 450 })).toEqual({ id: "p1", region: "de", days: 30, gb: 5, priceCents: 900 });
  });
  it("filters by the actual volume and duration of an offer", () => {
    expect(filterEsimPlans(plans, { ...all, region: "de", volume: "1", days: "7" })).toEqual([]);
    expect(filterEsimPlans(plans, { ...all, region: "de", days: "30" }).map((plan) => plan.id)).toEqual(["de-1", "de-5"]);
    expect(filterEsimPlans(plans, { ...all, volume: "unlimited" }).map((plan) => plan.id)).toEqual(["de-u7", "eu-u7"]);
  });
  it("labels volumes below one gigabyte in megabytes", () => {
    expect(volumeLabel(0.5)).toBe("500 MB");
    expect(volumeLabel(null)).toBe("Unbegrenzt");
  });
  it("shows the owner's own price instead of the standard price", () => {
    const cost = { id: "p1", region: "de" as const, days: 30, gb: 5, costCents: 450 };
    expect(shopEsimPlan(cost)?.priceCents).toBe(900);
    expect(shopEsimPlan(cost, { hidden: false, priceCents: 1290 })?.priceCents).toBe(1290);
    expect(shopEsimPlan(cost, { hidden: false, priceCents: null })?.priceCents).toBe(900);
  });
  it("leaves a plan the owner hid out of the shop", () => {
    const cost = { id: "p1", region: "de" as const, days: 30, gb: 5, costCents: 450 };
    expect(shopEsimPlan(cost, { hidden: true, priceCents: 1290 })).toBeNull();
  });
});
