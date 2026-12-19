// Shared types and rules for selling proxies in the shop. The supplier is never named on public pages.
import { z } from "zod";

export const PROXY_TYPE_NAMES: Record<string, string> = {
  ipv4: "Datacenter IPv4",
  isp: "Static ISP",
  mobile: "Mobil 4G/5G",
  ipv6: "IPv6",
  resident: "Residential",
};

/** One plan as a visitor sees it: sale price only. */
export interface ProxyOffer {
  productId: number;
  type: string;
  typeName: string;
  countryCode: string | null;
  carrier: string | null;
  periodDays: number | null;
  trafficGb: number | null;
  /** Sale price per IP, or for the whole package when `perIp` is false. */
  priceCents: number;
  perIp: boolean;
  minQuantity: number;
  maxQuantity: number;
}

export const PROXY_MAX_QUANTITY = 100;

export function proxyOfferLabel(
  offer: Pick<ProxyOffer, "typeName" | "countryCode" | "periodDays" | "trafficGb">,
  countryName: string | null,
): string {
  return [
    offer.typeName,
    countryName ?? (offer.countryCode ? offer.countryCode.toUpperCase() : "Weltweit"),
    offer.trafficGb ? `${offer.trafficGb} GB` : null,
    offer.periodDays ? `${offer.periodDays} Tage` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function proxyTotalCents(
  offer: Pick<ProxyOffer, "priceCents" | "perIp">,
  quantity: number,
): number {
  return offer.perIp ? offer.priceCents * quantity : offer.priceCents;
}

export const proxyCheckoutSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(PROXY_MAX_QUANTITY),
  email: z.string().trim().toLowerCase().email().max(255),
  // No payment without accepted terms.
  acceptedRules: z.literal(true),
});

export type ProxyLinkState =
  | "not_found"
  | "revoked"
  | "awaiting_payment"
  | "payment_failed"
  | "provisioning"
  | "needs_review"
  | "ready";

export interface PrivateProxy {
  host: string;
  httpPort: number | null;
  socksPort: number | null;
  login: string | null;
  password: string | null;
}

export interface PrivateProxyView {
  state: ProxyLinkState;
  label: string | null;
  quantity: number | null;
  /** Live from the supplier when ready; never stored. */
  supplierStatus: "processing" | "active" | "expired" | "refunded" | "failed" | null;
  expiresAt: string | null;
  proxies: PrivateProxy[];
}

export function resolveProxyLinkState(order: {
  paymentStatus: string;
  fulfillmentStatus: string;
  revoked: boolean;
}): ProxyLinkState {
  if (order.revoked) return "revoked";
  if (order.paymentStatus === "failed" || order.paymentStatus === "expired")
    return "payment_failed";
  if (order.paymentStatus !== "paid") return "awaiting_payment";
  if (order.fulfillmentStatus === "ready") return "ready";
  if (order.fulfillmentStatus === "needs_review") return "needs_review";
  return "provisioning";
}

export interface AdminProxySale {
  id: string;
  createdAt: string;
  buyerEmail: string;
  label: string;
  quantity: number;
  priceCents: number;
  paymentStatus: string;
  fulfillmentStatus: string;
  errorMessage: string | null;
  supplierOrderId: number | null;
}
