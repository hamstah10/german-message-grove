import { describe, expect, it } from "vitest";
import { bookingBelongsToCustomer } from "@/lib/customer-bookings";
import type { OwnCustomer } from "@/lib/esim-account";

const customer: OwnCustomer = { id: "a", name: "Max Muster", email: "max@example.com", note: null, creditCents: 0, installfuxId: null, creditEntries: [], topups: [], topupIncome: [], createdAt: "2026-12-05", hasLink: false, linkCreatedAt: null, esims: [{ id: "sim", iccid: "8997250230001543705", planLabel: null, validUntil: null, note: null, createdAt: "2026-12-05", request: null, requestedAt: null }], numbers: [{ id: "num", phoneNumber: "+44 7700 900123", planLabel: null, validUntil: null, note: null, createdAt: "2026-12-05", request: null, requestedAt: null }], orders: [] };
describe("read-only customer booking association", () => {
  it("matches the customer's recorded ICCID", () => {
    expect(bookingBelongsToCustomer({ buyerEmail: "other@example.com", iccid: "8997250230001543705" }, customer, [customer])).toBe(true);
    expect(bookingBelongsToCustomer({ buyerEmail: "other@example.com", iccid: "8997250230001543706" }, customer, [customer])).toBe(false);
  });
  it("matches equivalent international phone notation", () => {
    expect(bookingBelongsToCustomer({ buyerEmail: "other@example.com", phoneNumber: "00447700900123" }, customer, [customer])).toBe(true);
    expect(bookingBelongsToCustomer({ buyerEmail: "other@example.com", phoneNumber: "+447700900124" }, customer, [customer])).toBe(false);
  });
  it("excludes ambiguous email matches", () => {
    const booking = { buyerEmail: " MAX@EXAMPLE.COM " };
    expect(bookingBelongsToCustomer(booking, customer, [customer])).toBe(true);
    expect(bookingBelongsToCustomer(booking, customer, [customer, { ...customer, id: "b" }])).toBe(false);
  });
  it("matches names only for manual sales and only when unique", () => {
    expect(bookingBelongsToCustomer({ buyerEmail: "Max Muster", manual: true }, customer, [customer])).toBe(true);
    expect(bookingBelongsToCustomer({ buyerEmail: "Max Muster" }, customer, [customer])).toBe(false);
    expect(bookingBelongsToCustomer({ buyerEmail: "Max Muster", manual: true }, customer, [customer, { ...customer, id: "b" }])).toBe(false);
  });
  it("never associates blank buyer identities", () => {
    expect(bookingBelongsToCustomer({ buyerEmail: "" }, { ...customer, email: null }, [customer])).toBe(false);
  });
});