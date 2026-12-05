import { z } from "zod";

// Alias E-Mail: a time-limited address that only receives. The shop creates it at the owner's
// alias server and stores only the address with its end time; mail is read live and never stored.

/** The run times the owner can pick when creating an address. */
export const ALIAS_DURATIONS = [
  { hours: 1, label: "1 Stunde" },
  { hours: 6, label: "6 Stunden" },
  { hours: 24, label: "24 Stunden" },
  { hours: 72, label: "3 Tage" },
  { hours: 168, label: "7 Tage" },
  { hours: 720, label: "30 Tage" },
] as const;

export const createAliasSchema = z.object({
  customerId: z.string().uuid("Bitte einen Kunden wählen."),
  durationHours: z.coerce.number().refine((hours) => ALIAS_DURATIONS.some((entry) => entry.hours === hours), "Bitte eine Laufzeit wählen."),
  note: z.preprocess(
    (value) => value ?? "",
    z.string().trim().max(2000, "Bitte die Notiz auf 2.000 Zeichen kürzen.").transform((value) => value || null),
  ),
});
export type CreateAliasInput = z.infer<typeof createAliasSchema>;

/** IDs as the inbox server issues them; anything else never reaches a request path. */
export const MAIL_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const MAIL_PART_PATTERN = /^[0-9.]{1,20}$/;
export const aliasAttachmentSchema = z.object({ aliasId: z.string().uuid(), messageId: z.string().regex(MAIL_ID_PATTERN), partId: z.string().regex(MAIL_PART_PATTERN) });
export const aliasMailSchema = z.object({ aliasId: z.string().uuid(), messageId: z.string().regex(MAIL_ID_PATTERN) });

export interface AdminAlias {
  id: string;
  address: string;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  /** End of validity as an ISO timestamp. */
  validUntil: string;
  isExpired: boolean;
  note: string | null;
  createdAt: string;
}
export interface AliasMail { id: string; fromName: string; fromEmail: string; subject: string; receivedAt: string; snippet: string; hasAttachments: boolean }
export interface AliasMailBody {
  subject: string; fromName: string; fromEmail: string; date: string; text: string; html: string;
  attachments: { partId: string; filename: string; contentType: string; sizeBytes: number; url: string }[];
}

/** When an address created at `now` stops being valid. */
export function aliasExpiry(now: Date, durationHours: number): Date {
  return new Date(now.getTime() + durationHours * 3_600_000);
}

/** Valid up to its end time, expired from that moment on. */
export function isAliasExpired(validUntil: string, now: Date): boolean {
  return Date.parse(validUntil) <= now.getTime();
}

/** A mail belongs to an alias only when that exact address is among its recipients. */
export function mailAddressedTo(recipients: string[], address: string): boolean {
  const wanted = address.trim().toLowerCase();
  return wanted !== "" && recipients.some((entry) => entry.trim().toLowerCase() === wanted);
}

/** Today's date in Germany as YYYY-MM-DD. */
export function berlinDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
}
