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

/** The part before the @, as the alias server accepts it: at most 40 characters, no umlauts. */
export const aliasNameSchema = z.string().trim().toLowerCase()
  .min(1, "Bitte einen Namen für die Adresse eingeben.")
  .max(40, "Der Name darf höchstens 40 Zeichen lang sein.")
  .regex(/^[a-z0-9._-]+$/, "Im Namen sind nur Buchstaben ohne Umlaute, Zahlen, Punkt, Bindestrich und Unterstrich erlaubt.")
  .regex(/^[a-z0-9](.*[a-z0-9])?$/, "Der Name muss mit einem Buchstaben oder einer Zahl beginnen und enden.")
  .refine((name) => !name.includes(".."), "Im Namen dürfen keine zwei Punkte hintereinander stehen.");

/** What follows the chosen name, e.g. "@example.org"; `signed` is the alias server's short-lived proof for it. */
export interface AliasEnding { suffix: string; signed: string }

/** The owner's choice for an address without an end; never offered in the shop. */
export const ALIAS_UNLIMITED = "unlimited";
/** Stored as `valid_until`, with an empty `expires_at`, for such an address: the daily cleanup only looks at `expires_at`. */
export const ALIAS_NO_END_DAY = "9999-12-31";

export const createAliasSchema = z.object({
  /** A name chosen by the owner; left out, the alias server makes up an address. */
  custom: z.object({ name: aliasNameSchema, signedSuffix: z.string().min(1, "Bitte eine Endung wählen.").max(500) }).optional(),
  customerId: z.string().uuid("Bitte einen Kunden wählen."),
  durationHours: z.union([
    z.literal(ALIAS_UNLIMITED),
    z.coerce.number().refine((hours) => ALIAS_DURATIONS.some((entry) => entry.hours === hours)),
  ], "Bitte eine Laufzeit wählen."),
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
  /** End of validity as an ISO timestamp; null without an end. */
  validUntil: string | null;
  isExpired: boolean;
  note: string | null;
  createdAt: string;
}
export interface AliasMail { id: string; fromName: string; fromEmail: string; subject: string; receivedAt: string; snippet: string; hasAttachments: boolean }
export interface AliasMailBody {
  subject: string; fromName: string; fromEmail: string; date: string; text: string; html: string;
  /** `url` is the owner's download path; null where no download is offered. */
  attachments: { partId: string; filename: string; contentType: string; sizeBytes: number; url: string | null }[];
}

/** A customer's own alias in their profile: no owner note; `validUntil` is null without an end. */
export interface ProfileAlias { id: string; address: string; validUntil: string | null; isExpired: boolean }
export type AliasInboxResult = { ok: true; mails: AliasMail[] } | { ok: false; error: string };
export type AliasMailResult = { ok: true; mail: AliasMailBody } | { ok: false; error: string };

const token = z.string().min(1).max(100);
export const profileAliasSchema = z.object({ token, aliasId: z.string().uuid() });
export const profileAliasMailSchema = profileAliasSchema.extend({ messageId: z.string().regex(MAIL_ID_PATTERN) });
export const privateAliasMailSchema = z.object({ token, messageId: z.string().regex(MAIL_ID_PATTERN) });

// Booking in the shop: the owner sets one price per run time; a run time without a price cannot be booked.
export const ALIAS_MIN_PRICE_CENTS = 50;
export const ALIAS_MAX_PRICE_CENTS = 100_000;
export interface AliasOffer { durationHours: number; label: string; priceCents: number }
const isAliasDuration = (hours: number) => ALIAS_DURATIONS.some((entry) => entry.hours === hours);
export const aliasDurationLabel = (hours: number): string => ALIAS_DURATIONS.find((entry) => entry.hours === hours)?.label ?? `${hours} Stunden`;

/** The bookable run times in display order, from the owner's stored prices. */
export function aliasOffers(prices: { durationHours: number; priceCents: number }[]): AliasOffer[] {
  return ALIAS_DURATIONS.flatMap((entry) => {
    const price = prices.find((row) => row.durationHours === entry.hours);
    return price && price.priceCents >= ALIAS_MIN_PRICE_CENTS ? [{ durationHours: entry.hours, label: entry.label, priceCents: price.priceCents }] : [];
  });
}

/** The owner's price field: empty means "not bookable", otherwise euros with comma or dot. */
export function parseAliasPrice(text: string): { ok: true; priceCents: number | null } | { ok: false; error: string } {
  const value = text.trim().replace("€", "").trim();
  if (value === "") return { ok: true, priceCents: null };
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(value)) return { ok: false, error: "Bitte einen Preis in Euro eingeben, zum Beispiel 2,50." };
  const cents = Math.round(Number(value.replace(",", ".")) * 100);
  if (cents < ALIAS_MIN_PRICE_CENTS || cents > ALIAS_MAX_PRICE_CENTS) return { ok: false, error: "Der Preis muss zwischen 0,50 € und 1.000 € liegen." };
  return { ok: true, priceCents: cents };
}

export const aliasPriceSchema = z.object({
  durationHours: z.number().refine(isAliasDuration),
  priceCents: z.number().int().min(ALIAS_MIN_PRICE_CENTS).max(ALIAS_MAX_PRICE_CENTS).nullable(),
});
export const aliasCheckoutSchema = z.object({
  durationHours: z.number().refine(isAliasDuration),
  email: z.string().trim().toLowerCase().email().max(255),
  // No payment without accepted terms.
  acceptedRules: z.literal(true),
});

export type AliasLinkState = "not_found" | "revoked" | "awaiting_payment" | "payment_failed" | "provisioning" | "needs_review" | "ready" | "expired";

/** What the buyer's private alias link shows. The address and its mail are released only while a paid alias is running. */
export function resolveAliasLinkState(order: {
  paymentStatus: string; fulfillmentStatus: string; revoked: boolean;
  /** End time of the created alias; null when none exists (not created yet, or removed after it ran out). */
  aliasValidUntil: string | null;
}, now: Date): Exclude<AliasLinkState, "not_found"> {
  if (order.revoked) return "revoked";
  if (order.paymentStatus === "pending") return "awaiting_payment";
  if (order.paymentStatus !== "paid") return "payment_failed";
  if (order.fulfillmentStatus === "needs_review") return "needs_review";
  if (order.fulfillmentStatus !== "ready") return "provisioning";
  return order.aliasValidUntil && !isAliasExpired(order.aliasValidUntil, now) ? "ready" : "expired";
}

export interface PrivateAliasView {
  state: AliasLinkState;
  durationHours: number | null;
  /** Only set while the alias is running. */
  address: string | null;
  validUntil: string | null;
}
export interface AdminAliasOrder {
  id: string; createdAt: string; buyerEmail: string; durationHours: number; priceCents: number;
  paymentStatus: string; fulfillmentStatus: string; errorMessage: string | null; address: string | null;
}

/** When an address created at `now` stops being valid. */
export function aliasExpiry(now: Date, durationHours: number): Date {
  return new Date(now.getTime() + durationHours * 3_600_000);
}

/** The end time of a stored alias; null for one without an end. */
export function aliasEnd(row: { expires_at: string | null; valid_until: string }): string | null {
  if (row.expires_at) return row.expires_at;
  // Rows recorded by hand before the server was connected only have a last valid day.
  return row.valid_until === ALIAS_NO_END_DAY ? null : `${row.valid_until}T23:59:59Z`;
}

/** Valid up to its end time, expired from that moment on; without an end it never expires. */
export function isAliasExpired(validUntil: string | null, now: Date): boolean {
  return validUntil !== null && Date.parse(validUntil) <= now.getTime();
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
