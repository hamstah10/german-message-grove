import { describe, expect, it } from "vitest";

import {
  checkCancelWindow,
  INBOX_POLL_MS,
  isPlausibleUsdRate,
  isCheckoutPaid,
  mailNameProblem,
  mayAutoProvision,
  nextPollDelayMs,
  offerMargin,
  parseExternalLink,
  parsePriceToCents,
  paymentMethodAllowed,
  rampexPaymentMatches,
  resolveLinkState,
  usdToEur,
} from "@/lib/sms-rules";

const bought = new Date("2026-12-02T10:00:00Z");
const minutesLater = (minutes: number) => new Date(bought.getTime() + minutes * 60_000);

describe("cancel with refund", () => {
  it("is refused in the first 15 minutes and says how long to wait", () => {
    const result = checkCancelWindow({
      purchasedAt: bought,
      now: minutesLater(10),
      status: "active",
      smsCount: 0,
    });
    expect(result).toEqual({ allowed: false, reason: "too_early", secondsUntilOpen: 300 });
  });

  it("is allowed between 15 and 120 minutes after purchase", () => {
    for (const minutes of [15, 60, 120]) {
      expect(
        checkCancelWindow({
          purchasedAt: bought,
          now: minutesLater(minutes),
          status: "active",
          smsCount: 0,
        }),
      ).toEqual({ allowed: true });
    }
  });

  it("is refused after 120 minutes", () => {
    expect(
      checkCancelWindow({
        purchasedAt: bought,
        now: minutesLater(121),
        status: "active",
        smsCount: 0,
      }),
    ).toEqual({ allowed: false, reason: "too_late" });
  });

  it("is refused once an SMS arrived or the number is no longer active", () => {
    expect(
      checkCancelWindow({
        purchasedAt: bought,
        now: minutesLater(30),
        status: "active",
        smsCount: 1,
      }),
    ).toEqual({ allowed: false, reason: "has_sms" });
    expect(
      checkCancelWindow({
        purchasedAt: bought,
        now: minutesLater(30),
        status: "expired",
        smsCount: 0,
      }),
    ).toEqual({ allowed: false, reason: "not_active" });
  });
});

describe("buying a number after payment", () => {
  it("counts a checkout as paid only when the money is confirmed", () => {
    expect(isCheckoutPaid("paid")).toBe(true);
    expect(isCheckoutPaid("no_payment_required")).toBe(true);
    expect(isCheckoutPaid("unpaid")).toBe(false);
    expect(isCheckoutPaid(undefined)).toBe(false);
  });

  it("never buys a real number automatically for a test payment", () => {
    expect(mayAutoProvision("sandbox")).toBe(false);
    expect(mayAutoProvision("live")).toBe(true);
  });
});

describe("sell price entered by the owner", () => {
  it("reads German and English decimals as cents", () => {
    expect(parsePriceToCents("6,90")).toBe(690);
    expect(parsePriceToCents("4.99 €")).toBe(499);
    expect(parsePriceToCents("5")).toBe(500);
  });

  it("rejects prices below 0,50 € and anything that is not a price", () => {
    expect(parsePriceToCents("0,49")).toBeNull();
    expect(parsePriceToCents("abc")).toBeNull();
    expect(parsePriceToCents("-3")).toBeNull();
    expect(parsePriceToCents("4,999")).toBeNull();
  });
});

describe("inbox refresh pace", () => {
  it("never checks faster than the normal pace", () => {
    expect(nextPollDelayMs()).toBe(INBOX_POLL_MS);
    expect(nextPollDelayMs(2)).toBe(INBOX_POLL_MS);
  });

  it("waits at least as long as the provider asks", () => {
    expect(nextPollDelayMs(45)).toBe(45_000);
  });
});

describe("private link", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const ready = {
    payment_status: "paid",
    fulfillment_status: "ready",
    access_revoked_at: null,
    number_expires_at: "2026-12-03T12:00:00Z",
  };

  it("shows the number only for a paid, provisioned, unexpired order", () => {
    expect(resolveLinkState(ready, now)).toBe("ready");
    expect(resolveLinkState({ ...ready, payment_status: "pending" }, now)).toBe("awaiting_payment");
    expect(resolveLinkState({ ...ready, fulfillment_status: "none" }, now)).toBe("provisioning");
    expect(resolveLinkState({ ...ready, fulfillment_status: "needs_review" }, now)).toBe(
      "needs_review",
    );
  });

  it("ends with the number", () => {
    expect(resolveLinkState({ ...ready, number_expires_at: "2026-12-02T11:59:00Z" }, now)).toBe(
      "expired",
    );
  });

  it("stays closed once revoked, whatever the order state", () => {
    expect(resolveLinkState({ ...ready, access_revoked_at: "2026-12-02T11:00:00Z" }, now)).toBe(
      "revoked",
    );
  });
});

describe("suggestSalePriceCents", () => {
  it("adds the surcharge and rounds up to the next whole euro", async () => {
    const { suggestSalePriceCents } = await import("@/lib/sms-rules");
    expect(suggestSalePriceCents(1.99, 100)).toBe(400);
    expect(suggestSalePriceCents(4.99, 100)).toBe(1000);
    expect(suggestSalePriceCents(4.99, 50)).toBe(800);
    expect(suggestSalePriceCents(99.99, 100)).toBe(20000);
  });

  it("rounds up even without a surcharge and keeps whole amounts", async () => {
    const { suggestSalePriceCents } = await import("@/lib/sms-rules");
    expect(suggestSalePriceCents(4.99, 0)).toBe(500);
    expect(suggestSalePriceCents(5, 0)).toBe(500);
  });
});

describe("extractCode", () => {
  it("finds the verification code in an SMS", async () => {
    const { extractCode } = await import("@/lib/sms-rules");
    expect(extractCode("SIGNAL-Code: 263061. Gib diesen Code nicht weiter.")).toBe("263061");
    expect(extractCode("Dein WhatsApp Code: 898-419")).toBe("898419");
    expect(extractCode("Willkommen bei uns!")).toBeNull();
  });
});

describe("private mailbox name", () => {
  it("accepts 3 to 64 letters, digits, dots, hyphens and underscores", () => {
    expect(mailNameProblem("abc")).toBeNull();
    expect(mailNameProblem("alex.smith_42-x")).toBeNull();
    expect(mailNameProblem("a".repeat(64))).toBeNull();
  });

  it("refuses names that are too short, too long or use other characters", () => {
    expect(mailNameProblem("ab")).toMatch(/zu kurz/);
    expect(mailNameProblem("a".repeat(65))).toMatch(/zu lang/);
    expect(mailNameProblem("alex smith")).toMatch(/Erlaubt/);
    expect(mailNameProblem("alex@privnum.com")).toMatch(/Erlaubt/);
  });
});

describe("offer margin", () => {
  it("is the sale price minus the purchase cost, as a share of the sale price", () => {
    expect(offerMargin(4.99, 1000)).toEqual({ marginCents: 501, percent: 50 });
    expect(offerMargin(2.5, 1000)).toEqual({ marginCents: 750, percent: 75 });
  });

  it("is negative when the offer sells below cost", () => {
    expect(offerMargin(12, 1000)).toEqual({ marginCents: -200, percent: -20 });
  });
});

describe("Payment methods", () => {
  it("starts no card checkout while card payments are switched off", () => {
    expect(paymentMethodAllowed("card", { card: false, rampex: true })).toBe(false);
    expect(paymentMethodAllowed("rampex", { card: false, rampex: true })).toBe(true);
  });

  it("allows each method only when it is on", () => {
    expect(paymentMethodAllowed("card", { card: true, rampex: false })).toBe(true);
    expect(paymentMethodAllowed("rampex", { card: true, rampex: false })).toBe(false);
  });
});

describe("Rampex payment", () => {
  const order = { priceCents: 1000, currency: "eur" };

  it("counts when completed for the order's price and currency", () => {
    expect(rampexPaymentMatches({ status: "completed", amount: 10, currency: "EUR" }, order)).toBe(
      true,
    );
    expect(
      rampexPaymentMatches({ status: "completed", amount: "10.00", currency: "EUR" }, order),
    ).toBe(true);
  });

  it("does not count while open, for another amount or another currency", () => {
    expect(rampexPaymentMatches({ status: "active", amount: 10, currency: "EUR" }, order)).toBe(
      false,
    );
    expect(rampexPaymentMatches({ status: "completed", amount: 9, currency: "EUR" }, order)).toBe(
      false,
    );
    expect(rampexPaymentMatches({ status: "completed", amount: 10, currency: "USD" }, order)).toBe(
      false,
    );
  });
});

describe("menu link address", () => {
  it("accepts a full https address", () => {
    expect(parseExternalLink("  https://temp-number.com/app/verify ")).toEqual({
      ok: true,
      url: "https://temp-number.com/app/verify",
    });
  });

  it("refuses anything that is not https or carries sign-in data", () => {
    expect(parseExternalLink("").ok).toBe(false);
    expect(parseExternalLink("temp-number.com/verify").ok).toBe(false);
    expect(parseExternalLink("http://temp-number.com/verify").ok).toBe(false);
    expect(parseExternalLink("javascript:alert(1)").ok).toBe(false);
    expect(parseExternalLink("https://user:pass@temp-number.com/").ok).toBe(false);
  });
});

describe("dollar amounts in euros", () => {
  it("converts at the given rate and rounds to cents", () => {
    expect(usdToEur(7.01, 0.92362)).toBe(6.47);
    expect(usdToEur(4.99, 1)).toBe(4.99);
  });

  it("only trusts a rate in a believable range", () => {
    expect(isPlausibleUsdRate(0.92362)).toBe(true);
    expect(isPlausibleUsdRate(0)).toBe(false);
    expect(isPlausibleUsdRate(92)).toBe(false);
    expect(isPlausibleUsdRate(Number.NaN)).toBe(false);
  });

  it("margin uses the euro cost", () => {
    expect(offerMargin(usdToEur(4.99, 0.9), 1000)).toEqual({ marginCents: 551, percent: 55 });
  });
});

describe("deleting an order", () => {
  it("is refused while its number is being bought", async () => {
    const { checkOrderDelete } = await import("@/lib/sms-rules");
    expect(checkOrderDelete({ paymentStatus: "paid", fulfillmentStatus: "provisioning", hasNumber: false }).allowed).toBe(false);
  });
  it("is allowed otherwise and says what is lost", async () => {
    const { checkOrderDelete } = await import("@/lib/sms-rules");
    const withNumber = checkOrderDelete({ paymentStatus: "paid", fulfillmentStatus: "ready", hasNumber: true });
    expect(withNumber).toMatchObject({ allowed: true, warning: expect.stringContaining("private Link") });
    const open = checkOrderDelete({ paymentStatus: "pending", fulfillmentStatus: "none", hasNumber: false });
    expect(open).toMatchObject({ allowed: true, warning: expect.stringContaining("Zahlung ist noch offen") });
    expect(checkOrderDelete({ paymentStatus: "expired", fulfillmentStatus: "none", hasNumber: false }).allowed).toBe(true);
  });
});
