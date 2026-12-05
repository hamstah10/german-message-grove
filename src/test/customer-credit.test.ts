import { describe, expect, it } from "vitest";
import { canAddTopup, creditAfterDeduction, customerCreditSchema, MAX_OPEN_TOPUPS, parseCustomerCredit, parsePaysafeCode, parseTopupAmount, bookTopupSchema, topupIncomeTotals, topupRedemptionState } from "@/lib/customer-credit";

describe("manually recorded customer credit in EUR", () => {
  it("stores the entered euros exactly in cents", () => {
    expect(parseCustomerCredit("25")).toBe(2500);
    expect(parseCustomerCredit("12,34 €")).toBe(1234);
    expect(parseCustomerCredit("0,01")).toBe(1);
  });
  it("allows resetting credit to zero, but never a negative balance", () => {
    expect(parseCustomerCredit("0")).toBe(0);
    expect(parseCustomerCredit("-1")).toBeNull();
    const customerId = "3f0c2a1e-5b7d-4c8e-9a10-1b2c3d4e5f60";
    expect(customerCreditSchema.safeParse({ customerId, creditCents: 0 }).success).toBe(true);
    expect(customerCreditSchema.safeParse({ customerId, creditCents: -1 }).success).toBe(false);
  });
  it("rejects invalid, fractional-cent or overflowing entries", () => {
    for (const value of ["", "abc", "1,234", "1e3", "21474836,48"]) expect(parseCustomerCredit(value)).toBeNull();
    expect(parseCustomerCredit("21474836,47")).toBe(2147483647);
  });
});
describe("deducting credit when a wish is done", () => {
  it("shows what is left after the deduction", () => {
    expect(creditAfterDeduction(2500, 1000)).toBe(1500);
    expect(creditAfterDeduction(2500, 2500)).toBe(0);
    expect(creditAfterDeduction(2500, 0)).toBe(2500);
  });
  it("never lets the credit go below zero", () => {
    expect(creditAfterDeduction(2500, 2501)).toBeNull();
    expect(creditAfterDeduction(0, 1)).toBeNull();
    expect(creditAfterDeduction(2500, -1)).toBeNull();
  });
});

describe("top-up by paysafe code", () => {
  it("accepts a 16-digit code, with or without spaces or dashes", () => {
    expect(parsePaysafeCode("1234 5678 9012 3456")).toBe("1234567890123456");
    expect(parsePaysafeCode("1234-5678-9012-3456")).toBe("1234567890123456");
  });
  it("refuses anything that is not 16 digits", () => {
    expect(parsePaysafeCode("123456789012345")).toBeNull();
    expect(parsePaysafeCode("12345678901234567")).toBeNull();
    expect(parsePaysafeCode("1234 5678 9012 345a")).toBeNull();
  });
  it("takes a stated value between 1 and 1.000 euros", () => {
    expect(parseTopupAmount("25")).toBe(2500);
    expect(parseTopupAmount("0,50")).toBeNull();
    expect(parseTopupAmount("1000,01")).toBeNull();
  });
  it("stops a customer from handing in more codes than the owner can check", () => {
    expect(canAddTopup(MAX_OPEN_TOPUPS - 1)).toBe(true);
    expect(canAddTopup(MAX_OPEN_TOPUPS)).toBe(false);
  });
});

describe("top-ups booked as income", () => {
  it("does not treat a booked code as redeemed", () => {
    expect(topupRedemptionState({ code: "1234567890123456", redeemedAt: null })).toBe("pending");
  });
  it("requires explicit redemption confirmation, not a missing code", () => {
    expect(topupRedemptionState({ code: null, redeemedAt: "2026-12-05T10:36:00Z" })).toBe("redeemed");
    expect(topupRedemptionState({ code: null, redeemedAt: null })).toBe("unknown");
  });
  const id = "3f2b1c9e-8a47-4d1e-9b6a-5c2d7e8f9a01";
  it("books only an amount between 1 and 1.000 euros", () => {
    expect(bookTopupSchema.safeParse({ id, amountCents: 2500 }).success).toBe(true);
    expect(bookTopupSchema.safeParse({ id, amountCents: 0 }).success).toBe(false);
    expect(bookTopupSchema.safeParse({ id, amountCents: 100_001 }).success).toBe(false);
  });
  it("sums what was really taken in, in total and for the running month", () => {
    const now = new Date(2026, 11, 5, 10);
    const entries = [
      { amountCents: 2500, bookedAt: new Date(2026, 11, 1, 0, 0).toISOString() },
      { amountCents: 1000, bookedAt: new Date(2026, 11, 4, 18).toISOString() },
      { amountCents: 5000, bookedAt: new Date(2026, 10, 30, 23, 59).toISOString() },
    ];
    expect(topupIncomeTotals(entries, now)).toEqual({ totalCents: 8500, monthCents: 3500, monthCount: 2 });
    expect(topupIncomeTotals([], now)).toEqual({ totalCents: 0, monthCents: 0, monthCount: 0 });
  });
});
