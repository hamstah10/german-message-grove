// eSIM partner API (reseller account) through the Lovable connector gateway. Server only.
// Until the owner's access token is connected, the price list comes from built-in example data.
import type { ProviderPlan } from "@/lib/esim-rules";
import { z } from "zod";
import { esimCustomerSchema, esimInfoSchema, esimOrderSchema, type EsimCustomer, type EsimInfo, type EsimOrder } from "@/lib/esim-account";

// Slug of the custom connector that will hold the partner token (sent as the `token` query parameter).
const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_esim_partner";
const CONNECTION_KEY_ENV = "UDC_ESIM_PARTNER_API_KEY";

export class EsimProviderError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "EsimProviderError";
    this.status = status;
  }
}

/** eSIM as the provider returns it from /new_esim and /sim_info. */
export interface ProviderEsim {
  iccid: string;
  qrcode: string | null;
  status_qr: string | null;
  active_plan_id: string | null;
  plan_activated_at: string | null;
  plan_expired_at: string | null;
  data_left_mb?: number;
  data_package_mb?: number;
  data_used_mb?: number;
}

export function esimProviderConfigured(): boolean {
  return Boolean(process.env["LOVABLE_API_KEY"] && process.env[CONNECTION_KEY_ENV]);
}

async function call<T>(path: string, query: Record<string, string> = {}): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env[CONNECTION_KEY_ENV];
  if (!lovableKey || !connectionKey) throw new EsimProviderError(0, "eSIM provider is not configured");

  const url = new URL(GATEWAY_URL + path);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    console.error(`[esim] ${path} network failure`, error);
    throw new EsimProviderError(0, "eSIM provider unreachable");
  }
  const body = await response.text();
  if (!response.ok) {
    console.error(`[esim] ${path} failed`, response.status, body.slice(0, 500));
    throw new EsimProviderError(response.status, "eSIM provider refused the request");
  }
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new EsimProviderError(response.status, "eSIM provider sent an unreadable answer");
  }
}

/** Example price list in the provider's own format, so the same parsing runs with and without a token. */
function mockPlans(): ProviderPlan[] {
  const regions = [
    { key: "de", name: "Germany", iso2: "DE", type: "country", factor: 1 },
    { key: "eu", name: "Europe", iso2: "", type: "region", factor: 1.25 },
  ];
  const plans: ProviderPlan[] = [];
  for (const region of regions) {
    const add = (days: number, data: string, price: number) => plans.push({
      id: `mock-${region.key}-${days}d-${data}`,
      name: `${region.name} ${data === "unlimited" ? "Unlimited" : `${data}GB`} ${days}d`,
      days: String(days),
      data,
      countryIso2: region.iso2,
      plan_type: region.type,
      price: (price * region.factor).toFixed(2),
      currency: "EUR",
      data_unit: "GB",
    });
    for (const gb of [1, 3, 5, 10, 20, 30]) add(30, String(gb), 0.9 + gb * 0.55);
    for (let days = 1; days <= 30; days += 1) add(days, "unlimited", 1.2 + days * 0.95);
  }
  return plans;
}

/** Live price list, or the example list while no token is connected. */
export async function listProviderPlans(): Promise<{ plans: ProviderPlan[]; demo: boolean }> {
  if (!esimProviderConfigured()) return { plans: mockPlans(), demo: true };
  const plans = await call<unknown>("/plans");
  if (!Array.isArray(plans)) throw new EsimProviderError(200, "eSIM provider sent an unexpected price list");
  return { plans: plans as ProviderPlan[], demo: false };
}

/** Issues a new eSIM with the plan. Charges the partner balance: call only for a confirmed, paid order.
 *  The answer is unchecked: "out of stock" arrives as a successful answer without an eSIM. */
export function issueEsim(planId: string, paymentId: string): Promise<unknown> {
  return call<unknown>("/new_esim", { plan_id: planId, payment_id: paymentId });
}

export function getEsimInfo(iccid: string): Promise<ProviderEsim> {
  return call<ProviderEsim>("/sim_info", { iccid });
}

/** The ICCID the partner already issued for this payment reference, or null. The partner does not
 *  deduplicate issue requests, so this is checked before an issue is started a second time. */
export async function findIssuedEsim(paymentId: string): Promise<string | null> {
  const orders = z.array(esimOrderSchema).parse(await call<unknown>("/orders"));
  return orders.find((order) => order.payment_id === paymentId)?.iccid ?? null;
}

// Synthetic support examples: never purchased, never used to call live endpoints.
const EXAMPLE_ICCID = "8900000000000000001";
function exampleEsim(): EsimInfo {
  return esimInfoSchema.parse({
    iccid: EXAMPLE_ICCID, user_id: "1001", msisdn: null, status_qr: "Enabled",
    active_plan_id: "mock-de-30d-5", created_at: "2026-12-01 08:00:00",
    plan_activated_at: "2026-12-01 09:00:00", plan_expired_at: "2026-12-31 09:00:00",
    data_package_mb: 5120, data_used_mb: 1024, data_left_mb: 4096,
  });
}

/** Read-only account history. The API has no documented pagination; cap the admin response explicitly. */
export async function listEsimOrders(): Promise<{ orders: EsimOrder[]; demo: boolean; truncated: boolean }> {
  if (!esimProviderConfigured()) return {
    orders: [esimOrderSchema.parse({ id: "example-1", user_id: "1001", iccid: EXAMPLE_ICCID, plan_id: "mock-de-30d-5", cost_eur: "3.65", created_at: "2026-12-01 08:00:00", payment_id: "Beispiel – keine Zahlung" })],
    demo: true, truncated: false,
  };
  const orders = z.array(esimOrderSchema).parse(await call<unknown>("/orders"));
  orders.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { orders: orders.slice(0, 200), demo: false, truncated: orders.length > 200 };
}

export async function readEsimCustomer(userId: string): Promise<{ customer: EsimCustomer; demo: boolean }> {
  if (!esimProviderConfigured()) {
    if (userId !== "1001") throw new EsimProviderError(404, "Example customer not found");
    return { customer: esimCustomerSchema.parse({ id: "1001", email: "beispiel@example.com", created_at: "2026-12-01 08:00:00", esim_change_count: 0, esims: [exampleEsim()] }), demo: true };
  }
  return { customer: esimCustomerSchema.parse(await call<unknown>("/user", { user_id: userId })), demo: false };
}

export async function readEsimDetails(iccid: string): Promise<{ esim: EsimInfo; demo: boolean }> {
  if (!esimProviderConfigured()) {
    if (iccid !== EXAMPLE_ICCID) throw new EsimProviderError(404, "Example eSIM not found");
    return { esim: exampleEsim(), demo: true };
  }
  return { esim: esimInfoSchema.parse(await call<unknown>("/sim_info", { iccid })), demo: false };
}
