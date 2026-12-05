import { countryLabel } from "@/lib/format";

export interface YesimPlan {
  id: string;
  days: number;
  gb: number | null;
  url: string;
}

export interface YesimCountry {
  code: string;
  name: string;
  url: string;
  plans: YesimPlan[];
}

export interface YesimFilters {
  search: string;
  country: string;
  volume: string;
  days: string;
}

export function yesimCountryName(country: YesimCountry): string {
  if (country.code === "nn" || country.code === "an" || country.code === "eu") return country.name;
  return countryLabel(country.code, country.name);
}

function normalize(value: string): string {
  return value.toLocaleLowerCase("de").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function filterYesimPlans(countries: YesimCountry[], filters: YesimFilters) {
  const search = normalize(filters.search);
  return countries
    .filter((country) => filters.country === "all" || country.code === filters.country)
    .filter((country) => normalize(`${yesimCountryName(country)} ${country.name} ${country.code}`).includes(search))
    .flatMap((country) => country.plans
      .filter((plan) => filters.volume === "all" || (filters.volume === "unlimited" ? plan.gb === null : plan.gb === Number(filters.volume)))
      .filter((plan) => filters.days === "all" || plan.days === Number(filters.days))
      .map((plan) => ({ country, plan })))
    .sort((a, b) => yesimCountryName(a.country).localeCompare(yesimCountryName(b.country), "de")
      || a.plan.days - b.plan.days || (a.plan.gb ?? Infinity) - (b.plan.gb ?? Infinity));
}