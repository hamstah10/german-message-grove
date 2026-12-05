import { describe, expect, it } from "vitest";
import { activeCustomerNumbers, customerNumberFields } from "@/lib/customer-number-selection";
import type { AdminNumber } from "@/lib/admin.server";

const number: AdminNumber = { id: 12, phoneNumber: "+447700900123", countryCode: "GB", countryName: "United Kingdom", numberType: "Non-VoIP", status: "active", purchasedAt: "2026-12-05T08:00:00Z", expiresAt: "2027-01-05T08:00:00Z", orderId: null, buyerEmail: null };

describe("existing customer number selection", () => {
  it("offers active numbers from Meine Nummern, not cancelled or expired ones", () => {
    expect(activeCustomerNumbers([number, { ...number, id: 13, status: "expired" }, { ...number, id: 14, status: "cancelled" }]).map((item) => item.id)).toEqual([12]);
    expect(activeCustomerNumbers([])).toEqual([]);
  });
  it("copies the selected number, type and expiry into the customer entry", () => {
    expect(customerNumberFields(number)).toEqual({ phoneNumber: "+447700900123", planLabel: "Vereinigtes Königreich · Non-VoIP", validUntil: "2027-01-05" });
  });
});