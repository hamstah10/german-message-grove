import { describe, expect, it } from "vitest";
import { adviseEsim, adviseSms } from "@/lib/advisor-rules";
import type { EsimPlan } from "@/lib/esim-rules";
import type { PublicOffer } from "@/lib/shop.server";

describe("catalogue advisor", () => {
  const plans: EsimPlan[] = [
    { id: "short", region: "de", days: 3, gb: 3, priceCents: 400 },
    { id: "match", region: "de", days: 30, gb: 3, priceCents: 900 },
    { id: "other-region", region: "eu", days: 30, gb: 3, priceCents: 500 },
    { id: "flat", region: "de", days: 7, gb: null, priceCents: 1000 },
  ];
  it("covers the chosen trip length, region and exact volume", () => {
    expect(adviseEsim(plans, "de", 7, 3)?.id).toBe("match");
  });
  it("does not substitute limited data for unlimited", () => {
    expect(adviseEsim(plans, "de", 7, null)?.id).toBe("flat");
  });
  it("does not invent a missing package", () => {
    expect(adviseEsim(plans, "de", 31, 3)).toBeUndefined();
  });
  it("matches all SMS answers without substituting a number type", () => {
    const offers: PublicOffer[] = [
      { id: "voip", countryCode: "DE", countryName: "Germany", numberType: "voip", duration: "oneMonth", priceCents: 1000, currency: "eur" },
      { id: "mobile", countryCode: "DE", countryName: "Germany", numberType: "non_voip", duration: "oneMonth", priceCents: 2000, currency: "eur" },
    ];
    expect(adviseSms(offers, "DE", "non_voip", "oneMonth")?.id).toBe("mobile");
    expect(adviseSms(offers, "DE", "non_voip", "oneDay")).toBeUndefined();
  });
});