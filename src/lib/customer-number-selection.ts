import type { AdminNumber } from "./admin.server";
import { countryLabel } from "./format";

/** Use the same live status as Meine Nummern; selecting never buys or renews anything. */
export function activeCustomerNumbers(numbers: AdminNumber[]): AdminNumber[] {
  return numbers.filter((number) => number.status === "active");
}

export function customerNumberFields(number: AdminNumber) {
  return {
    phoneNumber: number.phoneNumber,
    planLabel: `${countryLabel(number.countryCode, number.countryName)} · ${number.numberType}`,
    validUntil: /^\d{4}-\d{2}-\d{2}/.exec(number.expiresAt)?.[0] ?? "",
  };
}