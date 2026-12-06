// Legacy eSIM partner API (reseller account) through the Lovable connector gateway. Server only.
// Until the owner's access token is connected, the price list comes from built-in example data.
import { z } from "zod";

import { esimCustomerSchema, esimInfoSchema, esimOrderSchema, type EsimCustomer, type EsimInfo, type EsimOrder } from "@/lib/esim-account";
import { issuedIccid, type ProviderPlan } from "@/lib/esim-rules";

import { EsimProviderError, NO_ESIM_ISSUED_STATUS, type BuyerEsim, type EsimProvider, type ProviderRef } from "./types";

// Slug of the custom connector that holds the partner token (sent as the `token` query parameter).
const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_esim_partner";
const CONNECTION_KEY_ENV = "UDC_ESIM_PARTNER_API_KEY";

function configured(): boolean {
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

// What the buyer's link needs from /sim_info; the activation code is read live and never stored.
const liveEsimSchema = z.object({
  qrcode: z.string().regex(/^LPA:1\$[^\s$]+\$[^\s]+$/).nullable().optional(),
  status_qr: z.string().nullable().optional(),
  plan_activated_at: z.string().nullable().optional(),
  plan_expired_at: z.string().nullable().optional(),
  data_left_mb: z.coerce.number().finite().nonnegative().nullable().optional(),
  data_package_mb: z.coerce.number().finite().nonnegative().nullable().optional(),
  data_used_mb: z.coerce.number().finite().nonnegative().nullable().optional(),
});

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

function iccidOf(ref: ProviderRef): string {
  if (!ref.iccid) throw new EsimProviderError(400, "eSIM reference without ICCID");
  return ref.iccid;
}

/** One eSIM for support; without access only the synthetic example can be read. */
export async function readLegacyDetails(iccid: string): Promise<{ esim: EsimInfo; demo: boolean }> {
  if (!configured()) {
    if (iccid !== EXAMPLE_ICCID) throw new EsimProviderError(404, "Example eSIM not found");
    return { esim: exampleEsim(), demo: true };
  }
  return { esim: esimInfoSchema.parse(await call<unknown>("/sim_info", { iccid })), demo: false };
}

export const legacyProvider: EsimProvider = {
  id: "legacy",
  configured,

  /** Live price list, or the example list while no token is connected. */
  async listPlans() {
    if (!configured()) return { plans: mockPlans(), demo: true };
    const plans = await call<unknown>("/plans");
    if (!Array.isArray(plans)) throw new EsimProviderError(200, "eSIM provider sent an unexpected price list");
    return { plans: plans as ProviderPlan[], demo: false };
  },

  /** Issues a new eSIM with the plan. Charges the partner balance: call only for a confirmed, paid order.
   *  "Out of stock" arrives as a successful answer without an eSIM and is reported as an error here. */
  async issueEsim({ planId, paymentId }) {
    const iccid = issuedIccid(await call<unknown>("/new_esim", { plan_id: planId, payment_id: paymentId }));
    if (!iccid) throw new EsimProviderError(NO_ESIM_ISSUED_STATUS, "eSIM provider issued no eSIM");
    return { ref: { provider: "legacy", iccid }, iccid, activationCode: null };
  },

  /** The eSIM the partner already issued for this payment reference, or null. The partner does not
   *  deduplicate issue requests, so this is checked before an issue is started a second time. */
  async findIssuedEsim(paymentId) {
    const orders = z.array(esimOrderSchema).parse(await call<unknown>("/orders"));
    const iccid = orders.find((order) => order.payment_id === paymentId)?.iccid;
    return iccid ? { provider: "legacy", iccid } : null;
  },

  async getEsimInfo(ref) {
    return (await readLegacyDetails(iccidOf(ref))).esim;
  },

  async readBuyerEsim(ref): Promise<BuyerEsim> {
    const live = liveEsimSchema.parse(await call<unknown>("/sim_info", { iccid: iccidOf(ref) }));
    return {
      activationCode: live.qrcode ?? null, status: live.status_qr ?? null,
      activatedAt: live.plan_activated_at ?? null, expiresAt: live.plan_expired_at ?? null,
      dataPackageMb: live.data_package_mb ?? null, dataUsedMb: live.data_used_mb ?? null, dataLeftMb: live.data_left_mb ?? null,
    };
  },

  /** Read-only account history. The API has no documented pagination; cap the admin response explicitly. */
  async listOrders(): Promise<{ orders: EsimOrder[]; demo: boolean; truncated: boolean }> {
    if (!configured()) return {
      orders: [esimOrderSchema.parse({ id: "example-1", user_id: "1001", iccid: EXAMPLE_ICCID, plan_id: "mock-de-30d-5", cost_eur: "3.65", created_at: "2026-12-01 08:00:00", payment_id: "Beispiel – keine Zahlung" })],
      demo: true, truncated: false,
    };
    const orders = z.array(esimOrderSchema).parse(await call<unknown>("/orders"));
    orders.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { orders: orders.slice(0, 200), demo: false, truncated: orders.length > 200 };
  },

  async readCustomer(userId): Promise<{ customer: EsimCustomer; demo: boolean }> {
    if (!configured()) {
      if (userId !== "1001") throw new EsimProviderError(404, "Example customer not found");
      return { customer: esimCustomerSchema.parse({ id: "1001", email: "beispiel@example.com", created_at: "2026-12-01 08:00:00", esim_change_count: 0, esims: [exampleEsim()] }), demo: true };
    }
    return { customer: esimCustomerSchema.parse(await call<unknown>("/user", { user_id: userId })), demo: false };
  },
};
