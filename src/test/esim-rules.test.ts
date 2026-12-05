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

describe("eSIM booking rules", () => {
  it("never sells example tariffs and needs a payment method", async () => {
    const { esimBookable } = await import("@/lib/esim-rules");
    expect(esimBookable({ demo: true, paymentAvailable: true })).toBe(false);
    expect(esimBookable({ demo: false, paymentAvailable: false })).toBe(false);
    expect(esimBookable({ demo: false, paymentAvailable: true })).toBe(true);
  });

  it("offers only plans priced in euros, measured in GB and with a usable ID", async () => {
    const { parseProviderPlan } = await import("@/lib/esim-rules");
    const plan = { id: "867924fdaf913e7fe11434972587449d", name: "Germany 5GB", days: "30", data: "5", countryIso2: "DE", plan_type: "country", price: "3.65", currency: "EUR", data_unit: "GB" };
    expect(parseProviderPlan(plan)).toMatchObject({ id: plan.id, gb: 5, costCents: 365 });
    expect(parseProviderPlan({ ...plan, currency: "USD" })).toBeNull();
    expect(parseProviderPlan({ ...plan, data_unit: "MB" })).toBeNull();
    expect(parseProviderPlan({ ...plan, id: "a b&token=x" })).toBeNull();
  });

  it("lets the owner start an issue again only for a paid order that is stuck", async () => {
    const { esimRetryAllowed } = await import("@/lib/esim-rules");
    const now = new Date("2026-12-05T10:00:00Z");
    const order = (paymentStatus: string, fulfillmentStatus: string, claimedAt: string | null = null) => ({ paymentStatus, fulfillmentStatus, claimedAt });
    expect(esimRetryAllowed(order("paid", "needs_review"), now)).toBe(true);
    expect(esimRetryAllowed(order("pending", "needs_review"), now)).toBe(false);
    expect(esimRetryAllowed(order("paid", "ready"), now)).toBe(false);
    expect(esimRetryAllowed(order("paid", "provisioning", "2026-12-05T09:59:00Z"), now)).toBe(false);
    expect(esimRetryAllowed(order("paid", "provisioning", "2026-12-05T09:57:00Z"), now)).toBe(true);
  });

  it("counts an answer as an issued eSIM only when it carries an ICCID", async () => {
    const { issuedIccid } = await import("@/lib/esim-rules");
    expect(issuedIccid({ iccid: "8948650000034848920" })).toBe("8948650000034848920");
    expect(issuedIccid(["eSIMs out of stock"])).toBeNull();
    expect(issuedIccid({ status: "success" })).toBeNull();
  });

  it("releases the eSIM on the private link only after payment and issue", async () => {
    const { resolveEsimLinkState } = await import("@/lib/esim-rules");
    const base = { paymentStatus: "paid", fulfillmentStatus: "ready", revoked: false, iccid: "8948650000034848920" };
    expect(resolveEsimLinkState(base)).toBe("ready");
    expect(resolveEsimLinkState({ ...base, revoked: true })).toBe("revoked");
    expect(resolveEsimLinkState({ ...base, paymentStatus: "pending" })).toBe("awaiting_payment");
    expect(resolveEsimLinkState({ ...base, paymentStatus: "expired" })).toBe("payment_failed");
    expect(resolveEsimLinkState({ ...base, fulfillmentStatus: "needs_review" })).toBe("needs_review");
    expect(resolveEsimLinkState({ ...base, iccid: null })).toBe("provisioning");
  });
});
