import { describe, expect, it } from "vitest";
import { creditAfterDeduction, customerCreditSchema, parseCustomerCredit } from "@/lib/customer-credit";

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
