import { z } from "zod";

import type { AdminEsim } from "@/lib/esim-admin.server";
import type { ProviderId } from "@/lib/esim-providers/types";
import { ESIM_PLAN_ID_PATTERN, ESIM_REGION_NAMES, volumeLabel } from "@/lib/esim-rules";
import { countryLabel } from "@/lib/format";
import { parsePriceToCents } from "@/lib/sms-rules";

/** One part of a package: an eSIM tariff (id = plan ID) or another service (id = service ID). Customers read `label`. */
export const miniAppItemSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("esim"),
    id: z.string().regex(ESIM_PLAN_ID_PATTERN),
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

/** One entry of the owner's list for package contents; `source` and `hint` stay in the admin area. */
export interface MiniAppItemOption {
  item: MiniAppItem;
  source: "service" | ProviderId;
  hint: string;
}

const esimLabel = (area: string, gb: number | null, days: number | null) =>
  [
    "eSIM " + area,
    gb !== null && volumeLabel(Math.round(gb * 100) / 100),
    days !== null && `${days} Tage`,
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
                `${plan.days} Tage`,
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
