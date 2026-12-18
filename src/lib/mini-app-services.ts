import { z } from "zod";

import { parsePriceToCents } from "@/lib/sms-rules";

/** A service or package customers can book in the Telegram Mini App. A null price means "auf Anfrage". */
export interface MiniAppService {
  id: string;
  name: string;
  description: string;
  priceCents: number | null;
  active: boolean;
}

export const miniAppServiceSchema = z.object({
  /** Missing for a new service. */
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500),
  priceCents: z.number().int().min(50).max(9_999_999).nullable(),
  active: z.boolean(),
});
export type MiniAppServiceInput = z.infer<typeof miniAppServiceSchema>;

/** Checks what the owner typed; an empty price field means "auf Anfrage". */
export function parseMiniAppServiceForm(form: {
  name: string;
  description: string;
  price: string;
}):
  | { ok: true; name: string; description: string; priceCents: number | null }
  | { ok: false; error: string } {
  const name = form.name.trim();
  if (!name) return { ok: false, error: "Bitte einen Namen eingeben." };
  const priceCents = form.price.trim() === "" ? null : parsePriceToCents(form.price);
  if (priceCents === null && form.price.trim() !== "") {
    return { ok: false, error: "Bitte einen Preis ab 0,50 € eingeben, zum Beispiel 9,99." };
  }
  return { ok: true, name, description: form.description.trim(), priceCents };
}

/** Own prices of one customer. `prices` maps service ID to cents; a missing service keeps the standard price. */
export interface MiniAppCustomerPrices {
  phone: string;
  label: string;
  prices: Record<string, number>;
}

/** Phone number as digits with country code, like Telegram reports it; null when it cannot be one. */
export function normalizePhone(input: string): string | null {
  if (!/^[\d\s+()/.-]+$/.test(input.trim())) return null;
  const digits = input
    .replace(/\(0\)/g, "")
    .replace(/\D/g, "")
    .replace(/^00/, "")
    .replace(/^0/, "49");
  return /^[1-9]\d{6,14}$/.test(digits) ? digits : null;
}

export const miniAppCustomerPricesSchema = z.object({
  phone: z.string().regex(/^[1-9]\d{6,14}$/),
  label: z.string().trim().max(100),
  prices: z
    .record(z.string().uuid(), z.number().int().min(50).max(9_999_999))
    .refine((prices) => Object.keys(prices).length > 0),
  /** A new entry must not overwrite the prices already stored for that number. */
  isNew: z.boolean(),
});
export type MiniAppCustomerPricesInput = z.infer<typeof miniAppCustomerPricesSchema>;

/** Checks what the owner typed; an empty price field keeps the standard price. */
export function parseCustomerPricesForm(
  form: { phone: string; label: string },
  fields: { id: string; name: string; price: string }[],
): ({ ok: true } & MiniAppCustomerPrices) | { ok: false; error: string } {
  const phone = normalizePhone(form.phone);
  if (!phone)
    return {
      ok: false,
      error: "Bitte eine gültige Telefonnummer eingeben, zum Beispiel +49 170 1234567.",
    };
  const prices: Record<string, number> = {};
  for (const field of fields) {
    if (field.price.trim() === "") continue;
    const cents = parsePriceToCents(field.price);
    if (cents === null)
      return { ok: false, error: `Bitte bei „${field.name}“ einen Preis ab 0,50 € eingeben.` };
    prices[field.id] = cents;
  }
  if (Object.keys(prices).length === 0)
    return { ok: false, error: "Bitte mindestens einen eigenen Preis eintragen." };
  return { ok: true, phone, label: form.label.trim(), prices };
}

export function applyCustomerPrices<T extends { id: string; priceCents: number | null }>(
  services: T[],
  prices: Record<string, number>,
): T[] {
  return services.map((service) => ({
    ...service,
    priceCents: prices[service.id] ?? service.priceCents,
  }));
}
