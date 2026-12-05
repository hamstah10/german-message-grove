import { z } from "zod";

// installFUX is the owner's Mac system for customer phones. Shapes follow its OpenAPI description (v1).

const text = z.string().catch("");
const date = z.string().nullable().catch(null);

const simSchema = z.object({
  id: z.string(),
  carrier: text,
  plan: text,
  region: text,
  number: text,
  esim: z.boolean().catch(false),
  prepaid: z.boolean().catch(false),
  active: z.boolean().catch(true),
  balance: z.number().catch(0),
  currency: z.string().catch("EUR"),
  validUntil: date,
  lastTopUp: date,
});
const vpnSchema = z.object({ id: z.string(), provider: text, plan: text, validUntil: date });
const messengerSchema = z.object({ service: text, number: text, username: text, accountId: text });
const deviceSchema = z.object({
  id: z.string(),
  name: text,
  model: text,
  operatingSystem: text,
  sims: z.array(simSchema).catch([]),
  vpns: z.array(vpnSchema).catch([]),
  messengers: z.array(messengerSchema).catch([]),
});
// Internal notes are left out on purpose, even if a key with that right is connected.
const customerSchema = z.object({
  id: z.string(),
  name: text,
  company: text,
  email: text,
  phone: text,
  openAmount: z.number().catch(0),
  devices: z.array(deviceSchema).catch([]),
});
export const customersResponseSchema = z.object({ customers: z.array(customerSchema) });

export type InstallfuxSim = z.infer<typeof simSchema>;
export type InstallfuxDevice = z.infer<typeof deviceSchema>;
export type InstallfuxCustomer = z.infer<typeof customerSchema>;

export const TOPUP_MAX_MONTHS = 36;
export const SIM_ID_PATTERN = /^s\d{6,20}$/;

/** A top-up names its amount and exactly one way to the new expiry: months from the current one, or a fixed day. */
export const installfuxTopupSchema = z
  .object({
    simId: z.string().regex(SIM_ID_PATTERN),
    amountCents: z.number().int().min(0).max(1_000_000),
    months: z.number().int().min(1).max(TOPUP_MAX_MONTHS).optional(),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    paid: z.boolean(),
  })
  .refine((value) => (value.months === undefined) !== (value.validUntil === undefined), {
    message: "Entweder Monate oder ein Datum angeben.",
  })
  .refine((value) => value.validUntil === undefined || !Number.isNaN(Date.parse(`${value.validUntil}T12:00:00Z`)), {
    message: "Ungültiges Datum.",
  });
export type InstallfuxTopupInput = z.infer<typeof installfuxTopupSchema>;

/** The request body installFUX expects. A fixed day is sent as midday UTC so the calendar day holds in Germany. */
export function topupBody(input: InstallfuxTopupInput): Record<string, unknown> {
  return {
    amount: input.amountCents / 100,
    paid: input.paid,
    ...(input.validUntil !== undefined
      ? { validUntil: `${input.validUntil}T12:00:00Z` }
      : { months: input.months ?? 1 }),
  };
}

/** Whether the outcome of a failed top-up is unknown, so it may have been booked and must be checked first. */
export function topupOutcomeUnknown(status: number | null): boolean {
  return status === null || status >= 500;
}

/** Case-insensitive match on name, company, e-mail and every number of a customer. */
export function customerMatches(customer: InstallfuxCustomer, query: string): boolean {
  const needle = query.trim().toLowerCase().replace(/\s+/g, "");
  if (!needle) return true;
  const haystack = [
    customer.name,
    customer.company,
    customer.email,
    customer.phone,
    ...customer.devices.flatMap((device) => [
      device.name,
      ...device.sims.map((sim) => sim.number),
      ...device.messengers.flatMap((entry) => [entry.number, entry.username]),
    ]),
  ];
  return haystack.some((value) => value.toLowerCase().replace(/\s+/g, "").includes(needle));
}
