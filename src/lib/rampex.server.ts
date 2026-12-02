// Rampex Merchant API through the Lovable connector gateway, plus webhook signature check. Server only.

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_rampex";

export interface RampexLink {
  linkId: string;
  redirectUrl: string;
}

export interface RampexStatus {
  status: string;
  amount: unknown;
  currency: unknown;
}

/** Rampex is offered only when links can be created and payments can be confirmed. */
export function isRampexConfigured(): boolean {
  return Boolean(
    process.env["LOVABLE_API_KEY"] &&
    process.env["UDC_RAMPEX_API_KEY"] &&
    process.env["RAMPEX_WEBHOOK_SECRET"],
  );
}

async function call(path: string, init: { method: "GET" | "POST"; body?: unknown }) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_RAMPEX_API_KEY"];
  if (!lovableKey || !connectionKey) throw new Error("Rampex connection is not configured");

  const response = await fetch(GATEWAY_URL + path, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`[rampex] ${path} failed [${response.status}]: ${text.slice(0, 500)}`);
    throw new Error(`Rampex request failed [${response.status}]: ${text.slice(0, 300)}`);
  }
  const json = JSON.parse(text) as { success?: boolean; data?: Record<string, unknown> };
  if (!json.data) throw new Error("Rampex response without data");
  return json.data;
}

export async function createRampexLink(input: {
  orderId: string;
  amountCents: number;
  currency: string;
  email: string;
  description: string;
}): Promise<RampexLink> {
  const data = await call("/api-create-payment-link", {
    method: "POST",
    body: {
      amount: input.amountCents / 100,
      currency: input.currency.toUpperCase(),
      customer_email: input.email,
      description: input.description,
      provider: "hosted",
      order_id: input.orderId,
    },
  });
  const linkId = data["link_id"];
  const redirectUrl = data["redirect_url"] ?? data["payment_url"];
  if (typeof linkId !== "string" || typeof redirectUrl !== "string") {
    throw new Error("Rampex did not return a payment link");
  }
  // Buyers are only ever sent to an https address.
  if (new URL(redirectUrl).protocol !== "https:") throw new Error("Unexpected Rampex link");
  return { linkId, redirectUrl };
}

/** Asks Rampex directly, so a payment never counts on the notification's word alone. */
export async function getRampexStatus(linkId: string): Promise<RampexStatus> {
  const data = await call(`/api-get-payment-status?link_id=${encodeURIComponent(linkId)}`, {
    method: "GET",
  });
  return { status: String(data["status"] ?? ""), amount: data["amount"], currency: data["currency"] };
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** HMAC-SHA256 over the raw body, lowercase hex, compared in constant time. */
export async function verifyRampexSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): Promise<boolean> {
  if (!signature) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody)));
  const given = signature.trim().toLowerCase();
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}
