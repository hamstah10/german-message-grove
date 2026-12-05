import type { EsimPlan, EsimRegion } from "./esim-rules";
import type { PublicOffer } from "./shop.server";

/** Only recommend a visible catalogue entry that matches every answer. */
export function adviseEsim(plans: EsimPlan[], region: EsimRegion, days: number, volume: number | null): EsimPlan | undefined {
  return plans.filter((plan) => plan.region === region && plan.days >= days && plan.gb === volume)
    .sort((a, b) => a.priceCents - b.priceCents || a.days - b.days)[0];
}

export function adviseSms(offers: PublicOffer[], country: string, type: string, duration: string): PublicOffer | undefined {
  return offers.filter((offer) => offer.countryCode === country && offer.numberType === type && offer.duration === duration)
    .sort((a, b) => a.priceCents - b.priceCents)[0];
}