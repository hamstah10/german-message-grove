import { z } from "zod";

// Alias E-Mail: a time-limited address that only receives. The owner records each address here;
// nothing in this file creates or disables an address at a mail server.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = z
  .string()
  .trim()
  .refine((value) => DAY.test(value) && !Number.isNaN(Date.parse(value)), "Bitte ein gültiges Datum wählen.");

export const aliasSchema = z.object({
  address: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Bitte die E-Mail-Adresse prüfen.")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Bitte eine gültige E-Mail-Adresse eingeben."),
  customerId: z.preprocess((value) => value || null, z.string().uuid().nullable()),
  validUntil: day,
  note: z.preprocess(
    (value) => value ?? "",
    z.string().trim().max(2000, "Bitte die Notiz auf 2.000 Zeichen kürzen.").transform((value) => value || null),
  ),
});
export type AliasInput = z.infer<typeof aliasSchema>;

export const aliasValiditySchema = z.object({ id: z.string().uuid(), validUntil: day });
export type AliasValidityInput = z.infer<typeof aliasValiditySchema>;

export interface EmailAlias {
  id: string;
  address: string;
  customerId: string | null;
  customerName: string | null;
  /** Last day the address is valid, as YYYY-MM-DD. */
  validUntil: string;
  note: string | null;
  createdAt: string;
}

/** Today's date in Germany as YYYY-MM-DD; validity is counted in the owner's calendar days. */
export function berlinDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
}

/** An address is valid through the whole of its last day and expired from the day after. */
export function aliasState(validUntil: string, today: string): "active" | "expired" {
  return validUntil >= today ? "active" : "expired";
}

/** Whole days left including today's remainder: 0 on the last day, negative once expired. */
export function aliasDaysLeft(validUntil: string, today: string): number {
  return Math.round((Date.parse(validUntil) - Date.parse(today)) / 86_400_000);
}

export function formatDay(value: string): string {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("de-DE", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
}

/** The date `days` calendar days after `today`, as YYYY-MM-DD. */
export function dayAfter(today: string, days: number): string {
  return new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
}
