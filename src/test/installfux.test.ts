import { describe, expect, it } from "vitest";

import { customerMatches, customersResponseSchema, installfuxLinkSchema, installfuxTopupSchema, planInstallfuxSync, topupBody, topupOutcomeUnknown } from "@/lib/installfux";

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

describe("linking installFUX customers to shop customers", () => {
  const remote = (id: string, name: string, email = "") => customersResponseSchema.parse({ customers: [{ id, name, email }] }).customers[0]!;
  const shop = (id: string, name: string, installfuxId: string | null = null, email: string | null = null) => ({ id, name, email, installfuxId });
  it("links the one shop customer with the same name and creates the missing one", () => {
    const plan = planInstallfuxSync([shop("a", " mr.delivery ")], [remote("c1000001", "Mr.Delivery"), remote("c1000002", "Erika", "erika@example.com")]);
    expect(plan.link).toEqual([{ shopId: "a", installfuxId: "c1000001" }]);
    expect(plan.create).toEqual([{ installfuxId: "c1000002", name: "Erika", email: "erika@example.com" }]);
  });
  it("keeps existing links and never links one shop customer twice", () => {
    expect(planInstallfuxSync([shop("a", "Erika", "c1000001")], [remote("c1000001", "Other")])).toEqual({ link: [], create: [], unclear: [] });
    const plan = planInstallfuxSync([shop("a", "Erika")], [remote("c1000001", "Erika"), remote("c1000002", "Erika")]);
    expect(plan.link).toEqual([{ shopId: "a", installfuxId: "c1000001" }]);
    expect(plan.create.map((entry) => entry.installfuxId)).toEqual(["c1000002"]);
  });
  it("leaves a name that fits several shop customers to the owner", () => {
    const plan = planInstallfuxSync([shop("a", "Erika"), shop("b", "erika")], [remote("c1000001", "Erika")]);
    expect(plan).toEqual({ link: [], create: [], unclear: ["Erika"] });
  });
  it("accepts only installFUX customer ids for a link", () => {
    const customerId = "3f0c2a1e-5b7d-4c8e-9a10-1b2c3d4e5f60";
    expect(installfuxLinkSchema.safeParse({ customerId, installfuxId: "c1796338604515" }).success).toBe(true);
    expect(installfuxLinkSchema.safeParse({ customerId, installfuxId: null }).success).toBe(true);
    expect(installfuxLinkSchema.safeParse({ customerId, installfuxId: "s1796338604515" }).success).toBe(false);
  });
});
