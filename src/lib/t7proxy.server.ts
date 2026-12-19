// T7Proxy REST API v1 (https://t7proxy.com/docs/api). Server only: the key may spend the owner's wallet.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { loadUsdToEurRate } from "@/lib/exchange-rate.server";

type Client = SupabaseClient<Database>;

const DEFAULT_BASE = "https://t7proxy.com/api/v1";

export const PROXY_TYPES = ["ipv4", "isp", "mobile", "ipv6", "resident"] as const;
export type ProxyType = (typeof PROXY_TYPES)[number];

export class T7ProxyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "T7ProxyError";
  }
}

export function t7proxyConfigured(): boolean {
  return Boolean(process.env["T7PROXY_API_KEY"]);
}

async function call<T>(
  path: string,
  init: { method?: string; body?: unknown; requestKey?: string; text?: boolean } = {},
): Promise<T> {
  const key = process.env["T7PROXY_API_KEY"];
  if (!key)
    throw new T7ProxyError(
      "T7Proxy ist noch nicht verbunden (T7PROXY_API_KEY fehlt).",
      0,
      "not_configured",
    );
  const base = (process.env["T7PROXY_API_URL"] || DEFAULT_BASE).replace(/\/+$/, "");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
  };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.requestKey) headers["Idempotency-Key"] = init.requestKey;
  const response = await fetch(`${base}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? null : JSON.stringify(init.body),
    signal: AbortSignal.timeout(60_000),
  });
  if (init.text && response.ok) return (await response.text()) as T;
  const json = (await response.json().catch(() => null)) as {
    data?: T;
    error?: { code?: string; message?: string };
  } | null;
  if (!response.ok || !json || json.data === undefined) {
    const code = json?.error?.code ?? "request_failed";
    const message = json?.error?.message ?? `T7Proxy antwortet mit ${response.status}.`;
    console.error(`[t7proxy] ${init.method ?? "GET"} ${path} failed [${response.status} ${code}]`);
    throw new T7ProxyError(message, response.status, code);
  }
  return json.data;
}

export interface T7Account {
  balance_usd: number;
  live_orders: number;
  live_proxies: number;
  processing_orders: number;
  key_can_buy: boolean;
  top_up_url: string;
}

export interface T7Plan {
  product_id: number;
  type: ProxyType;
  type_name: string;
  label: string;
  country_code: string | null;
  country_name: string | null;
  carrier: string | null;
  period_days: number | null;
  traffic_gb: number | null;
  price_usd: number;
  price_per: string;
  min_quantity: number;
  buyable: boolean;
  other_periods: number[] | null;
}

export interface T7Quote {
  plan: {
    product_id: number;
    type: ProxyType;
    label: string;
    price_usd: number;
    min_quantity: number;
    buyable: boolean;
  };
  quantity: number;
  period_days: number | null;
  discount_percent: number;
  account_discount_usd: number;
  total_usd: number;
  balance_usd: number;
  enough_balance: boolean;
  top_up_url: string;
}

export interface T7Proxy {
  proxy_id: number;
  host: string;
  http_port?: number;
  socks5_port?: number;
  login?: string;
  password?: string;
  http_url?: string;
  can_replace_ip?: boolean;
}

export interface T7Order {
  order_id: number;
  label: string;
  type: ProxyType;
  country_code?: string | null;
  quantity: number;
  status: "processing" | "active" | "expired" | "refunded" | "failed";
  live: boolean;
  paid_usd: number;
  auto_renew: boolean;
  renewable: boolean;
  renew_price_usd?: number;
  expires_at?: string;
  created_at: string;
  note?: string;
  proxies?: T7Proxy[];
}

export interface T7Transaction {
  id: number;
  type: "topup" | "purchase" | "refund" | "adjustment";
  description: string;
  amount_usd: number;
  balance_after_usd: number;
  at: string;
}

export const t7 = {
  account: () => call<T7Account>("/account"),
  plans: async (type?: ProxyType): Promise<T7Plan[]> => {
    const query = new URLSearchParams({ limit: "200" });
    if (type) query.set("type", type);
    return (await call<{ plans: T7Plan[] }>(`/plans?${query}`)).plans;
  },
  quote: (productId: number, quantity?: number, days?: number) => {
    const query = new URLSearchParams({ product_id: String(productId) });
    if (quantity) query.set("quantity", String(quantity));
    if (days) query.set("days", String(days));
    return call<T7Quote>(`/quote?${query}`);
  },
  orders: async (includeExpired: boolean): Promise<T7Order[]> =>
    (
      await call<{ orders: T7Order[] }>(
        `/orders?limit=100&include_expired=${includeExpired ? "true" : "false"}`,
      )
    ).orders,
  order: async (orderId: number) => (await call<{ order: T7Order }>(`/orders/${orderId}`)).order,
  buy: (body: {
    product_id: number;
    quantity?: number | undefined;
    days?: number | undefined;
    auto_renew?: boolean | undefined;
    protocol?: "HTTPS" | "SOCKS5" | undefined;
    expected_total_usd?: number | undefined;
    request_key: string;
  }) =>
    call<{ order: T7Order; balance_usd: number; already_placed: boolean }>("/orders", {
      method: "POST",
      body,
      requestKey: body.request_key,
    }),
  renew: (orderId: number, requestKey: string) =>
    call<{ order: T7Order; balance_usd: number; already_renewed: boolean }>(
      `/orders/${orderId}/renew`,
      { method: "POST", body: { request_key: requestKey }, requestKey },
    ),
  autoRenew: (orderId: number, on: boolean) =>
    call<{ order_id: number; auto_renew: boolean }>(`/orders/${orderId}/auto-renew`, {
      method: "PUT",
      body: { on },
    }),
  exportList: (orderId: number, protocol: "http" | "socks5") =>
    call<string>(
      `/orders/${orderId}/export?format=${encodeURIComponent("host:port:login:password")}&protocol=${protocol}`,
      { text: true },
    ),
  transactions: async (): Promise<{ balance_usd: number; transactions: T7Transaction[] }> =>
    call("/transactions?limit=50"),
};

/** A message for the owner; never includes the key. */
export function t7ErrorMessage(error: unknown): string {
  if (error instanceof T7ProxyError) {
    if (error.code === "insufficient_balance")
      return "Dein T7Proxy-Guthaben reicht nicht. Lade es auf t7proxy.com auf.";
    if (error.code === "read_only_key")
      return "Der T7Proxy-Schlüssel darf nicht einkaufen. Erstelle einen Schlüssel mit „Allow purchases“.";
    if (error.code === "price_changed")
      return "Der Preis hat sich geändert. Bitte hol ein neues Angebot.";
    return error.message;
  }
  return "T7Proxy ist gerade nicht erreichbar.";
}

// ---- Owner's own sale prices ------------------------------------------------------------

export interface ProxyPlanSetting {
  priceCents: number | null;
  hidden: boolean;
}

// The table lives only in the self-hosted database (deploy/sql), not in Lovable's generated types.
const settingsTable = (supabase: Client) =>
  (supabase as unknown as SupabaseClient).from("proxy_plan_settings");

export async function loadProxySettings(supabase: Client): Promise<Map<number, ProxyPlanSetting>> {
  const { data, error } = await settingsTable(supabase).select("product_id, price_cents, hidden");
  if (error) throw new Error(`Could not load proxy settings: ${error.message}`);
  return new Map(
    ((data ?? []) as { product_id: number; price_cents: number | null; hidden: boolean }[]).map(
      (row) => [row.product_id, { priceCents: row.price_cents, hidden: row.hidden }],
    ),
  );
}

export async function storeProxySetting(
  supabase: Client,
  productId: number,
  patch: { price_cents?: number | null; hidden?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await settingsTable(supabase).upsert(
    { product_id: productId, ...patch, updated_at: new Date().toISOString() },
    { onConflict: "product_id" },
  );
  if (error) {
    console.error("[t7proxy] could not store plan setting", error);
    return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
  }
  return { ok: true };
}

export interface AdminProxyPlan extends T7Plan {
  ownPriceCents: number | null;
  hidden: boolean;
  /** Purchase price per IP (or per package) in euro cents at today's rate, null when the rate is unknown. */
  costEurCents: number | null;
}

export interface AdminProxy {
  configured: boolean;
  error: string | null;
  account: T7Account | null;
  plans: AdminProxyPlan[];
  usdToEur: number | null;
}

export async function loadAdminProxy(supabase: Client): Promise<AdminProxy> {
  if (!t7proxyConfigured())
    return { configured: false, error: null, account: null, plans: [], usdToEur: null };
  try {
    const [account, settings, rate, ...lists] = await Promise.all([
      t7.account(),
      loadProxySettings(supabase),
      loadUsdToEurRate(),
      ...PROXY_TYPES.map((type) => t7.plans(type)),
    ]);
    const plans = lists.flat().map((plan): AdminProxyPlan => {
      const setting = settings.get(plan.product_id);
      return {
        ...plan,
        ownPriceCents: setting?.priceCents ?? null,
        hidden: setting?.hidden ?? true,
        costEurCents: rate ? Math.round(plan.price_usd * rate * 100) : null,
      };
    });
    return { configured: true, error: null, account, plans, usdToEur: rate };
  } catch (error) {
    return {
      configured: true,
      error: t7ErrorMessage(error),
      account: null,
      plans: [],
      usdToEur: null,
    };
  }
}
