import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], configured: vi.fn(), info: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  from: (table: string) => {
    const chain = {
      select: () => chain, eq: () => chain,
      maybeSingle: async () => ({ data: { id: "customer", name: "Test", credit_cents: 0 }, error: null }),
      order: async () => ({ data: table === "esim_customer_sims" ? mocks.rows : [], error: null }),
    };
    return chain;
  },
} }));
vi.mock("@/lib/tokens.server", () => ({ hashAccessToken: async () => "hash", generateAccessToken: () => "unused" }));
vi.mock("@/lib/esim-provider.server", () => ({ esimProviderConfigured: mocks.configured, getEsimInfo: mocks.info, listProviderPlans: vi.fn() }));
import { fetchCustomerProfile } from "@/lib/esim-customers.server";

const row = { id: "sim", iccid: "8900000000000000001", plan_label: "Test", valid_until: null, customer_request: null, customer_requested_at: null, provider: "legacy", provider_ref: null };
describe("customer profile live eSIM reads", () => {
  beforeEach(() => {
    mocks.rows = [row];
    mocks.configured.mockReset().mockReturnValue(true);
    mocks.info.mockReset().mockResolvedValue({ status_qr: "Enabled", plan_activated_at: "2026-12-01", plan_expired_at: "2026-12-31", data_package_mb: 1000, data_used_mb: 0, data_left_mb: 1000 });
  });
  it("reads activation and expiry for the customer's legacy eSIM", async () => {
    const profile = await fetchCustomerProfile("a".repeat(43));
    expect(mocks.info).toHaveBeenCalledWith({ provider: "legacy", iccid: row.iccid });
    expect(profile.state === "ready" && profile.esims[0]?.live).toMatchObject({ activatedAt: "2026-12-01", expiresAt: "2026-12-31" });
  });
  it("uses the stored reference for the second provider without exposing it", async () => {
    mocks.rows = [{ ...row, provider: "firsty", provider_ref: { profileReference: "profile-1", esimReference: "esim-1" } }];
    const profile = await fetchCustomerProfile("a".repeat(43));
    expect(mocks.configured).toHaveBeenCalledWith("firsty");
    expect(mocks.info).toHaveBeenCalledWith({ provider: "firsty", iccid: row.iccid, profileReference: "profile-1", esimReference: "esim-1" });
    expect(profile.state === "ready" && profile.esims[0]).not.toHaveProperty("provider");
  });
  it("does not show demo data without a connected provider", async () => {
    mocks.configured.mockReturnValue(false);
    const profile = await fetchCustomerProfile("a".repeat(43));
    expect(mocks.info).not.toHaveBeenCalled();
    expect(profile.state === "ready" && profile.esims[0]?.live).toBeNull();
  });
  it("does not send a second-provider lookup with incomplete references", async () => {
    mocks.rows = [{ ...row, provider: "firsty" }];
    const profile = await fetchCustomerProfile("a".repeat(43));
    expect(mocks.info).not.toHaveBeenCalled();
    expect(profile.state === "ready" && profile.esims[0]?.live).toBeNull();
  });
});