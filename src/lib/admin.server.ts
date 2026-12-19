// Owner-only management logic. Every caller has passed requireSupabaseAuth; assertAdmin checks the role.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { FIRSTY_TOPUP_URL } from "./esim-rules";
import { loadUsdToEurRate } from "./exchange-rate.server";
import { retryPaidOrder } from "./fulfillment.server";
import {
  checkCancelWindow,
  DURATIONS,
  mailNameProblem,
  MIN_PRICE_CENTS,
  NUMBER_TYPES,
  suggestSalePriceCents,
} from "./sms-rules";
import {
  buyNumber,
  cancelNumber,
  deletePrivateEmail,
  claimPrivateEmail,
  describeProviderError,
  getAccount,
  getNumberSms,
  getPrivateEmail,
  getPrivateEmailBody,
  listPrivateEmails,
  TempNumberError,
  listNumbers,
  listPricing,
  renewNumber,
  type CountryPricing,
} from "./temp-number.server";
import { generateAccessToken, hashAccessToken } from "./tokens.server";

type UserClient = SupabaseClient<Database>;

export type ActionResult<T extends object = object> =
  ({ ok: true } & T) | { ok: false; error: string };

export async function assertAdmin(supabase: UserClient, userId: string): Promise<void> {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Forbidden: admin role required");
}

const SERVICE_VERIFY_KEY = "service_verify";

export interface AdminOffer {
  id: string;
  countryCode: string;
  countryName: string;
  numberType: string;
  duration: string;
  costUsd: number;
  priceCents: number;
  currency: string;
  active: boolean;
}

export interface AdminOrder {
  id: string;
  createdAt: string;
  buyerEmail: string;
  /** Owner-only free text; never sent to the buyer. */
  note: string | null;
  countryName: string;
  numberType: string;
  duration: string;
  priceCents: number;
  currency: string;
  environment: string;
  paymentProvider: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  phoneNumber: string | null;
  providerNumberId: number | null;
  numberExpiresAt: string | null;
  chargedUsd: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  accessRevoked: boolean;
}

export interface AdminNumber {
  id: number;
  phoneNumber: string;
  countryCode: string | null;
  countryName: string;
  numberType: string;
  status: string;
  purchasedAt: string;
  expiresAt: string;
  orderId: string | null;
  buyerEmail: string | null;
}

/** One supplier's prepaid balance. `amountUsd` is null when the supplier offers no balance read. */
export interface ProviderBalance {
  key: "temp-number" | "t7proxy" | "firsty" | "legacy-esim";
  label: string;
  product: string;
  amountUsd: number | null;
  error: string | null;
  note: string | null;
  topUpUrl: string | null;
}

/** Paid shop revenue this calendar month per product, in euro cents (number orders without test payments). */
export interface MonthSales {
  sms: { cents: number; count: number };
  esim: { cents: number; count: number };
  alias: { cents: number; count: number };
  proxy: { cents: number; count: number };
}

export interface AdminDashboard {
  providerBalances: ProviderBalance[];
  monthSales: MonthSales;
  balance: { amount: number; currency: string } | null;
  balanceError: string | null;
  numbers: AdminNumber[];
  numbersError: string | null;
  orders: AdminOrder[];
  offers: AdminOffer[];
  /** Address of Temp Number's Service Verify page, when the owner stored one. */
  serviceVerifyUrl: string | null;
  /** Euros per dollar today, for showing provider amounts in euros; null when unknown. */
  usdToEur: number | null;
}

export async function loadDashboard(supabase: UserClient): Promise<AdminDashboard> {
  const [offersResult, ordersResult, balanceResult, numbersResult, linkResult, usdToEur] =
    await Promise.all([
    supabase.from("offers").select("*").order("country_name").order("price_cents"),
    supabase
      .from("orders")
      .select(
        "id, created_at, buyer_email, country_name, number_type, duration, price_cents, currency, environment, payment_provider, payment_status, fulfillment_status, phone_number, provider_number_id, number_expires_at, charged_usd, error_code, error_message, access_revoked_at, admin_note",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    getAccount().then(
      (value) => ({ value, error: null }),
      (error: unknown) => ({ value: null, error: describeProviderError(error) }),
    ),
    listNumbers().then(
      (value) => ({ value, error: null }),
      (error: unknown) => ({ value: null, error: describeProviderError(error) }),
    ),
    supabase.from("admin_links").select("url").eq("key", SERVICE_VERIFY_KEY).maybeSingle(),
    loadUsdToEurRate(),
  ]);
  const [t7Balance, monthSales] = await Promise.all([loadT7Balance(), loadMonthSales(supabase)]);
  if (offersResult.error) throw new Error(`Could not load offers: ${offersResult.error.message}`);
  if (ordersResult.error) throw new Error(`Could not load orders: ${ordersResult.error.message}`);

  const orders: AdminOrder[] = (ordersResult.data ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    buyerEmail: row.buyer_email,
    note: row.admin_note,
    countryName: row.country_name,
    numberType: row.number_type,
    duration: row.duration,
    priceCents: row.price_cents,
    currency: row.currency,
    environment: row.environment,
    paymentProvider: row.payment_provider,
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    phoneNumber: row.phone_number,
    providerNumberId: row.provider_number_id,
    numberExpiresAt: row.number_expires_at,
    chargedUsd: row.charged_usd,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    accessRevoked: row.access_revoked_at != null,
  }));
  const orderByNumber = new Map(
    orders.filter((o) => o.providerNumberId != null).map((o) => [o.providerNumberId, o]),
  );

  const providerBalances: ProviderBalance[] = [
    {
      key: "temp-number",
      label: "Temp Number",
      product: "SMS-Nummern",
      amountUsd: balanceResult.value?.balance ?? null,
      error: balanceResult.error,
      note: null,
      topUpUrl: "https://temp-number.com/Dashboard",
    },
    ...(t7Balance ? [t7Balance] : []),
    {
      key: "firsty",
      label: "Firsty",
      product: "eSIM",
      amountUsd: null,
      error: null,
      note: "Firsty zeigt das Guthaben nur im Partnerportal.",
      topUpUrl: FIRSTY_TOPUP_URL,
    },
  ];

  return {
    providerBalances,
    monthSales,
    balance: balanceResult.value
      ? { amount: balanceResult.value.balance, currency: balanceResult.value.currency }
      : null,
    balanceError: balanceResult.error,
    numbers: (numbersResult.value ?? []).map((number) => {
      const order = orderByNumber.get(number.id);
      return {
        id: number.id,
        phoneNumber: number.phone_number,
        countryCode: number.country_code ?? null,
        countryName: number.country_name,
        numberType: number.number_type,
        status: number.status,
        purchasedAt: number.purchase_date,
        expiresAt: number.expire_date,
        orderId: order?.id ?? null,
        buyerEmail: order?.buyerEmail ?? null,
      };
    }),
    numbersError: numbersResult.error,
    serviceVerifyUrl: linkResult.data?.url ?? null,
    usdToEur,
    orders,
    offers: (offersResult.data ?? []).map((row) => ({
      id: row.id,
      countryCode: row.country_code,
      countryName: row.country_name,
      numberType: row.number_type,
      duration: row.duration,
      costUsd: Number(row.cost_usd),
      priceCents: row.price_cents,
      currency: row.currency,
      active: row.active,
    })),
  };
}

export async function loadProviderPricing(): Promise<
  { ok: true; pricing: CountryPricing[] } | { ok: false; error: string }
> {
  try {
    return { ok: true, pricing: await listPricing() };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

export async function saveOffer(
  supabase: UserClient,
  input: { countryCode: string; numberType: string; duration: string; priceCents: number },
): Promise<ActionResult> {
  if (input.priceCents < MIN_PRICE_CENTS) {
    return { ok: false, error: "Der Verkaufspreis muss mindestens 0,50 € betragen." };
  }
  let pricing: CountryPricing[];
  try {
    pricing = await listPricing();
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
  // Country name and purchase cost come from the provider's live price list, not from the browser.
  const country = pricing.find((entry) => entry.country_code === input.countryCode);
  const pack = country?.packages.find(
    (entry) => entry.number_type === input.numberType && entry.duration === input.duration,
  );
  if (!country || !pack) {
    return { ok: false, error: "Temp Number bietet diese Kombination nicht mehr an." };
  }

  const { error } = await supabase.from("offers").upsert(
    {
      country_code: country.country_code,
      country_name: country.country_name,
      number_type: pack.number_type,
      duration: pack.duration,
      duration_label: pack.duration_label,
      cost_usd: pack.price,
      price_cents: input.priceCents,
      currency: "eur",
      active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "country_code,number_type,duration" },
  );
  if (error) {
    console.error("[admin] could not save offer", error);
    return { ok: false, error: "Das Angebot konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

/**
 * Puts every package of the provider's live price list into the shop.
 * New packages get a suggested sale price; existing offers keep theirs unless the owner asks to recalculate.
 */
export async function importAllOffers(
  supabase: UserClient,
  input: { markupPercent: number; overwritePrices: boolean },
): Promise<ActionResult<{ added: number; updated: number }>> {
  let pricing: CountryPricing[];
  try {
    pricing = await listPricing();
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
  const existingResult = await supabase
    .from("offers")
    .select("country_code, number_type, duration, price_cents, active");
  if (existingResult.error) {
    console.error("[admin] could not read offers", existingResult.error);
    return { ok: false, error: "Die Angebote konnten nicht gelesen werden." };
  }
  const existing = new Map(
    (existingResult.data ?? []).map((row) => [
      `${row.country_code}|${row.number_type}|${row.duration}`,
      row,
    ]),
  );

  const durations: readonly string[] = DURATIONS;
  const numberTypes: readonly string[] = NUMBER_TYPES;
  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;
  const rows = pricing.flatMap((country) =>
    country.packages
      .filter(
        (pack) =>
          durations.includes(pack.duration) &&
          numberTypes.includes(pack.number_type) &&
          Number.isFinite(Number(pack.price)) &&
          Number(pack.price) > 0,
      )
      .map((pack) => {
        const current = existing.get(
          `${country.country_code}|${pack.number_type}|${pack.duration}`,
        );
        if (current) updated += 1;
        else added += 1;
        return {
          country_code: country.country_code,
          country_name: country.country_name,
          number_type: pack.number_type,
          duration: pack.duration,
          duration_label: pack.duration_label,
          cost_usd: Number(pack.price),
          price_cents:
            current && !input.overwritePrices
              ? current.price_cents
              : suggestSalePriceCents(Number(pack.price), input.markupPercent),
          currency: "eur",
          active: current ? current.active : true,
          updated_at: now,
        };
      }),
  );
  if (rows.length === 0) {
    return { ok: false, error: "Temp Number hat gerade keine Pakete in der Preisliste." };
  }
  const { error } = await supabase
    .from("offers")
    .upsert(rows, { onConflict: "country_code,number_type,duration" });
  if (error) {
    console.error("[admin] could not import offers", error);
    return { ok: false, error: "Die Angebote konnten nicht gespeichert werden." };
  }
  return { ok: true, added, updated };
}

export async function setOfferActive(
  supabase: UserClient,
  input: { offerId: string; active: boolean },
): Promise<ActionResult> {
  const { error } = await supabase
    .from("offers")
    .update({ active: input.active, updated_at: new Date().toISOString() })
    .eq("id", input.offerId);
  if (error) return { ok: false, error: "Das Angebot konnte nicht geändert werden." };
  return { ok: true };
}

export async function setOfferPrice(
  supabase: UserClient,
  input: { offerId: string; priceCents: number },
): Promise<ActionResult> {
  if (input.priceCents < MIN_PRICE_CENTS) {
    return { ok: false, error: "Der Verkaufspreis muss mindestens 0,50 € betragen." };
  }
  const { data, error } = await supabase
    .from("offers")
    .update({ price_cents: input.priceCents, updated_at: new Date().toISOString() })
    .eq("id", input.offerId)
    .select("id");
  if (error || !data?.length) {
    return { ok: false, error: "Der Preis konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

export async function deleteOffer(supabase: UserClient, offerId: string): Promise<ActionResult> {
  const { error } = await supabase.from("offers").delete().eq("id", offerId);
  if (error) return { ok: false, error: "Das Angebot konnte nicht gelöscht werden." };
  return { ok: true };
}

export async function retryOrder(input: {
  orderId: string;
  confirmRealPurchase: boolean;
}): Promise<ActionResult> {
  if (!input.confirmRealPurchase) {
    return { ok: false, error: "Bitte bestätige, dass eine echte Nummer gekauft werden soll." };
  }
  const outcome = await retryPaidOrder(input.orderId);
  if (outcome === "not_eligible") {
    return {
      ok: false,
      error: "Diese Bestellung ist nicht bezahlt oder wird gerade bereitgestellt.",
    };
  }
  const { data } = await supabaseAdmin
    .from("orders")
    .select("fulfillment_status, error_message")
    .eq("id", input.orderId)
    .maybeSingle();
  if (data?.fulfillment_status === "ready") return { ok: true };
  return { ok: false, error: data?.error_message ?? "Die Bereitstellung ist fehlgeschlagen." };
}

export async function renewOrderNumber(input: {
  numberId: number;
  renewPackage: string;
  actionId: string;
}): Promise<ActionResult<{ expiresAt: string; chargedUsd: number | null }>> {
  try {
    const { number, charged } = await renewNumber({
      numberId: input.numberId,
      renewPackage: input.renewPackage,
      idempotencyKey: input.actionId,
    });
    await supabaseAdmin
      .from("orders")
      .update({ number_expires_at: number.expire_date, updated_at: new Date().toISOString() })
      .eq("provider_number_id", input.numberId);
    return { ok: true, expiresAt: number.expire_date, chargedUsd: charged };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

const CANCEL_REASONS: Record<string, string> = {
  not_active: "Die Nummer ist nicht mehr aktiv.",
  has_sms: "Die Nummer hat bereits SMS empfangen und kann nicht mehr erstattet werden.",
  too_early: "Eine Stornierung ist erst 15 Minuten nach dem Kauf möglich.",
  too_late: "Die Stornierung war nur bis 120 Minuten nach dem Kauf möglich.",
};

export async function cancelOrderNumber(input: {
  numberId: number;
  actionId: string;
}): Promise<ActionResult<{ refundedUsd: number | null }>> {
  try {
    const { number, messages } = await getNumberSms(input.numberId);
    const check = checkCancelWindow({
      purchasedAt: new Date(number.purchase_date),
      now: new Date(),
      status: number.status,
      smsCount: messages.length,
    });
    if (!check.allowed) {
      return { ok: false, error: CANCEL_REASONS[check.reason] ?? "Stornierung nicht möglich." };
    }
    const { refunded } = await cancelNumber({
      numberId: input.numberId,
      idempotencyKey: input.actionId,
    });
    await supabaseAdmin
      .from("orders")
      .update({ fulfillment_status: "cancelled", updated_at: new Date().toISOString() })
      .eq("provider_number_id", input.numberId);
    return { ok: true, refundedUsd: refunded };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

export async function reissueLink(orderId: string): Promise<ActionResult<{ token: string }>> {
  const token = generateAccessToken();
  const { data, error } = await supabaseAdmin
    .from("orders")
    .update({
      access_token_hash: await hashAccessToken(token),
      access_revoked_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Der Link konnte nicht erneuert werden." };
  return { ok: true, token };
}

export async function revokeLink(orderId: string): Promise<ActionResult> {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .update({ access_revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Der Link konnte nicht gesperrt werden." };
  return { ok: true };
}

/** Corrects the buyer's e-mail address and the owner's note; nothing else about a placed order is editable. */
export async function setOrderDetails(orderId: string, email: string, note: string | null): Promise<ActionResult> {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .update({ buyer_email: email, admin_note: note, updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
  return { ok: true };
}

/** Removes an order for good. The condition keeps an order whose number is being bought right now. */
export async function deleteOrder(orderId: string): Promise<ActionResult> {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .delete()
    .eq("id", orderId)
    .neq("fulfillment_status", "provisioning")
    .select("id");
  if (error) {
    console.error("[admin] could not delete order", orderId, error);
    return { ok: false, error: "Die Bestellung konnte nicht gelöscht werden." };
  }
  if (!data?.length) {
    return { ok: false, error: "Die Bestellung wird gerade bereitgestellt oder existiert nicht mehr." };
  }
  return { ok: true };
}

export interface AdminSms {
  id: number;
  from: string;
  body: string;
  receivedAt: string;
}

export type InboxResult = { ok: true; messages: AdminSms[] } | { ok: false; error: string };

/** The owner's view of one number's inbox, read live from the provider and never stored. */
export async function loadNumberInbox(numberId: number): Promise<InboxResult> {
  try {
    const { messages } = await getNumberSms(numberId);
    return {
      ok: true,
      messages: messages
        .map((message) => ({
          id: message.id,
          from: String(message.from ?? ""),
          body: String(message.body ?? ""),
          receivedAt: String(message.received_at ?? ""),
        }))
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

export interface AdminMailbox {
  address: string | null;
  unreadCount: number;
  /** True when the number has no address yet and can get one for free. */
  eligible: boolean;
  suggestions: string[];
}

export type MailboxResult = { ok: true; mailbox: AdminMailbox } | { ok: false; error: string };

function toMailbox(data: {
  address: string | null;
  unread_count: number;
  eligible: boolean;
  suggestions: string[];
}): AdminMailbox {
  return {
    address: data.address ? String(data.address) : null,
    unreadCount: Number(data.unread_count ?? 0),
    eligible: Boolean(data.eligible),
    suggestions: (data.suggestions ?? []).map(String).slice(0, 4),
  };
}

/** The free mailbox that belongs to one number, or whether it can still get one. */
export async function loadMailbox(numberId: number): Promise<MailboxResult> {
  try {
    return { ok: true, mailbox: toMailbox(await getPrivateEmail(numberId)) };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

const CLAIM_REFUSALS: Record<string, string> = {
  too_short: "Der Name ist zu kurz (mindestens 3 Zeichen).",
  too_long: "Der Name ist zu lang (höchstens 64 Zeichen).",
  invalid: "Der Name enthält Zeichen, die nicht erlaubt sind.",
  reserved: "Dieser Name ist reserviert. Bitte wähle einen anderen.",
  taken: "Dieser Name ist schon vergeben. Bitte wähle einen anderen.",
};

export async function claimMailbox(input: {
  numberId: number;
  localPart: string;
}): Promise<MailboxResult> {
  const problem = mailNameProblem(input.localPart);
  if (problem) return { ok: false, error: problem };
  try {
    return { ok: true, mailbox: toMailbox(await claimPrivateEmail(input)) };
  } catch (error) {
    if (error instanceof TempNumberError && error.status === 422) {
      const reason = (error.details as { reason?: unknown } | null | undefined)?.reason;
      const known = typeof reason === "string" ? CLAIM_REFUSALS[reason] : undefined;
      return {
        ok: false,
        error:
          known ??
          "Die Adresse konnte nicht gesichert werden. Die Nummer muss aktiv sein und darf noch kein Postfach haben.",
      };
    }
    return { ok: false, error: describeProviderError(error) };
  }
}

export interface AdminMail {
  id: number;
  fromEmail: string;
  fromName: string;
  subject: string;
  preview: string;
  attachmentCount: number;
  isRead: boolean;
  receivedAt: string;
}

export type MailListResult =
  { ok: true; emails: AdminMail[]; unreadCount: number } | { ok: false; error: string };

/** E-mails of one mailbox, read live from the provider and never stored. */
export async function loadMailList(numberId: number): Promise<MailListResult> {
  try {
    const { emails, unreadCount } = await listPrivateEmails(numberId);
    return {
      ok: true,
      unreadCount,
      emails: emails.map((email) => ({
        id: email.id,
        fromEmail: String(email.from_email ?? ""),
        fromName: String(email.from_name ?? ""),
        subject: String(email.subject ?? ""),
        preview: String(email.preview ?? ""),
        attachmentCount: Number(email.attachment_count ?? 0),
        isRead: Boolean(email.is_read),
        receivedAt: String(email.received_at ?? ""),
      })),
    };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

export interface AdminMailBody {
  subject: string;
  fromEmail: string;
  fromName: string;
  receivedAt: string;
  html: string;
  text: string;
  attachments: { filename: string; sizeBytes: number }[];
}

export type MailBodyResult = { ok: true; mail: AdminMailBody } | { ok: false; error: string };

/** One full e-mail. The provider marks it as read when it is opened. */
export async function loadMailBody(input: {
  numberId: number;
  messageId: number;
}): Promise<MailBodyResult> {
  try {
    const mail = await getPrivateEmailBody(input);
    return {
      ok: true,
      mail: {
        subject: String(mail.subject ?? ""),
        fromEmail: String(mail.from_email ?? ""),
        fromName: String(mail.from_name ?? ""),
        receivedAt: String(mail.received_at ?? ""),
        html: String(mail.html ?? ""),
        text: String(mail.text ?? ""),
        attachments: (mail.attachments ?? []).map((file) => ({
          filename: String(file.filename ?? "Anhang"),
          sizeBytes: Number(file.size_bytes ?? 0),
        })),
      },
    };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

export async function deleteMail(input: {
  numberId: number;
  messageId: number;
}): Promise<ActionResult> {
  try {
    await deletePrivateEmail(input);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describeProviderError(error) };
  }
}

/**
 * The owner buys a number for himself, outside any shop order. The price he confirmed is checked
 * against the live price list first, and `actionId` is the provider idempotency key.
 */
export async function buyOwnerNumber(input: {
  countryCode: string;
  numberType: string;
  duration: string;
  expectedPriceUsd: number;
  actionId: string;
}): Promise<ActionResult<{ phoneNumber: string; chargedUsd: number | null }>> {
  try {
    const pricing = await listPricing();
    const pack = pricing
      .find((entry) => entry.country_code === input.countryCode)
      ?.packages.find(
        (entry) => entry.number_type === input.numberType && entry.duration === input.duration,
      );
    if (!pack) return { ok: false, error: "Temp Number bietet diese Kombination nicht mehr an." };
    if (Math.round(Number(pack.price) * 100) !== Math.round(input.expectedPriceUsd * 100)) {
      return {
        ok: false,
        error: "Der Preis hat sich gerade geändert. Bitte prüfe ihn und bestätige erneut.",
      };
    }
    const { number, charged } = await buyNumber({
      countryCode: input.countryCode,
      duration: input.duration,
      numberType: input.numberType,
      idempotencyKey: input.actionId,
    });
    return { ok: true, phoneNumber: number.phone_number, chargedUsd: charged };
  } catch (error) {
    if (error instanceof TempNumberError && !error.definitive) {
      return {
        ok: false,
        error:
          "Unklar, ob der Kauf geklappt hat. Sieh unter „Meine Nummern“ nach, bevor du es noch einmal versuchst.",
      };
    }
    return { ok: false, error: describeProviderError(error) };
  }
}

/** Stores the address the "Service Verify" menu entry opens; null removes it. */
export async function setServiceVerifyLink(
  supabase: UserClient,
  url: string | null,
): Promise<ActionResult> {
  const { error } =
    url === null
      ? await supabase.from("admin_links").delete().eq("key", SERVICE_VERIFY_KEY)
      : await supabase
          .from("admin_links")
          .upsert({ key: SERVICE_VERIFY_KEY, url, updated_at: new Date().toISOString() });
  if (error) {
    console.error("[admin] could not store the service verify link", error);
    return { ok: false, error: "Der Link konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

async function loadT7Balance(): Promise<ProviderBalance | null> {
  const { t7, t7ErrorMessage, t7proxyConfigured } = await import("./t7proxy.server");
  if (!t7proxyConfigured()) return null;
  const base = { key: "t7proxy" as const, label: "T7Proxy", product: "Proxys", note: null, topUpUrl: "https://t7proxy.com/dashboard/wallet" };
  try {
    const account = await t7.account();
    return { ...base, amountUsd: account.balance_usd, error: null, topUpUrl: account.top_up_url || base.topUpUrl };
  } catch (error) {
    return { ...base, amountUsd: null, error: t7ErrorMessage(error) };
  }
}

/** Sums paid sales of this calendar month (Berlin time is close enough for a dashboard figure). */
async function loadMonthSales(supabase: UserClient): Promise<MonthSales> {
  const now = new Date();
  const since = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const empty = { cents: 0, count: 0 };
  const sum = (rows: { price_cents: number }[] | null) => ({
    cents: (rows ?? []).reduce((total, row) => total + row.price_cents, 0),
    count: rows?.length ?? 0,
  });
  const untyped = supabase as unknown as SupabaseClient;
  const [sms, esim, alias, proxy] = await Promise.all([
    supabase.from("orders").select("price_cents").eq("payment_status", "paid").eq("environment", "live").gte("created_at", since),
    supabase.from("esim_orders").select("price_cents").eq("payment_status", "paid").gte("created_at", since),
    supabase.from("alias_orders").select("price_cents").eq("payment_status", "paid").gte("created_at", since),
    untyped.from("proxy_orders").select("price_cents").eq("payment_status", "paid").gte("created_at", since),
  ]);
  return {
    sms: sms.error ? empty : sum(sms.data),
    esim: esim.error ? empty : sum(esim.data),
    alias: alias.error ? empty : sum(alias.data),
    // The proxy table exists only in the self-hosted database.
    proxy: proxy.error ? empty : sum(proxy.data as { price_cents: number }[] | null),
  };
}
