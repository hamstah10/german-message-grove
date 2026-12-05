import { describe, expect, it } from "vitest";

import { customerMatches, customersResponseSchema, installfuxTopupSchema, topupBody, topupOutcomeUnknown } from "@/lib/installfux";

const base = { simId: "s1796464340818", amountCents: 1500, paid: true };

describe("booking a top-up in installFUX", () => {
  it("sends the amount in euros with months from the current expiry", () => {
    const input = installfuxTopupSchema.parse({ ...base, months: 1 });
    expect(topupBody(input)).toEqual({ amount: 15, months: 1, paid: true });
  });
  it("sends a fixed day instead of months", () => {
    const input = installfuxTopupSchema.parse({ ...base, validUntil: "2027-01-31", paid: false });
    expect(topupBody(input)).toEqual({ amount: 15, validUntil: "2027-01-31T12:00:00Z", paid: false });
  });
  it("needs exactly one of months or day, and a real SIM id", () => {
    expect(installfuxTopupSchema.safeParse(base).success).toBe(false);
    expect(installfuxTopupSchema.safeParse({ ...base, months: 1, validUntil: "2027-01-31" }).success).toBe(false);
    expect(installfuxTopupSchema.safeParse({ ...base, months: 0 }).success).toBe(false);
    expect(installfuxTopupSchema.safeParse({ ...base, months: 1, amountCents: -1 }).success).toBe(false);
    expect(installfuxTopupSchema.safeParse({ ...base, months: 1, simId: "c1796464340814" }).success).toBe(false);
    expect(installfuxTopupSchema.safeParse({ ...base, months: 1, simId: "s1/../x" }).success).toBe(false);
  });
  it("treats no answer and server errors as unknown, refusals as definite", () => {
    expect(topupOutcomeUnknown(null)).toBe(true);
    expect(topupOutcomeUnknown(502)).toBe(true);
    expect(topupOutcomeUnknown(422)).toBe(false);
    expect(topupOutcomeUnknown(403)).toBe(false);
  });
});

describe("reading installFUX customers", () => {
  const { customers } = customersResponseSchema.parse({
    customers: [{ id: "c1", name: "Erika Muster", notes: "geheim", phone: "+491601234567", devices: [{ id: "d1", name: "Handy 1", sims: [{ id: "s1", validUntil: null }], messengers: [{ service: "Signal", number: "+447000000001" }] }] }],
  });
  const customer = customers[0]!;
  it("fills missing fields and drops internal notes", () => {
    expect(customer.devices[0]?.sims[0]?.carrier).toBe("");
    expect("notes" in customer).toBe(false);
  });
  it("finds a customer by name or any number", () => {
    expect(customerMatches(customer, "muster")).toBe(true);
    expect(customerMatches(customer, "+44 7000")).toBe(true);
    expect(customerMatches(customer, "")).toBe(true);
    expect(customerMatches(customer, "nobody")).toBe(false);
  });
});
