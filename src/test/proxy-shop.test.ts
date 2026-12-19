import { describe, expect, it } from "vitest";

import { proxyCheckoutSchema, proxyTotalCents, resolveProxyLinkState } from "@/lib/proxy-shop";

describe("proxy shop rules", () => {
  it("prices per IP or per package", () => {
    expect(proxyTotalCents({ priceCents: 250, perIp: true }, 5)).toBe(1250);
    expect(proxyTotalCents({ priceCents: 900, perIp: false }, 5)).toBe(900);
  });

  it("derives the buyer link state", () => {
    const base = { paymentStatus: "paid", fulfillmentStatus: "ready", revoked: false };
    expect(resolveProxyLinkState(base)).toBe("ready");
    expect(resolveProxyLinkState({ ...base, revoked: true })).toBe("revoked");
    expect(resolveProxyLinkState({ ...base, paymentStatus: "pending" })).toBe("awaiting_payment");
    expect(resolveProxyLinkState({ ...base, paymentStatus: "expired" })).toBe("payment_failed");
    expect(resolveProxyLinkState({ ...base, fulfillmentStatus: "needs_review" })).toBe("needs_review");
    expect(resolveProxyLinkState({ ...base, fulfillmentStatus: "provisioning" })).toBe("provisioning");
  });

  it("needs accepted rules and a sane quantity", () => {
    const ok = { productId: 1042, quantity: 5, email: "A@B.de", acceptedRules: true };
    expect(proxyCheckoutSchema.parse(ok).email).toBe("a@b.de");
    expect(proxyCheckoutSchema.safeParse({ ...ok, acceptedRules: false }).success).toBe(false);
    expect(proxyCheckoutSchema.safeParse({ ...ok, quantity: 0 }).success).toBe(false);
    expect(proxyCheckoutSchema.safeParse({ ...ok, quantity: 101 }).success).toBe(false);
  });
});
