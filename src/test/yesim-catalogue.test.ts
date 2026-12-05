import { describe, expect, it } from "vitest";
import { filterYesimPlans, type YesimCountry, type YesimFilters } from "@/lib/yesim-catalogue";
import regionalCatalogue from "@/data/yesim-regional-catalogue.json";

const countries: YesimCountry[] = [
  { code: "us", name: "USA", url: "https://yesim.app/country/united-states/", plans: [
    { id: "us-1", gb: 1, days: 30, url: "https://yesim.app/" },
    { id: "us-unlimited", gb: null, days: 7, url: "https://yesim.app/" },
  ] },
  { code: "tr", name: "Türkei", url: "https://yesim.app/country/turkey/", plans: [
    { id: "tr-3", gb: 3, days: 7, url: "https://yesim.app/" },
  ] },
];
const all: YesimFilters = { search: "", country: "all", volume: "all", days: "all" };

describe("Yesim offer comparison", () => {
  it("currently publishes only Germany and the Europe regional package", () => {
    expect(regionalCatalogue.countries.map((country) => country.code).sort()).toEqual(["de", "eu"]);
    expect(regionalCatalogue.countries.every((country) => country.plans.length > 0)).toBe(true);
    expect(filterYesimPlans(regionalCatalogue.countries, all).every(({ country }) => ["de", "eu"].includes(country.code))).toBe(true);
  });
  it("filters country without including offers from another country", () => {
    expect(filterYesimPlans(countries, { ...all, country: "us" }).map(({ plan }) => plan.id)).toEqual(["us-unlimited", "us-1"]);
  });
  it("matches German country names without accents", () => {
    expect(filterYesimPlans(countries, { ...all, search: "turkei" }).map(({ plan }) => plan.id)).toEqual(["tr-3"]);
  });
  it("compares the actual volume and duration of the same offer, not invented combinations", () => {
    expect(filterYesimPlans(countries, { ...all, country: "us", volume: "1", days: "7" })).toEqual([]);
    expect(filterYesimPlans(countries, { ...all, country: "us", volume: "1", days: "30" }).map(({ plan }) => plan.id)).toEqual(["us-1"]);
  });
  it("unlimited is separate from fixed data packages", () => {
    expect(filterYesimPlans(countries, { ...all, volume: "unlimited" }).map(({ plan }) => plan.id)).toEqual(["us-unlimited"]);
  });
});