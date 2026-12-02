// Temp Number REST API through the Lovable connector gateway. Server only.

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_temp_number";

export class TempNumberError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly retryAfterSeconds: number | null;
  readonly details: unknown;

  constructor(input: {
    status: number;
    code: string | null;
    message: string;
    retryAfterSeconds?: number | null;
    details?: unknown;
  }) {
    super(input.message);
    this.name = "TempNumberError";
    this.status = input.status;
    this.code = input.code;
    this.retryAfterSeconds = input.retryAfterSeconds ?? null;
    this.details = input.details;
  }

  /** True when the provider clearly refused and charged nothing; false when the outcome is unknown. */
  get definitive(): boolean {
    if (this.code === "purchases_paused") return true;
    return this.status >= 400 && this.status < 500 && this.status !== 409 && this.status !== 429;
  }
}

export interface TempNumber {
  id: number;
  phone_number: string;
  country_code: string | null;
  country_name: string;
  number_type: string;
  status: string;
  purchase_date: string;
  expire_date: string;
}

export interface TempSms {
  id: number;
  from: string;
  body: string;
  received_at: string;
}

export interface PricingPackage {
  number_type: string;
  duration: string;
  duration_label: string;
  price: number;
  original_price: number | null;
}

export interface CountryPricing {
  country_code: string;
  country_name: string;
  packages: PricingPackage[];
}

interface MoneyMeta {
  charged?: number;
  refunded?: number;
  currency?: string;
  wallet_balance_after?: number;
}

interface CallOptions {
  method?: "GET" | "POST" | "DELETE";
  query?: Record<string, string>;
  body?: Record<string, unknown>;
  idempotencyKey?: string;
  timeoutMs?: number;
}

async function call<T>(path: string, options: CallOptions = {}): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_TEMP_NUMBER_API_KEY"];
  if (!lovableKey || !connectionKey) {
    throw new TempNumberError({
      status: 0,
      code: "not_configured",
      message: "Temp Number connection is not configured",
    });
  }

  const url = new URL(GATEWAY_URL + path);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    url.searchParams.set(key, value);
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
    Accept: "application/json",
  };
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
    });
  } catch (error) {
    console.error(`[temp-number] ${path} network failure`, error);
    throw new TempNumberError({ status: 0, code: "network", message: "Temp Number unreachable" });
  }

  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!response.ok) {
    const payload = (json ?? {}) as {
      message?: string;
      error?: string;
      code?: string;
      details?: unknown;
      errors?: unknown;
    };
    const retryAfter = Number(response.headers.get("retry-after"));
    console.error(`[temp-number] ${path} failed [${response.status}]: ${text.slice(0, 500)}`);
    throw new TempNumberError({
      status: response.status,
      code: payload.code ?? null,
      message:
        payload.message ?? payload.error ?? `Temp Number request failed (${response.status})`,
      retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
      details: payload.details ?? payload.errors,
    });
  }

  return json as T;
}

export async function getAccount(): Promise<{ balance: number; currency: string }> {
  const result = await call<{ balance: number; currency: string }>("/account");
  return { balance: Number(result.balance), currency: String(result.currency ?? "USD") };
}

export async function listPricing(): Promise<CountryPricing[]> {
  const result = await call<{ data: CountryPricing[] }>("/pricing");
  return result.data ?? [];
}

export async function getInventory(input: {
  countryCode: string;
  duration: string;
  numberType: string;
}): Promise<{ available: boolean; stock: number | null; status: string }> {
  const result = await call<{
    data: { available: boolean; stock: number | null; status: string };
  }>("/inventory", {
    query: {
      country_code: input.countryCode,
      duration: input.duration,
      number_type: input.numberType,
    },
  });
  return {
    available: Boolean(result.data.available),
    stock: result.data.stock ?? null,
    status: String(result.data.status ?? ""),
  };
}

export async function listNumbers(): Promise<TempNumber[]> {
  const result = await call<{ data: TempNumber[] }>("/numbers", { query: { status: "all" } });
  return result.data ?? [];
}

export async function buyNumber(input: {
  countryCode: string;
  duration: string;
  numberType: string;
  idempotencyKey: string;
}): Promise<{ number: TempNumber; charged: number | null }> {
  const result = await call<{ data: TempNumber; meta?: MoneyMeta }>("/numbers/buy", {
    method: "POST",
    body: {
      country_code: input.countryCode,
      duration: input.duration,
      number_type: input.numberType,
    },
    idempotencyKey: input.idempotencyKey,
    timeoutMs: 45_000,
  });
  return { number: result.data, charged: result.meta?.charged ?? null };
}

export async function renewNumber(input: {
  numberId: number;
  renewPackage: string;
  idempotencyKey: string;
}): Promise<{ number: TempNumber; charged: number | null }> {
  const result = await call<{ data: TempNumber; meta?: MoneyMeta }>(
    `/numbers/${input.numberId}/renew`,
    {
      method: "POST",
      body: { package: input.renewPackage },
      idempotencyKey: input.idempotencyKey,
      timeoutMs: 45_000,
    },
  );
  return { number: result.data, charged: result.meta?.charged ?? null };
}

export async function cancelNumber(input: {
  numberId: number;
  idempotencyKey: string;
}): Promise<{ number: TempNumber; refunded: number | null }> {
  const result = await call<{ data: TempNumber; meta?: MoneyMeta }>(
    `/numbers/${input.numberId}/cancel`,
    { method: "POST", idempotencyKey: input.idempotencyKey, timeoutMs: 45_000 },
  );
  return { number: result.data, refunded: result.meta?.refunded ?? null };
}

export async function getNumberSms(
  numberId: number,
): Promise<{ number: TempNumber; messages: TempSms[] }> {
  const result = await call<{ data: { number: TempNumber; messages: TempSms[] } }>(
    `/numbers/${numberId}/sms`,
  );
  return { number: result.data.number, messages: result.data.messages ?? [] };
}

/** Plain German text for the owner or a buyer; provider internals stay in the server log. */
export function describeProviderError(error: unknown): string {
  if (!(error instanceof TempNumberError)) return "Unerwarteter Fehler beim Anbieter.";
  switch (error.code) {
    case "insufficient_funds":
      return "Das Guthaben bei Temp Number reicht nicht aus.";
    case "out_of_stock":
      return "Für diese Auswahl ist gerade keine Nummer verfügbar.";
    case "invalid_duration":
      return "Diese Laufzeit wird für das Land und den Nummerntyp nicht mehr angeboten.";
    case "kyc_required":
      return "Temp Number verlangt zuerst eine Identitätsprüfung des Kontos.";
    case "purchases_paused":
      return "Temp Number hat neue Käufe vorübergehend pausiert.";
    case "email_unverified":
      return "Die E-Mail-Adresse des Temp-Number-Kontos ist noch nicht bestätigt.";
    case "account_suspended":
      return "Das Temp-Number-Konto ist gesperrt.";
    case "not_configured":
      return "Die Verbindung zu Temp Number ist nicht eingerichtet.";
    case "network":
      return "Temp Number ist gerade nicht erreichbar.";
    case "private_email_closed":
      return "Das Postfach ist geschlossen, weil die Nummer storniert oder erstattet wurde.";
    default:
      break;
  }
  if (error.status === 401) return "Der Zugang zu Temp Number wurde abgelehnt.";
  if (error.status === 404)
    return "Die Nummer oder das Angebot wurde bei Temp Number nicht gefunden.";
  if (error.status === 429) return "Zu viele Anfragen – bitte kurz warten.";
  if (error.status === 422) return "Temp Number hat die Anfrage abgelehnt.";
  if (error.status >= 500) return "Temp Number meldet eine Störung.";
  return "Die Anfrage an Temp Number ist fehlgeschlagen.";
}

export interface PrivateEmail {
  address: string | null;
  status: string;
  unread_count: number;
  eligible: boolean;
  suggestions: string[];
}

export interface PrivateEmailSummary {
  id: number;
  from_email: string;
  from_name: string | null;
  subject: string | null;
  preview: string | null;
  attachment_count: number;
  is_read: boolean;
  received_at: string;
}

export interface PrivateEmailBody {
  id: number;
  subject: string | null;
  from_email: string;
  from_name: string | null;
  received_at: string;
  html: string | null;
  text: string | null;
  attachments?: { index: number; filename: string; content_type: string; size_bytes: number }[];
}

export async function getPrivateEmail(numberId: number): Promise<PrivateEmail> {
  const result = await call<{ data: PrivateEmail }>(`/numbers/${numberId}/private-email`);
  return result.data;
}

export async function claimPrivateEmail(input: {
  numberId: number;
  localPart: string;
}): Promise<PrivateEmail> {
  const result = await call<{ data: PrivateEmail }>(`/numbers/${input.numberId}/private-email`, {
    method: "POST",
    body: { local_part: input.localPart },
    timeoutMs: 45_000,
  });
  return result.data;
}

export async function listPrivateEmails(
  numberId: number,
): Promise<{ emails: PrivateEmailSummary[]; unreadCount: number }> {
  const result = await call<{ data: PrivateEmailSummary[]; unread_count?: number }>(
    `/numbers/${numberId}/private-email/inbox`,
    { query: { page: "1", per_page: "50" } },
  );
  return { emails: result.data ?? [], unreadCount: Number(result.unread_count ?? 0) };
}

export async function getPrivateEmailBody(input: {
  numberId: number;
  messageId: number;
}): Promise<PrivateEmailBody> {
  const result = await call<{ data: PrivateEmailBody }>(
    `/numbers/${input.numberId}/private-email/inbox/${input.messageId}/body`,
  );
  return result.data;
}

export async function deletePrivateEmail(input: {
  numberId: number;
  messageId: number;
}): Promise<void> {
  await call<unknown>(`/numbers/${input.numberId}/private-email/inbox/${input.messageId}`, {
    method: "DELETE",
  });
}
