// Second eSIM provider (Firsty), directly (FIRSTY_CLIENT_ID + FIRSTY_CLIENT_SECRET) or through the Lovable connector gateway. Server only.
// Orders go out as `sandbox` unless real eSIMs are allowed and the owner explicitly picked `travel_ota`.
import { esimInfoSchema, esimOrderSchema, type EsimInfo } from "@/lib/esim-account";
import { checkFirstyOrder, firstyLiveAllowed, FIRSTY_SANDBOX_PLAN_ID, FIRSTY_SANDBOX_WARNING, type ProviderPlan } from "@/lib/esim-rules";

import { firstyConfigured, firstyConnection, firstyDirectMode } from "@/lib/direct-connection.server";

import { EsimProviderError, type BuyerEsim, type EsimProvider, type EsimVariant, type ProviderOrder, type ProviderRef } from "./types";

const ORDER_LIMIT = 200;
/** Longest wait honoured for one Retry-After, so a server request never hangs. */
const MAX_RETRY_WAIT_MS = 10_000;

type Json = Record<string, unknown>;

function configured(): boolean {
  return firstyConfigured();
}

function record(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : null;
}

/** First usable value among the names, looked up on the object and on its usual wrappers. */
function pick(source: unknown, ...names: string[]): string | null {
  const root = record(source);
  for (const scope of [root, record(root["data"]), record(root["esim"]), record(root["profile"])]) {
    for (const name of names) { const value = str(scope[name]); if (value) return value; }
  }
  return null;
}

function list(source: unknown, ...names: string[]): unknown[] {
  if (Array.isArray(source)) return source;
  const root = record(source);
  for (const name of names) if (Array.isArray(root[name])) return root[name] as unknown[];
  return [];
}

function megabytes(source: Json, mb: string[], bytes: string[]): number | null {
  for (const name of mb) { const value = Number(source[name]); if (source[name] != null && Number.isFinite(value) && value >= 0) return value; }
  for (const name of bytes) { const value = Number(source[name]); if (source[name] != null && Number.isFinite(value) && value >= 0) return Math.round(value / 1_048_576); }
  return null;
}

/** One call to Firsty. Each call carries its own fresh idempotency key; a 429 is retried once after Retry-After. */
async function request(method: "GET" | "POST", path: string, body?: Json): Promise<unknown> {
  let connection: Awaited<ReturnType<typeof firstyConnection>>;
  try {
    connection = await firstyConnection();
  } catch (error) {
    console.error("[firsty] sign-in failed", error);
    throw new EsimProviderError(401, "Firsty-Anmeldung fehlgeschlagen");
  }
  if (!connection) throw new EsimProviderError(0, "Firsty ist nicht verbunden");

  const init: RequestInit = {
    method,
    headers: {
      ...connection.headers,
      "X-Idempotency-Key": crypto.randomUUID(),
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  };

  let response: Response | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(connection.baseUrl + path, { ...init, signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      console.error(`[firsty] ${method} ${path} network failure`, error);
      throw new EsimProviderError(0, "Firsty ist nicht erreichbar");
    }
    console.info(`[firsty] ${method} ${path} -> ${response.status} request-id=${response.headers.get("x-request-id") ?? "-"}`);
    if (response.status !== 429 || attempt > 0) break;
    const seconds = Number(response.headers.get("retry-after"));
    await new Promise((resolve) => setTimeout(resolve, Math.min(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000, MAX_RETRY_WAIT_MS)));
  }
  if (!response) throw new EsimProviderError(0, "Firsty ist nicht erreichbar");

  const text = await response.text();
  let parsed: unknown = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* handled below */ }
  if (!response.ok) {
    console.error(`[firsty] ${method} ${path} failed`, response.status, text.slice(0, 500));
    const detail = pick(parsed, "message", "error", "detail", "title");
    throw new EsimProviderError(response.status, `Firsty hat die Anfrage abgelehnt (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  if (text && parsed === null) throw new EsimProviderError(response.status, "Firsty hat eine unlesbare Antwort gesendet");
  return parsed;
}

function esimPath(ref: ProviderRef): string {
  if (!ref.profileReference || !ref.esimReference) throw new EsimProviderError(400, "Firsty-eSIM ohne Profil- und eSIM-Referenz");
  return `/profiles/${encodeURIComponent(ref.profileReference)}/esims/${encodeURIComponent(ref.esimReference)}`;
}

const ACTIVATION_FIELDS = ["activationCode", "lpaString", "lpa", "qrCode", "qrcode", "activationString", "matchingId"] as const;
function activationCode(source: unknown): string | null {
  const value = pick(source, ...ACTIVATION_FIELDS);
  return value && /^LPA:1\$[^\s$]+\$[^\s]+$/.test(value) ? value : null;
}

function activePackage(esim: unknown): Json {
  const packages = list(record(esim)["packages"] ?? record(record(esim)["data"])["packages"]).map(record);
  return packages.find((entry) => /active/i.test(str(entry["status"]) ?? str(entry["lifecycleStatus"]) ?? "")) ?? packages[0] ?? {};
}

/** Firsty's eSIM answer in the shop's support shape; what Firsty does not report stays null. */
function toEsimInfo(esim: unknown, ref: ProviderRef): EsimInfo {
  const root = record(esim);
  const plan = activePackage(esim);
  const numbers = list(root["msisdns"] ?? record(root["data"])["msisdns"]);
  const first = numbers[0];
  return esimInfoSchema.parse({
    iccid: pick(esim, "iccid") ?? ref.iccid ?? "",
    user_id: pick(esim, "externalProfileId") ?? ref.profileReference ?? null,
    msisdn: str(first) ?? str(record(first)["msisdn"]) ?? str(record(first)["number"]),
    status_qr: pick(esim, "lifecycleStatus"),
    active_plan_id: str(plan["planReference"]) ?? str(plan["planId"]),
    created_at: pick(esim, "createdAt"),
    plan_activated_at: str(plan["activatedAt"]) ?? str(plan["startsAt"]),
    plan_expired_at: str(plan["expiresAt"]) ?? str(plan["endsAt"]),
    data_package_mb: megabytes(plan, ["dataPackageMb", "dataAllowanceMb", "totalMb"], ["dataAllowanceBytes", "totalBytes"]),
    data_used_mb: megabytes(plan, ["dataUsedMb", "usedMb"], ["dataUsedBytes", "usedBytes"]),
    data_left_mb: megabytes(plan, ["dataLeftMb", "remainingMb"], ["dataRemainingBytes", "remainingBytes"]),
  });
}

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

/** API v3 pages with a cursor and at most 100 rows per page; collects rows up to `max`. */
async function allPages(path: string, max: number): Promise<unknown[]> {
  const rows: unknown[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 100 && rows.length < max; page += 1) {
    const sep = path.includes("?") ? "&" : "?";
    const answer = await request("GET", `${path}${sep}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    rows.push(...list(answer, "data", "items"));
    const paging = record(record(answer)["pagination"]);
    cursor = paging["hasMore"] ? str(paging["nextCursor"]) : null;
    if (!cursor) break;
  }
  return rows;
}

/** The v3 catalogue takes ~30 page calls; it changes rarely, so it is kept for a few minutes per server process. */
const CATALOGUE_TTL_MS = 10 * 60_000;
let catalogueCache: { rows: unknown[]; at: number } | null = null;
async function cachedCatalogue(): Promise<unknown[]> {
  if (catalogueCache && Date.now() - catalogueCache.at < CATALOGUE_TTL_MS) return catalogueCache.rows;
  const rows = await allPages("/catalog/packages", 5_000);
  catalogueCache = { rows, at: Date.now() };
  return rows;
}

/** API v3 has no account-wide eSIM list: walk the profiles and collect their eSIMs, capped at ORDER_LIMIT + 1. */
async function directEsimList(): Promise<{ data: unknown[]; hasMore: boolean }> {
  const profiles = (await allPages("/profiles", ORDER_LIMIT + 1)).map(record);
  const rows: unknown[] = [];
  for (const profile of profiles) {
    const profileReference = pick(profile, "profileReference", "reference", "id");
    if (!profileReference) continue;
    const esims = await allPages(`/profiles/${encodeURIComponent(profileReference)}/esims`, ORDER_LIMIT + 1);
    for (const esim of esims) rows.push({ profileReference, ...record(esim) });
    if (rows.length > ORDER_LIMIT) break;
  }
  return { data: rows, hasMore: rows.length > ORDER_LIMIT || profiles.length > ORDER_LIMIT };
}

export const firstyProvider: EsimProvider = {
  id: "firsty",
  configured,

  /** Live catalogue, or the single sandbox plan as an example while the access is not connected. */
  async listPlans() {
    if (!configured()) {
      const example: ProviderPlan = { planReference: FIRSTY_SANDBOX_PLAN_ID, name: "Singapur 50 GB · 30 Tage (Beispiel)" };
      return { plans: [example], demo: true };
    }
    // API v3 (direct) names the catalogue /catalog/packages; the Lovable gateway keeps /catalog/package-plans.
    const answer = firstyDirectMode() ? { data: await cachedCatalogue() } : await request("GET", "/catalog/package-plans");
    const plans = list(answer, "data", "items", "packagePlans", "plans");
    if (plans.length === 0 && !Array.isArray(answer) && !record(answer)["data"]) throw new EsimProviderError(200, "Firsty hat eine unerwartete Tarifliste gesendet");
    return { plans: plans.map(record), demo: false };
  },

  /** Creates the eSIM, attaches the package and records both references for this payment. */
  async issueEsim({ paymentId, planId, externalProfileId, variant }) {
    const check = checkFirstyOrder(planId, variant, firstyLiveAllowed());
    if (!check.ok) throw new EsimProviderError(400, check.error);
    const esimVariant: EsimVariant = check.variant;

    const created = await request("POST", "/esims", { externalProfileId, esimVariant });
    const profileReference = pick(created, "profileReference");
    const esimReference = pick(created, "esimReference", "reference");
    if (!profileReference || !esimReference) throw new EsimProviderError(502, "Firsty hat keine eSIM-Referenz zurückgegeben");

    try {
      await request("POST", `${esimPath({ provider: "firsty", profileReference, esimReference })}/packages`, { planReference: planId, externalTransactionId: paymentId });
    } catch (error) {
      console.error("[firsty] eSIM created but package not attached", { paymentId, profileReference, esimReference });
      throw error;
    }

    const { error } = await (await admin()).from("firsty_payment_refs").upsert({ payment_id: paymentId, profile_reference: profileReference, esim_reference: esimReference });
    if (error) console.error("[firsty] issued but could not record the payment reference", paymentId, error);

    const ref: ProviderRef = { provider: "firsty", profileReference, esimReference, esimVariant };
    const iccid = pick(created, "iccid") ?? (await firstyProvider.getEsimInfo(ref)).iccid;
    if (!/^\d{18,22}$/.test(iccid)) throw new EsimProviderError(502, "Firsty hat keine ICCID zurückgegeben");
    return {
      ref: { ...ref, iccid }, iccid, activationCode: activationCode(created),
      ...(esimVariant === "sandbox" ? { warning: FIRSTY_SANDBOX_WARNING } : {}),
    };
  },

  /** Dedup lookup: the eSIM already issued for this payment, from the shop's own record. */
  async findIssuedEsim(paymentId) {
    const { data, error } = await (await admin()).from("firsty_payment_refs").select("profile_reference, esim_reference").eq("payment_id", paymentId).maybeSingle();
    if (error) throw new Error(`Could not read Firsty payment reference: ${error.message}`);
    return data ? { provider: "firsty", profileReference: data.profile_reference, esimReference: data.esim_reference } : null;
  },

  async getEsimInfo(ref) {
    return toEsimInfo(await request("GET", esimPath(ref)), ref);
  },

  async readBuyerEsim(ref): Promise<BuyerEsim> {
    const esim = await request("GET", esimPath(ref));
    const info = toEsimInfo(esim, ref);
    return {
      activationCode: activationCode(esim), status: info.status_qr, activatedAt: info.plan_activated_at, expiresAt: info.plan_expired_at,
      dataPackageMb: info.data_package_mb, dataUsedMb: info.data_used_mb, dataLeftMb: info.data_left_mb,
    };
  },

  async listOrders(): Promise<{ orders: ProviderOrder[]; demo: boolean; truncated: boolean }> {
    if (!configured()) return { orders: [], demo: true, truncated: false };
    const answer = firstyDirectMode() ? await directEsimList() : await request("GET", `/esims?limit=${ORDER_LIMIT}`);
    const rows = list(answer, "data", "items", "esims").map(record);
    const root = record(answer);
    const paging = { ...record(root["pagination"]), ...record(root["meta"]) };
    const total = Number(paging["total"] ?? root["total"]);
    const more = Boolean(paging["hasMore"] ?? root["hasMore"] ?? paging["nextCursor"] ?? root["nextCursor"]) || (Number.isFinite(total) && total > ORDER_LIMIT) || rows.length > ORDER_LIMIT;
    const orders = rows.slice(0, ORDER_LIMIT).flatMap((row): ProviderOrder[] => {
      const parsed = esimOrderSchema.safeParse({
        id: pick(row, "esimReference", "reference", "id") ?? "",
        user_id: pick(row, "profileReference"),
        iccid: pick(row, "iccid") ?? "",
        plan_id: str(activePackage(row)["planReference"]),
        // A sandbox eSIM costs nothing; for real ones Firsty's list carries no euro amount.
        cost_eur: "",
        created_at: pick(row, "createdAt") ?? "",
        payment_id: pick(row, "externalTransactionId") ?? str(activePackage(row)["externalTransactionId"]) ?? "",
      });
      if (!parsed.success) return [];
      const variant = pick(row, "esimVariant");
      return [variant === "sandbox" || variant === "travel_ota" ? { ...parsed.data, variant } : parsed.data];
    });
    return { orders, demo: false, truncated: more };
  },
};
