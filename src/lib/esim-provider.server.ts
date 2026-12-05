// eSIM partner API (reseller account) through the Lovable connector gateway. Server only.
// Until the owner's access token is connected, the price list comes from built-in example data.
import type { ProviderPlan } from "@/lib/esim-rules";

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

/** Issues a new eSIM with the plan. Charges the partner balance: call only for a confirmed, paid order. */
export function issueEsim(planId: string, paymentId: string): Promise<ProviderEsim> {
  return call<ProviderEsim>("/new_esim", { plan_id: planId, payment_id: paymentId });
}

export function getEsimInfo(iccid: string): Promise<ProviderEsim> {
  return call<ProviderEsim>("/sim_info", { iccid });
}
