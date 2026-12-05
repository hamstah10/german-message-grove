import { z } from "zod";

/** Customer credit is a manually set EUR balance, not a payment or provider balance. */
export function parseCustomerCredit(value: string): number | null {
  const text = value.trim().replace(/\s|€/g, "").replace(",", ".");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents <= 2_147_483_647 ? cents : null;
}

export const customerCreditSchema = z.object({
  customerId: z.string().uuid(),
  creditCents: z.number().int().min(0).max(2_147_483_647),
});
export type CustomerCreditInput = z.infer<typeof customerCreditSchema>;

/** What is left after a deduction, or null when the credit does not cover it. Credit never goes below zero. */
export function creditAfterDeduction(creditCents: number, amountCents: number): number | null {
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents > creditCents) return null;
  return creditCents - amountCents;
}

/** The owner closes a customer's extend or cancel wish and names the amount taken from the credit. */
export const settleWishSchema = z.object({
  id: z.string().uuid(),
  target: z.enum(["esim", "number"]),
  amountCents: z.number().int().min(0).max(2_147_483_647),
});
export type SettleWishInput = z.infer<typeof settleWishSchema>;

// ---- Top-up by paysafe code: the customer hands the code in through the profile link; it is only stored for the owner. ----

export const MAX_OPEN_TOPUPS = 5;
export const canAddTopup = (open: number): boolean => open < MAX_OPEN_TOPUPS;
export const TOPUP_MIN_CENTS = 100;
export const TOPUP_MAX_CENTS = 100_000;

/** A paysafe code is 16 digits; spaces and dashes typed between the groups are ignored. */
export function parsePaysafeCode(value: string): string | null {
  const digits = value.replace(/[\s-]/g, "");
  return /^\d{16}$/.test(digits) ? digits : null;
}

/** The stated value of the code in cents, or null when it is outside what a top-up may be. */
export function parseTopupAmount(value: string): number | null {
  const cents = parseCustomerCredit(value);
  return cents !== null && cents >= TOPUP_MIN_CENTS && cents <= TOPUP_MAX_CENTS ? cents : null;
}

export const formatPaysafeCode = (code: string): string => code.replace(/(\d{4})(?=\d)/g, "$1 ");

export const topupSchema = z.object({
  token: z.string().min(1).max(100),
  code: z.string().regex(/^\d{16}$/),
  amountCents: z.number().int().min(TOPUP_MIN_CENTS).max(TOPUP_MAX_CENTS),
});
export type TopupInput = z.infer<typeof topupSchema>;

/** The owner books income independently of redeeming the code. */
export const bookTopupSchema = z.object({
  id: z.string().uuid(),
  amountCents: z.number().int().min(TOPUP_MIN_CENTS).max(TOPUP_MAX_CENTS),
});
export type BookTopupInput = z.infer<typeof bookTopupSchema>;

/** A missing legacy code is not proof of redemption. */
export function topupRedemptionState(entry: { code: string | null; redeemedAt: string | null }): "pending" | "redeemed" | "unknown" {
  if (entry.redeemedAt !== null) return "redeemed";
  return entry.code !== null ? "pending" : "unknown";
}

/** Income from booked top-ups: everything, and what was booked since the start of the given month. */
export function topupIncomeTotals(entries: { amountCents: number; bookedAt: string }[], now: Date): { totalCents: number; monthCents: number; monthCount: number } {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const month = entries.filter((entry) => new Date(entry.bookedAt).getTime() >= monthStart);
  const sum = (list: { amountCents: number }[]) => list.reduce((total, entry) => total + entry.amountCents, 0);
  return { totalCents: sum(entries), monthCents: sum(month), monthCount: month.length };
}
