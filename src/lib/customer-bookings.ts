import type { OwnCustomer } from "@/lib/esim-account";

type BookingIdentity = { buyerEmail: string; iccid?: string | null; phoneNumber?: string | null; manual?: boolean };
const normalize = (value: string | null | undefined) => value?.trim().toLocaleLowerCase("de-DE") ?? "";
const phone = (value: string) => value.replace(/[^\d]/g, "").replace(/^00/, "");

/** Read-only matches, not a durable reassignment of any sale. Ambiguous buyer identities are excluded. */
export function bookingBelongsToCustomer(booking: BookingIdentity, customer: OwnCustomer, customers: OwnCustomer[]): boolean {
  if (booking.iccid && customer.esims.some((sim) => sim.iccid === booking.iccid)) return true;
  if (booking.phoneNumber && customer.numbers.some((number) => phone(number.phoneNumber) === phone(booking.phoneNumber ?? ""))) return true;
  const buyer = normalize(booking.buyerEmail);
  if (!buyer) return false;
  if (normalize(customer.email) === buyer && customers.filter((item) => normalize(item.email) === buyer).length === 1) return true;
  return booking.manual === true && normalize(customer.name) === buyer && customers.filter((item) => normalize(item.name) === buyer).length === 1;
}