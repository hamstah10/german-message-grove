import { z } from "zod";

import type { AdminOffer } from "@/lib/admin.server";
import { ALIAS_DURATIONS } from "@/lib/alias-email";
import type { AdminEsim } from "@/lib/esim-admin.server";
import type { ProviderId } from "@/lib/esim-providers/types";
import { ESIM_PLAN_ID_PATTERN, ESIM_REGION_NAMES, volumeLabel } from "@/lib/esim-rules";
import { countryLabel } from "@/lib/format";
import { durationLabel, formatMoney, numberTypeLabel, parsePriceToCents } from "@/lib/sms-rules";

/**
 * One part of a package. `id` is the plan ID of an eSIM tariff, the offer ID of an SMS number, the run time in hours of
 * an alias address, or the ID of another service. Customers read `label`.
 */
export const miniAppItemSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("esim"),
    id: z.string().regex(ESIM_PLAN_ID_PATTERN),
    label: z.string().trim().min(1).max(150),
  }),
  z.object({
    type: z.literal("sms"),
    id: z.string().uuid(),
    label: z.string().trim().min(1).max(150),
  }),
  z.object({
    type: z.literal("email"),
    id: z
      .string()
      .refine((id) => ALIAS_DURATIONS.some((duration) => String(duration.hours) === id)),
    label: z.string().trim().min(1).max(150),
  }),
  z.object({
    type: z.literal("service"),
    id: z.string().uuid(),
    label: z.string().trim().min(1).max(150),
  }),
]);
export type MiniAppItem = z.infer<typeof miniAppItemSchema>;
export const MINI_APP_MAX_ITEMS = 20;

/** A service or package customers can book in the Telegram Mini App. A null price means "auf Anfrage". */
export interface MiniAppService {
  id: string;
  name: string;
  description: string;
  priceCents: number | null;
  active: boolean;
  /** Package contents; empty for a single service. */
  items: MiniAppItem[];
}

export const miniAppServiceSchema = z.object({
  /** Missing for a new service. */
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500),
  priceCents: z.number().int().min(50).max(9_999_999).nullable(),
  active: z.boolean(),
  items: z.array(miniAppItemSchema).max(MINI_APP_MAX_ITEMS),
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

/**
 * A phone number the owner entered for the Mini App. With a customer it gives access; `prices` maps service ID to
 * cents and a missing service keeps the standard price. `label` is only left on entries older than the customer link.
 */
export interface MiniAppCustomerPrices {
  phone: string;
  label: string;
  customerId: string | null;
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
  customerId: z.string().uuid(),
  prices: z.record(z.string().uuid(), z.number().int().min(50).max(9_999_999)),
  /** A new entry must not overwrite the prices already stored for that number. */
  isNew: z.boolean(),
});
export type MiniAppCustomerPricesInput = z.infer<typeof miniAppCustomerPricesSchema>;

/** Checks what the owner typed; an empty price field keeps the standard price. */
export function parseCustomerPricesForm(
  form: { phone: string; customerId: string },
  fields: { id: string; name: string; price: string }[],
):
  | { ok: true; phone: string; customerId: string; prices: Record<string, number> }
  | { ok: false; error: string } {
  if (!form.customerId) return { ok: false, error: "Bitte einen Kunden auswählen." };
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
  return { ok: true, phone, customerId: form.customerId, prices };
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

/** One entry of the owner's list for package contents; `source` and `hint` stay in the admin area. */
export interface MiniAppItemOption {
  item: MiniAppItem;
  source: "service" | "sms" | "email" | ProviderId;
  hint: string;
}

/** The groups of the owner's article list, in display order. */
export const ITEM_SOURCES: { key: MiniAppItemOption["source"]; label: string }[] = [
  { key: "service", label: "Eigene Artikel" },
  { key: "sms", label: "SMS Nummern" },
  { key: "email", label: "Alias E-Mail" },
  { key: "firsty", label: "eSIM · Firsty" },
  { key: "legacy", label: "eSIM · Legacy" },
];

/** The SMS numbers of the shop's offers, also those switched off there. */
export function smsItemOptions(offers: AdminOffer[]): MiniAppItemOption[] {
  return offers.map((offer) => ({
    item: {
      type: "sms",
      id: offer.id,
      label: [
        "SMS Nummer " + countryLabel(offer.countryCode, offer.countryName),
        numberTypeLabel(offer.numberType),
        durationLabel(offer.duration),
      ]
        .join(", ")
        .slice(0, 150),
    },
    source: "sms",
    hint: offer.active
      ? `einzeln ${formatMoney(offer.priceCents, offer.currency)}`
      : "im Shop nicht aktiv",
  }));
}

/** Every run time of an alias address the owner can create. */
export function emailItemOptions(): MiniAppItemOption[] {
  return ALIAS_DURATIONS.map(({ hours, label }) => ({
    item: { type: "email", id: String(hours), label: `Alias E-Mail, ${label}` },
    source: "email",
    hint: "",
  }));
}

const daysLabel = (days: number) => (days === 1 ? "1 Tag" : `${days} Tage`);

const esimLabel = (area: string, gb: number | null, days: number | null) =>
  [
    "eSIM " + area,
    gb !== null && volumeLabel(Math.round(gb * 100) / 100),
    days !== null && daysLabel(days),
  ]
    .filter(Boolean)
    .join(", ");

/** The real tariffs of every connected provider. Example tariffs of a provider that is not connected are left out. */
export function esimItemOptions(esim: AdminEsim): MiniAppItemOption[] {
  const option = (source: ProviderId, id: string, label: string): MiniAppItemOption => ({
    item: { type: "esim", id, label: label.slice(0, 150) },
    source,
    hint: id,
  });
  return [
    ...(esim.demo
      ? []
      : esim.plans
          .filter((plan) => plan.provider === "legacy")
          .map((plan) =>
            option(
              "legacy",
              plan.id,
              [
                "eSIM " + ESIM_REGION_NAMES[plan.region],
                volumeLabel(plan.gb),
                daysLabel(plan.days),
              ].join(", "),
            ),
          )),
    ...(esim.firsty.demo
      ? []
      : esim.firsty.plans.map((plan) => {
          const area =
            plan.region === "eu"
              ? ESIM_REGION_NAMES.eu
              : plan.country === "xx"
                ? plan.coverage || "Mehrere Länder"
                : countryLabel(plan.country, plan.coverage || plan.country.toUpperCase());
          return option("firsty", plan.id, esimLabel(area, plan.gb, plan.days));
        })),
  ];
}

/** Other services that can be part of a package; a package cannot contain packages or itself. */
export function serviceItemOptions(
  services: MiniAppService[],
  currentId: string | undefined,
): MiniAppItemOption[] {
  return services
    .filter((service) => service.id !== currentId && service.items.length === 0)
    .map((service) => ({
      item: { type: "service", id: service.id, label: service.name },
      source: "service",
      hint: service.active ? "" : "einzeln nicht buchbar",
    }));
}

/** Every typed word must start a word of the entry, so "spanien 5gb" finds 5 GB but not 15 GB. */
export function searchItemOptions(
  options: MiniAppItemOption[],
  query: string,
  source: MiniAppItemOption["source"] | "all",
): MiniAppItemOption[] {
  const words = (text: string) =>
    text
      .toLowerCase()
      .replace(/(\d)\s*gb\b/g, "$1gb")
      .split(/[\s,]+/)
      .filter(Boolean);
  const terms = words(query);
  return options.filter((option) => {
    if (source !== "all" && option.source !== source) return false;
    const found = words(`${option.item.label} ${option.hint}`);
    return terms.every((term) => found.some((word) => word.startsWith(term)));
  });
}

const orderText = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) => String(value ?? ""));

/** Orders as the Mini App stores them. Early orders lack price and contents and name the customer in other fields. */
export const miniAppOrdersSchema = z.array(
  z
    .object({
      id: z.number(),
      createdAt: orderText,
      status: orderText,
      subject: orderText,
      details: orderText,
      username: orderText,
      customerId: orderText,
      customerName: orderText,
      customerNo: orderText,
      name: orderText,
      price: z.number().nullish(),
      items: z.array(z.object({ label: z.string(), ref: z.string().optional() })).nullish(),
    })
    .transform(({ customerNo, name, price, items, ...order }) => ({
      ...order,
      customerId: order.customerId || customerNo,
      customerName: order.customerName || name,
      price: price ?? null,
      items: items ?? [],
    })),
);
export type MiniAppOrder = z.output<typeof miniAppOrdersSchema>[number];

/** Numbers installFUX releases by itself; the owner's Mac sends them to the Mini App. `customerId` is the installFUX ID. */
export const miniAppAllowListSchema = z.array(
  z
    .object({ number: orderText, customerId: orderText, name: orderText })
    .transform(({ number, ...entry }) => ({ ...entry, phone: number.replace(/\D/g, "") })),
);
export type MiniAppAllowEntry = z.output<typeof miniAppAllowListSchema>[number];

type LinkedCustomer = { id: string; installfuxId: string | null };

/** The customer behind an ID stored by the Mini App: our own customer ID, or the installFUX ID of a linked customer. */
export function findMiniAppCustomer<T extends LinkedCustomer>(
  customers: T[],
  id: string | null,
): T | undefined {
  if (!id) return undefined;
  return customers.find((customer) => customer.id === id || customer.installfuxId === id);
}

export interface MiniAppReleasedNumber extends MiniAppCustomerPrices {
  /** Stored in this admin area, so it can be edited and deleted here. */
  stored: boolean;
  /** Also released by installFUX; deleting it here does not take that access away. */
  installfux: boolean;
}

/** Every number with its customer: the owner's entries first, then those only installFUX releases. */
export function releasedNumbers(
  entries: MiniAppCustomerPrices[],
  allowList: MiniAppAllowEntry[],
  customers: LinkedCustomer[],
): MiniAppReleasedNumber[] {
  const allowed = new Map(allowList.map((entry) => [entry.phone, entry]));
  const linked = (phone: string) =>
    findMiniAppCustomer(customers, allowed.get(phone)?.customerId ?? null)?.id ?? null;
  const stored = new Set(entries.map((entry) => entry.phone));
  return [
    ...entries.map((entry) => ({
      ...entry,
      customerId: entry.customerId ?? linked(entry.phone),
      stored: true,
      installfux: allowed.has(entry.phone),
    })),
    ...[...allowed.values()]
      .filter((entry) => !stored.has(entry.phone))
      .map((entry) => ({
        phone: entry.phone,
        label: entry.name,
        customerId: linked(entry.phone),
        prices: {},
        stored: false,
        installfux: true,
      })),
  ];
}
