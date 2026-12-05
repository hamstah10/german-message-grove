import { z } from "zod";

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

export type EsimInfo = z.infer<typeof esimInfoSchema>;
export type EsimCustomer = z.infer<typeof esimCustomerSchema>;
export type EsimOrder = z.infer<typeof esimOrderSchema>;
export type EsimLookup = z.infer<typeof esimLookupSchema>;
export type EsimLookupResult =
  | { ok: true; demo: boolean; kind: "customer"; customer: EsimCustomer }
  | { ok: true; demo: boolean; kind: "esim"; esim: EsimInfo }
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
