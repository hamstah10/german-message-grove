// Pure business rules shared by browser and server code. No secrets, no I/O.

export const DURATIONS = [
  "halfDay",
  "oneDay",
  "oneWeek",
  "oneMonth",
  "threeMonths",
  "sixMonths",
  "oneYear",
] as const;
export type Duration = (typeof DURATIONS)[number];

export const RENEW_PACKAGES = ["oneMonth", "threeMonths", "sixMonths", "oneYear"] as const;
export type RenewPackage = (typeof RENEW_PACKAGES)[number];

export const NUMBER_TYPES = ["voip", "non_voip"] as const;
export type NumberType = (typeof NUMBER_TYPES)[number];

export const DURATION_LABELS: Record<Duration, string> = {
  halfDay: "12 Stunden",
  oneDay: "24 Stunden",
  oneWeek: "1 Woche",
  oneMonth: "1 Monat",
  threeMonths: "3 Monate",
  sixMonths: "6 Monate",
  oneYear: "1 Jahr",
};

export function durationLabel(duration: string): string {
  return (DURATION_LABELS as Record<string, string | undefined>)[duration] ?? duration;
}

export function numberTypeLabel(type: string): string {
  return type === "non_voip" ? "Mobilfunk (Non-VoIP)" : "VoIP";
}

/** Smallest price the shop may charge, in cents. */
export const MIN_PRICE_CENTS = 50;

/** Reads a price typed by the owner ("4,99", "4.99", "5") as cents; null when it is not a valid price. */
export function parsePriceToCents(input: string): number | null {
  const cleaned = input.trim().replace(/\s|€/g, "").replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents >= MIN_PRICE_CENTS ? cents : null;
}

/** Surcharge on the purchase cost that bulk import suggests when the owner names none, in percent. */
export const DEFAULT_MARKUP_PERCENT = 100;

/**
 * Sale price for a package bought at `costUsd`: the dollar amount is taken 1:1 as euros,
 * the surcharge is added and the result is rounded up to the next whole euro.
 */
export function suggestSalePriceCents(costUsd: number, markupPercent: number): number {
  const costCents = Math.round(costUsd * 100);
  const raw = Math.ceil((costCents * (100 + markupPercent)) / 100);
  return Math.max(Math.ceil(raw / 100) * 100, MIN_PRICE_CENTS);
}

/** "10 €" for whole amounts, "4,50 €" otherwise. */
export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** The verification code in an SMS ("898-419" -> "898419"), or null when the text has none. */
export function extractCode(body: string): string | null {
  const match = /(?<!\d)(\d{3}[- ]\d{3}|\d{4,8})(?!\d)/.exec(body);
  return match?.[1] ? match[1].replace(/[- ]/g, "") : null;
}

/** Temp Number asks for at most one inbox check per number every 5 seconds. */
export const MIN_POLL_MS = 5_000;
/** How often an open inbox page checks for new SMS. */
export const INBOX_POLL_MS = 20_000;

/** Wait before the next inbox check; never faster than the normal pace or the provider's Retry-After. */
export function nextPollDelayMs(retryAfterSeconds?: number | null): number {
  const retryMs =
    typeof retryAfterSeconds === "number" && retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 0;
  return Math.max(INBOX_POLL_MS, MIN_POLL_MS, retryMs);
}

export const CANCEL_OPENS_AFTER_MINUTES = 15;
export const CANCEL_CLOSES_AFTER_MINUTES = 120;

export type CancelCheck =
  | { allowed: true }
  | {
      allowed: false;
      reason: "not_active" | "has_sms" | "too_early" | "too_late";
      secondsUntilOpen?: number;
    };

/** A number can be cancelled for a refund only 15–120 minutes after purchase, while active and without any SMS. */
export function checkCancelWindow(input: {
  purchasedAt: Date;
  now: Date;
  status: string;
  smsCount: number;
}): CancelCheck {
  if (input.status !== "active") return { allowed: false, reason: "not_active" };
  if (input.smsCount > 0) return { allowed: false, reason: "has_sms" };
  const ageSeconds = (input.now.getTime() - input.purchasedAt.getTime()) / 1000;
  const opens = CANCEL_OPENS_AFTER_MINUTES * 60;
  const closes = CANCEL_CLOSES_AFTER_MINUTES * 60;
  if (ageSeconds < opens) {
    return { allowed: false, reason: "too_early", secondsUntilOpen: Math.ceil(opens - ageSeconds) };
  }
  if (ageSeconds > closes) return { allowed: false, reason: "too_late" };
  return { allowed: true };
}

/**
 * A checkout counts as paid unless the payment is still outstanding
 * (delayed methods report "unpaid" until the money arrives).
 */
export function isCheckoutPaid(paymentStatus: unknown): boolean {
  return paymentStatus === "paid" || paymentStatus === "no_payment_required";
}

/**
 * The one switch for card payments (Stripe). While it is off the shop offers
 * no card button and the server starts no card checkout; payments that were
 * already made are still confirmed.
 */
export const CARD_PAYMENTS_ENABLED = false;

export type PaymentMethod = "card" | "rampex";

/** A checkout may only start with a payment method that is switched on. */
export function paymentMethodAllowed(
  method: PaymentMethod,
  enabled: { card: boolean; rampex: boolean },
): boolean {
  return method === "card" ? enabled.card : enabled.rampex;
}

/**
 * A Rampex payment counts only when Rampex reports it completed for exactly
 * the order's price and currency.
 */
export function rampexPaymentMatches(
  payment: { status: unknown; amount: unknown; currency: unknown },
  order: { priceCents: number; currency: string },
): boolean {
  if (payment.status !== "completed") return false;
  const amount =
    typeof payment.amount === "string" ? Number(payment.amount) : payment.amount;
  if (typeof amount !== "number" || !Number.isFinite(amount)) return false;
  if (typeof payment.currency !== "string") return false;
  return (
    Math.round(amount * 100) === order.priceCents &&
    payment.currency.toLowerCase() === order.currency.toLowerCase()
  );
}

/** Test payments never buy a real number on their own: the owner's balance is real money. */
export function mayAutoProvision(environment: string): boolean {
  return environment === "live";
}

export type LinkState =
  | "revoked"
  | "awaiting_payment"
  | "payment_failed"
  | "provisioning"
  | "needs_review"
  | "cancelled"
  | "expired"
  | "ready";

/** What a buyer's private link shows. Revoked wins over everything; a link ends with its number. */
export function resolveLinkState(
  order: {
    payment_status: string;
    fulfillment_status: string;
    access_revoked_at: string | null;
    number_expires_at: string | null;
  },
  now: Date,
): LinkState {
  if (order.access_revoked_at) return "revoked";
  if (order.payment_status === "failed" || order.payment_status === "expired") {
    return "payment_failed";
  }
  if (order.payment_status !== "paid") return "awaiting_payment";
  if (order.fulfillment_status === "cancelled") return "cancelled";
  if (order.fulfillment_status === "needs_review") return "needs_review";
  if (order.fulfillment_status !== "ready") return "provisioning";
  if (order.number_expires_at && new Date(order.number_expires_at).getTime() <= now.getTime()) {
    return "expired";
  }
  return "ready";
}

export const ACCESS_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Why a name before the @ of a private mailbox is not allowed, or null when it is fine. */
export function mailNameProblem(name: string): string | null {
  if (name.length < 3) return "Der Name ist zu kurz (mindestens 3 Zeichen).";
  if (name.length > 64) return "Der Name ist zu lang (höchstens 64 Zeichen).";
  if (!/^[A-Za-z0-9._-]+$/.test(name)) {
    return "Erlaubt sind nur Buchstaben, Zahlen, Punkte, Bindestriche und Unterstriche.";
  }
  return null;
}

/** A dollar-to-euro rate we are willing to show amounts with; anything else is a broken answer. */
export function isPlausibleUsdRate(rate: number): boolean {
  return Number.isFinite(rate) && rate >= 0.5 && rate <= 2;
}

/** A dollar amount in euros at the given rate, rounded to whole cents. */
export function usdToEur(usd: number, rate: number): number {
  return Math.round(usd * rate * 100) / 100;
}

/**
 * What an offer earns: sale price minus purchase cost in euros. `percent` is the share of the
 * sale price, payment fees not deducted.
 */
export function offerMargin(
  costEur: number,
  priceCents: number,
): { marginCents: number; percent: number } {
  const marginCents = priceCents - Math.round(costEur * 100);
  return {
    marginCents,
    percent: priceCents > 0 ? Math.round((marginCents / priceCents) * 100) : 0,
  };
}

export type ExternalLinkResult = { ok: true; url: string } | { ok: false; error: string };

/** Checks an address the owner stores for a menu link: a full https address without sign-in data. */
export function parseExternalLink(input: string): ExternalLinkResult {
  const text = input.trim();
  if (text.length === 0) return { ok: false, error: "Bitte gib eine Adresse ein." };
  if (text.length > 500) return { ok: false, error: "Die Adresse ist zu lang." };
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    return { ok: false, error: "Das ist keine vollständige Adresse (https://…)." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Die Adresse muss mit https:// beginnen." };
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return { ok: false, error: "Die Adresse darf keine Zugangsdaten enthalten." };
  }
  return { ok: true, url: parsed.toString() };
}

export type OrderDeleteCheck = { allowed: true; warning: string } | { allowed: false; reason: string };

/** Whether the owner may delete an order, and what is lost with it. The number itself is never touched. */
export function checkOrderDelete(order: {
  paymentStatus: string;
  fulfillmentStatus: string;
  hasNumber: boolean;
}): OrderDeleteCheck {
  if (order.fulfillmentStatus === "provisioning") {
    return { allowed: false, reason: "Für diese Bestellung wird gerade eine Nummer gekauft. Bitte warte, bis das abgeschlossen ist." };
  }
  if (order.hasNumber) {
    return { allowed: true, warning: "Der private Link des Käufers funktioniert danach nicht mehr. Die Nummer selbst bleibt bestehen und steht weiter unter „Meine Nummern“, dort ohne Käufer." };
  }
  if (order.paymentStatus === "paid") {
    return { allowed: true, warning: "Diese Bestellung ist bezahlt, aber es wurde noch keine Nummer bereitgestellt. Nach dem Löschen kannst du sie nicht mehr bereitstellen." };
  }
  if (order.paymentStatus === "pending") {
    return { allowed: true, warning: "Die Zahlung ist noch offen. Bezahlt der Käufer danach doch noch, gibt es keine Bestellung mehr dazu und er erhält keine Nummer." };
  }
  return { allowed: true, warning: "Die Bestellung wird endgültig entfernt." };
}

/** Longest internal note the owner may keep on an order; the database enforces the same limit. */
export const ORDER_NOTE_MAX = 2000;
