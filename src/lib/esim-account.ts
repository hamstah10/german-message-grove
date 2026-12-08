import { z } from "zod";

import { parsePriceToCents } from "@/lib/sms-rules";

// Project only support data; activation codes, passport links and provider internals stay out.
const identifier = z.union([z.string(), z.number()]).transform(String);
const optionalText = z.string().nullable().optional().transform((value) => value ?? null);
const megabytes = z.coerce.number().finite().nonnegative().nullable().optional().transform((value) => value ?? null);

export const esimInfoSchema = z.object({
  iccid: identifier,
  user_id: identifier.nullable().optional().transform((value) => value ?? null),
  msisdn: z.union([z.string(), z.number()]).nullable().optional().transform((value) => value == null || value === "" ? null : String(value)),
  status_qr: optionalText,
  active_plan_id: identifier.nullable().optional().transform((value) => value ?? null),
  created_at: optionalText,
  plan_activated_at: optionalText,
  plan_expired_at: optionalText,
  data_left_mb: megabytes,
  data_package_mb: megabytes,
  data_used_mb: megabytes,
});

export const esimCustomerSchema = z.object({
  id: identifier,
  email: z.string(),
  created_at: optionalText,
  esim_change_count: z.coerce.number().int().nonnegative().optional().default(0),
  esims: z.array(esimInfoSchema),
});

export const esimOrderSchema = z.object({
  id: identifier,
  user_id: identifier.nullable(),
  iccid: identifier,
  plan_id: identifier.nullable(),
  cost_eur: z.coerce.number().finite().nonnegative(),
  created_at: z.string(),
  payment_id: optionalText,
});

export const esimLookupSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("customer"), value: z.string().trim().regex(/^\d{1,20}$/, "Bitte eine gültige Kunden-ID eingeben.") }),
  z.object({ kind: z.literal("esim"), value: z.string().trim().regex(/^\d{18,22}$/, "Bitte eine gültige ICCID mit 18–22 Ziffern eingeben.") }),
]);

// Customers and eSIMs the owner records by hand (kept in the shop, never sent to the partner).
// Optional fields arrive as "" from a form and as null once checked; both mean "not given", so a checked value passes the check again on the server.
const blankable = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((value) => value ?? "", schema);
const optionalLine = (max: number, message: string) => blankable(z.string().trim().max(max, message).transform((value) => value || null));

export const ownCustomerSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(120, "Bitte den Namen auf 120 Zeichen kürzen."),
  email: blankable(z.string().trim().max(254, "Bitte die E-Mail-Adresse prüfen.")
    .refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Bitte eine gültige E-Mail-Adresse eingeben.")
    .transform((value) => value || null)),
  note: optionalLine(2000, "Bitte die Notiz auf 2.000 Zeichen kürzen."),
});

export const ownEsimSchema = z.object({
  customerId: z.string().uuid(),
  // Printed ICCIDs are often grouped; spaces and hyphens are dropped before the check.
  iccid: z.string().transform((value) => value.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{18,22}$/, "Bitte eine gültige ICCID mit 18–22 Ziffern eingeben.")),
  planLabel: optionalLine(120, "Bitte den Tarif auf 120 Zeichen kürzen."),
  validUntil: blankable(z.string().trim()
    .refine((value) => value === "" || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "Bitte ein gültiges Datum wählen.")
    .transform((value) => value || null)),
  note: optionalLine(2000, "Bitte die Notiz auf 2.000 Zeichen kürzen."),
});

/** An SMS number the owner records for a customer. Spaces, hyphens, slashes and brackets are dropped before the check. */
export const ownNumberSchema = z.object({
  customerId: z.string().uuid(),
  phoneNumber: z.string().transform((value) => value.replace(/[\s\-/()]/g, "")).pipe(z.string().regex(/^\+?\d{6,15}$/, "Bitte eine gültige Telefonnummer mit 6–15 Ziffern eingeben.")),
  planLabel: optionalLine(120, "Bitte den Tarif auf 120 Zeichen kürzen."),
  validUntil: blankable(z.string().trim()
    .refine((value) => value === "" || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "Bitte ein gültiges Datum wählen.")
    .transform((value) => value || null)),
  note: optionalLine(2000, "Bitte die Notiz auf 2.000 Zeichen kürzen."),
});
export type OwnNumberInput = z.infer<typeof ownNumberSchema>;

export type OwnCustomerInput = z.infer<typeof ownCustomerSchema>;
export type OwnEsimInput = z.infer<typeof ownEsimSchema>;
// What a customer may ask for in their profile. A wish is only recorded for the owner; nothing is booked or cancelled by it.
export const CUSTOMER_REQUESTS = ["extend", "cancel"] as const;
export type CustomerRequest = (typeof CUSTOMER_REQUESTS)[number];
/** What a wish is about: one of the customer's eSIMs or one of their SMS numbers. */
export const CUSTOMER_REQUEST_TARGETS = ["esim", "number"] as const;
export type CustomerRequestTarget = (typeof CUSTOMER_REQUEST_TARGETS)[number];
export const customerRequestSchema = z.object({ token: z.string().min(1).max(100), simId: z.string().uuid(), request: z.enum(CUSTOMER_REQUESTS), target: z.enum(CUSTOMER_REQUEST_TARGETS).default("esim") });
export const isCustomerRequest = (value: string | null): value is CustomerRequest => CUSTOMER_REQUESTS.some((entry) => entry === value);
export const customerRequestLabel = (request: CustomerRequest): string => (request === "extend" ? "Verlängerung" : "Kündigung");
/** One open wish per eSIM: a second one waits until the first is done or withdrawn. */
export const canRequestEsimChange = (open: string | null): boolean => open === null;
// A new package or number the customer asks for in their profile. It is only recorded for the owner; nothing is bought or charged by it.
export const CUSTOMER_ORDER_KINDS = ["esim", "sms_number"] as const;
export type CustomerOrderKind = (typeof CUSTOMER_ORDER_KINDS)[number];
export const isCustomerOrderKind = (value: string): value is CustomerOrderKind => CUSTOMER_ORDER_KINDS.some((entry) => entry === value);
export const customerOrderKindLabel = (kind: CustomerOrderKind): string => (kind === "esim" ? "eSIM-Paket" : "SMS Nummer");
/** Open orders one customer may have at a time, so a leaked link cannot flood the owner's list. */
export const MAX_OPEN_CUSTOMER_ORDERS = 10;
export const canPlaceCustomerOrder = (open: number): boolean => open < MAX_OPEN_CUSTOMER_ORDERS;
export const customerOrderSchema = z.object({
  token: z.string().min(1).max(100),
  kind: z.enum(CUSTOMER_ORDER_KINDS),
  // The catalogue entry the customer picked; label and price are looked up on the server.
  itemId: z.string().regex(/^[\w.:-]{1,100}$/, "Bitte ein Paket auswählen."),
  note: optionalLine(1000, "Bitte die Nachricht auf 1.000 Zeichen kürzen."),
});
export type CustomerOrderInput = z.infer<typeof customerOrderSchema>;
export interface CustomerOrder { id: string; kind: CustomerOrderKind; itemLabel: string; priceCents: number | null; note: string | null; createdAt: string }

// A sale the owner made outside the shop and records by hand. The form sends its text fields as typed; this check turns them into values.
const text = z.preprocess((value) => (typeof value === "string" ? value : ""), z.string().trim());
export const manualEsimSaleSchema = z.object({
  buyer: text.pipe(z.string().min(1, "Bitte Käufer oder E-Mail eingeben.").max(254, "Bitte den Käufer auf 254 Zeichen kürzen.")),
  region: z.enum(["de", "eu"], { message: "Bitte ein Reiseziel wählen." }),
  days: text.pipe(z.string().regex(/^\d{1,3}$/, "Bitte die Laufzeit in Tagen eingeben.")).transform(Number).pipe(z.number().int().min(1, "Die Laufzeit muss mindestens 1 Tag sein.").max(365, "Die Laufzeit darf höchstens 365 Tage sein.")),
  // Empty means unlimited data.
  gb: text.pipe(z.string().regex(/^(\d{1,4}([.,]\d{1,2})?)?$/, "Bitte das Datenvolumen in GB eingeben oder leer lassen."))
    .transform((value) => (value === "" ? null : Number(value.replace(",", "."))))
    .refine((value) => value === null || value > 0, "Das Datenvolumen muss größer als 0 sein."),
  priceCents: text.transform((value) => parsePriceToCents(value)).pipe(z.number({ message: "Bitte einen gültigen Verkaufspreis eingeben (mindestens 0,50 €)." })),
  // Empty purchase cost counts as 0.
  costCents: text.pipe(z.string().regex(/^(\d{1,5}([.,]\d{1,2})?)?$/, "Bitte einen gültigen Einkaufspreis eingeben oder leer lassen."))
    .transform((value) => (value === "" ? 0 : Math.round(Number(value.replace(",", ".")) * 100))),
  iccid: text.transform((value) => value.replace(/[\s-]/g, "")).pipe(z.string().regex(/^(\d{18,22})?$/, "Bitte eine gültige ICCID mit 18–22 Ziffern eingeben oder leer lassen.")).transform((value) => value || null),
  // Empty means today; a sale cannot lie in the future.
  soldOn: text.pipe(z.string().refine((value) => value === "" || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "Bitte ein gültiges Datum wählen."))
    .refine((value) => value === "" || Date.parse(`${value}T00:00:00Z`) <= Date.now(), "Das Verkaufsdatum darf nicht in der Zukunft liegen.")
    .transform((value) => value || null),
});
export type ManualEsimSale = z.infer<typeof manualEsimSaleSchema>;
export type ManualEsimSaleForm = Record<keyof ManualEsimSale, string>;

/** Shape of a private-link token (32 random bytes, base64url). */
export const ACCESS_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface OwnEsim { id: string; iccid: string; planLabel: string | null; validUntil: string | null; note: string | null; createdAt: string; request: CustomerRequest | null; requestedAt: string | null; /** Owner-only. */ provider?: "legacy" | "firsty"; variant?: "sandbox" | "travel_ota" | null }
export interface OwnNumber { id: string; phoneNumber: string; planLabel: string | null; validUntil: string | null; note: string | null; createdAt: string; request: CustomerRequest | null; requestedAt: string | null }
export interface CreditEntry { id: string; amountCents: number; balanceAfterCents: number; request: CustomerRequest; target: CustomerRequestTarget; itemLabel: string; createdAt: string }
/** A paysafe code a customer handed in. Only the owner sees the full code. */
export interface CustomerTopup { id: string; code: string; amountCents: number; createdAt: string }
/** The customer's own view of a handed-in code: only its last four digits. */
export interface ProfileTopup { id: string; codeEnd: string; amountCents: number; createdAt: string }
/** Booking does not imply redemption. Only admins see the retained code. */
export interface TopupIncome { id: string; customerId: string | null; customerName: string; amountCents: number; statedCents: number; codeEnd: string; code: string | null; redeemedAt: string | null; bookedAt: string }
export interface OwnCustomer { id: string; name: string; email: string | null; note: string | null; creditCents: number; /** ID of the same customer in installFUX, when linked. */ installfuxId: string | null; creditEntries: CreditEntry[]; topups: CustomerTopup[]; topupIncome: TopupIncome[]; createdAt: string; hasLink: boolean; linkCreatedAt: string | null; esims: OwnEsim[]; numbers: OwnNumber[]; orders: CustomerOrder[] }

/** The customer's own view behind their link: no e-mail and none of the owner's notes. */
export interface ProfileEsim {
  id: string; iccid: string; planLabel: string | null; validUntil: string | null;
  request: CustomerRequest | null; requestedAt: string | null;
  /** Live figures from the partner; null when they are not available. */
  live: { status: string | null; activatedAt: string | null; expiresAt: string | null; packageMb: number | null; usedMb: number | null; leftMb: number | null } | null;
}
/** A customer's SMS number in their own view: without the owner's note. */
export interface ProfileNumber { id: string; phoneNumber: string; planLabel: string | null; validUntil: string | null; request: CustomerRequest | null; requestedAt: string | null }
export type CustomerProfile = { state: "not_found" } | { state: "ready"; name: string; creditCents: number; aliases: import("@/lib/alias-email").ProfileAlias[]; topups: ProfileTopup[]; esims: ProfileEsim[]; numbers: ProfileNumber[]; orders: CustomerOrder[] };

export type EsimInfo = z.infer<typeof esimInfoSchema>;
export type EsimCustomer = z.infer<typeof esimCustomerSchema>;
export type EsimOrder = z.infer<typeof esimOrderSchema>;
export type EsimLookup = z.infer<typeof esimLookupSchema>;
export type EsimLookupResult =
  | { ok: true; demo: boolean; kind: "customer"; customer: EsimCustomer }
  | { ok: true; demo: boolean; kind: "esim"; esim: EsimInfo; /** Owner-only note for a sandbox eSIM. */ warning?: string }
  | { ok: false; error: string };

export function esimStatus(status: string | null): string {
  const labels: Record<string, string> = { Released: "Bereit zur Installation", Installed: "Installiert", Enabled: "Aktiviert", Disabled: "Deaktiviert", Deleted: "Gelöscht" };
  return status ? labels[status] ?? status : "Noch nicht gemeldet";
}

export function formatEsimDate(value: string | null): string {
  if (!value) return "–";
  const date = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(" ", "T") + "Z" : value);
  return Number.isNaN(date.getTime()) ? "–" : date.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });
}

export function formatEsimMb(value: number | null): string {
  return value == null ? "Noch nicht gemeldet" : `${value.toLocaleString("de-DE", { maximumFractionDigits: 2 })} MB`;
}

// Owner's question assistant: what may be asked, and how much it may read per question.
export const ESIM_ASSISTANT_MAX_LOOKUPS = 12;
export const ESIM_ASSISTANT_MAX_TURNS = 6;

export const esimQuestionSchema = z.object({
  question: z.string().trim().min(3, "Bitte eine Frage eingeben.").max(500, "Bitte die Frage auf 500 Zeichen kürzen."),
  history: z.array(z.object({ question: z.string().max(500), answer: z.string().max(6000) })).max(ESIM_ASSISTANT_MAX_TURNS).default([]),
});

export type EsimQuestion = z.infer<typeof esimQuestionSchema>;
export type EsimAnswer =
  | { ok: true; answer: string; demo: boolean; lookups: number }
  | { ok: false; error: string };
