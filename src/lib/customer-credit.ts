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