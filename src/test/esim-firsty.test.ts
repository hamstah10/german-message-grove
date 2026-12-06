import { afterEach, describe, expect, it, vi } from "vitest";

const upsert = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ upsert }) } }));

import { getProvider } from "@/lib/esim-provider.server";
import { FIRSTY_SANDBOX_WARNING } from "@/lib/esim-rules";

const args = { paymentId: "pay-1", planId: "SG050GB030DGLN", externalProfileId: "pay-1" };
const connect = () => { vi.stubEnv("LOVABLE_API_KEY", "unit-test"); vi.stubEnv("UDC_FIRSTY_API_KEY", "unit-test"); };

describe("second eSIM provider", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); upsert.mockClear(); });

  it("shows only the sandbox plan as an example while it is not connected, without network calls", async () => {
    vi.stubEnv("UDC_FIRSTY_API_KEY", "");
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    const { plans, demo } = await getProvider("firsty").listPlans();
    expect(demo).toBe(true);
    expect(plans).toHaveLength(1);
    expect(plans[0]?.["planReference"]).toBe("SG050GB030DGLN");
    expect(network).not.toHaveBeenCalled();
  });

  it("refuses travel_ota while real eSIMs are locked and sends nothing", async () => {
    connect(); vi.stubEnv("FIRSTY_ALLOW_LIVE", "");
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    await expect(getProvider("firsty").issueEsim({ ...args, variant: "travel_ota" })).rejects.toMatchObject({ status: 400, message: "Firsty travel_ota ist in dieser Umgebung gesperrt" });
    await expect(getProvider("firsty").issueEsim({ ...args, planId: "DE010GB030DGLN" })).rejects.toMatchObject({ status: 400, message: FIRSTY_SANDBOX_WARNING });
    expect(network).not.toHaveBeenCalled();
  });

  it("orders a sandbox eSIM, attaches the package with fresh idempotency keys and records the references", async () => {
    connect();
    const fetchMock = vi.fn().mockImplementation(async (url: string) => new Response(
      JSON.stringify(url.endsWith("/esims") ? { profileReference: "prof-1", esimReference: "esim-1", iccid: "8900000000000000002" } : {}),
      { status: 201, headers: { "x-request-id": "req-1" } },
    ));
    vi.stubGlobal("fetch", fetchMock);
    const result = await getProvider("firsty").issueEsim(args);

    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
      "https://connector-gateway.lovable.dev/udc_firsty/esims",
      "https://connector-gateway.lovable.dev/udc_firsty/profiles/prof-1/esims/esim-1/packages",
    ]);
    const sent = fetchMock.mock.calls.map((call) => call[1] as { body: string; headers: Record<string, string> });
    expect(JSON.parse(sent[0]?.body ?? "")).toEqual({ externalProfileId: "pay-1", esimVariant: "sandbox" });
    expect(JSON.parse(sent[1]?.body ?? "")).toEqual({ planReference: "SG050GB030DGLN", externalTransactionId: "pay-1" });
    const keys = sent.map((entry) => entry.headers["X-Idempotency-Key"]);
    expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(keys[1]).not.toBe(keys[0]);
    expect(upsert).toHaveBeenCalledWith({ payment_id: "pay-1", profile_reference: "prof-1", esim_reference: "esim-1" });
    expect(result).toMatchObject({ iccid: "8900000000000000002", warning: FIRSTY_SANDBOX_WARNING, ref: { provider: "firsty", profileReference: "prof-1", esimReference: "esim-1", esimVariant: "sandbox" } });
  });

  it("waits once for a rate limit and reports a refusal with its status", async () => {
    connect();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "insufficient balance" }), { status: 402 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getProvider("firsty").issueEsim(args)).rejects.toMatchObject({ status: 402 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(upsert).not.toHaveBeenCalled();
  });
});
