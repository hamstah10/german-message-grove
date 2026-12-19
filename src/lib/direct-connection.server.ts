// Picks how a server-side integration is reached. Server only.
//
// In Lovable the integrations run through the Lovable connector gateway with
// Lovable-managed keys. On the own VPS there is no Lovable key, so each
// integration talks to its API directly with the owner's own key. The direct
// path is used as soon as its key (and, where needed, its URL) is set; without
// it the gateway is used exactly as before, so the Lovable build keeps working.

export interface Connection {
  /** Base URL the integration's paths are appended to. */
  baseUrl: string;
  /** Auth headers for this connection. */
  headers: Record<string, string>;
  mode: "direct" | "gateway";
}

interface ConnectionSpec {
  /** Connector name on the Lovable gateway, e.g. "udc_temp_number". */
  gateway: string;
  /** Env var with the gateway connection key, e.g. "UDC_TEMP_NUMBER_API_KEY". */
  gatewayKeyEnv: string;
  /** Env var with the owner's own API key for the direct path. */
  directKeyEnv: string;
  /** Fixed API base URL, or the env var holding it. */
  directUrl: { value: string } | { env: string };
  /** Optional env var naming a custom header for the key (default: Authorization: Bearer). */
  directHeaderEnv?: string;
}

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function directBase(spec: ConnectionSpec): string | undefined {
  const raw = "value" in spec.directUrl ? spec.directUrl.value : env(spec.directUrl.env);
  return raw?.replace(/\/+$/, "");
}

/** The connection to use right now, or null when neither path is configured. */
export function resolveConnection(spec: ConnectionSpec): Connection | null {
  const directKey = env(spec.directKeyEnv);
  const baseUrl = directBase(spec);
  if (directKey && baseUrl) {
    const header = spec.directHeaderEnv ? env(spec.directHeaderEnv) : undefined;
    return {
      baseUrl,
      headers: header ? { [header]: directKey } : { Authorization: `Bearer ${directKey}` },
      mode: "direct",
    };
  }

  const lovableKey = env("LOVABLE_API_KEY");
  const connectionKey = env(spec.gatewayKeyEnv);
  if (lovableKey && connectionKey) {
    return {
      baseUrl: `https://connector-gateway.lovable.dev/${spec.gateway}`,
      headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey },
      mode: "gateway",
    };
  }
  return null;
}

export const TEMP_NUMBER: ConnectionSpec = {
  gateway: "udc_temp_number",
  gatewayKeyEnv: "UDC_TEMP_NUMBER_API_KEY",
  directKeyEnv: "TEMP_NUMBER_API_KEY",
  directUrl: { value: "https://api.temp-number.com/v1" },
};

export const RAMPEX: ConnectionSpec = {
  gateway: "udc_rampex",
  gatewayKeyEnv: "UDC_RAMPEX_API_KEY",
  directKeyEnv: "RAMPEX_API_KEY",
  directUrl: { env: "RAMPEX_API_URL" },
  directHeaderEnv: "RAMPEX_API_KEY_HEADER",
};

export const INSTALLFUX: ConnectionSpec = {
  gateway: "udc_installfux",
  gatewayKeyEnv: "UDC_INSTALLFUX_API_KEY",
  directKeyEnv: "INSTALLFUX_API_KEY",
  directUrl: { env: "INSTALLFUX_API_URL" },
  directHeaderEnv: "INSTALLFUX_API_KEY_HEADER",
};

export const ESIM_PARTNER: ConnectionSpec = {
  gateway: "udc_esim_partner",
  gatewayKeyEnv: "UDC_ESIM_PARTNER_API_KEY",
  directKeyEnv: "ESIM_PARTNER_API_KEY",
  directUrl: { env: "ESIM_PARTNER_API_URL" },
  directHeaderEnv: "ESIM_PARTNER_API_KEY_HEADER",
};

// ── Firsty: client id + secret are exchanged for a 24h bearer token ──

const FIRSTY_TEST_URL = "https://connect.test.firsty.app/api/v3";
let firstyToken: { value: string; expiresAt: number; key: string } | null = null;

function firstyDirect(): { baseUrl: string; clientId: string; clientSecret: string } | null {
  const clientId = env("FIRSTY_CLIENT_ID");
  const clientSecret = env("FIRSTY_CLIENT_SECRET");
  if (!clientId || !clientSecret) return null;
  return {
    baseUrl: (env("FIRSTY_API_URL") ?? FIRSTY_TEST_URL).replace(/\/+$/, ""),
    clientId,
    clientSecret,
  };
}

/** True when Firsty is reached directly (API v3) instead of through the Lovable gateway. */
export function firstyDirectMode(): boolean {
  return Boolean(firstyDirect());
}

export function firstyConfigured(): boolean {
  return Boolean(firstyDirect() || (env("LOVABLE_API_KEY") && env("UDC_FIRSTY_API_KEY")));
}

/** Firsty connection; fetches and caches the bearer token on the direct path. */
export async function firstyConnection(): Promise<Connection | null> {
  const direct = firstyDirect();
  if (!direct) {
    return resolveConnection({
      gateway: "udc_firsty",
      gatewayKeyEnv: "UDC_FIRSTY_API_KEY",
      directKeyEnv: "__FIRSTY_UNUSED__",
      directUrl: { value: "" },
    });
  }
  const cacheKey = `${direct.baseUrl}|${direct.clientId}`;
  if (
    !firstyToken ||
    firstyToken.key !== cacheKey ||
    firstyToken.expiresAt - Date.now() < 5 * 60_000
  ) {
    const response = await fetch(`${direct.baseUrl}/auth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: direct.clientId,
        client_secret: direct.clientSecret,
      }).toString(),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok) {
      console.error(`[firsty] token exchange failed [${response.status}]: ${text.slice(0, 300)}`);
      throw new Error(`Firsty token exchange failed [${response.status}]`);
    }
    const json = JSON.parse(text) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new Error("Firsty token exchange returned no access_token");
    firstyToken = {
      value: json.access_token,
      expiresAt: Date.now() + (Number(json.expires_in) || 3600) * 1000,
      key: cacheKey,
    };
  }
  return {
    baseUrl: direct.baseUrl,
    headers: { Authorization: `Bearer ${firstyToken.value}` },
    mode: "direct",
  };
}
