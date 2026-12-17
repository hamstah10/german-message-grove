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
