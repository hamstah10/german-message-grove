// installFUX API (the owner's Mac system) through the Lovable connector gateway. Server only.

import {
  customersResponseSchema,
  topupBody,
  topupOutcomeUnknown,
  type InstallfuxCustomer,
  type InstallfuxTopupInput,
} from "./installfux";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_installfux";

class InstallfuxError extends Error {
  constructor(readonly status: number | null) {
    super(`installFUX request failed [${status ?? "no answer"}]`);
  }
}

async function call(path: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<unknown> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_INSTALLFUX_API_KEY"];
  if (!lovableKey || !connectionKey) throw new InstallfuxError(401);

  let response: Response;
  try {
    response = await fetch(GATEWAY_URL + path, {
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
  } catch (error) {
    console.error(`[installfux] ${path} got no answer`, error);
    throw new InstallfuxError(null);
  }
  const text = await response.text();
  if (!response.ok) {
    console.error(`[installfux] ${path} failed [${response.status}]: ${text.slice(0, 300)}`);
    throw new InstallfuxError(response.status);
  }
  return JSON.parse(text) as unknown;
}

function problem(error: unknown): string {
  const status = error instanceof InstallfuxError ? error.status : null;
  if (status === 401) return "Der Schlüssel für installFUX fehlt, ist falsch oder abgelaufen.";
  if (status === 403) return "Dem Schlüssel fehlt das nötige Recht in installFUX.";
  if (status === 404) return "Diese SIM gibt es in installFUX nicht mehr.";
  if (status === 422 || status === 400) return "installFUX hat die Angaben abgelehnt.";
  if (status === 429) return "Zu viele Anfragen an installFUX. Bitte warte kurz.";
  return "installFUX ist nicht erreichbar. Läuft die App auf dem Mac und ist die API freigegeben?";
}

export async function listInstallfuxCustomers(): Promise<
  { customers: InstallfuxCustomer[]; error: null } | { customers: []; error: string }
> {
  try {
    const parsed = customersResponseSchema.safeParse(await call("/customers", { method: "GET" }));
    if (!parsed.success) return { customers: [], error: "installFUX hat eine unerwartete Antwort geliefert." };
    return { customers: parsed.data.customers, error: null };
  } catch (error) {
    return { customers: [], error: problem(error) };
  }
}

/** Books a top-up in installFUX. It has no repeat protection there, so an unknown outcome is never retried here. */
export async function topupInstallfuxSim(
  input: InstallfuxTopupInput,
): Promise<{ ok: true; validUntil: string | null } | { ok: false; error: string }> {
  try {
    const sim = (await call(`/sims/${encodeURIComponent(input.simId)}/topup`, {
      method: "POST",
      body: topupBody(input),
    })) as { validUntil?: unknown } | null;
    return { ok: true, validUntil: typeof sim?.validUntil === "string" ? sim.validUntil : null };
  } catch (error) {
    const status = error instanceof InstallfuxError ? error.status : null;
    if (topupOutcomeUnknown(status)) {
      return {
        ok: false,
        error:
          "Unklar, ob die Aufladung gebucht wurde. Bitte prüfe sie in installFUX, bevor du es noch einmal versuchst.",
      };
    }
    return { ok: false, error: problem(error) };
  }
}
