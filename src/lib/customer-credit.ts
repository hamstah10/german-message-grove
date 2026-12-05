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
