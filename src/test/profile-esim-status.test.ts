import { describe, expect, it } from "vitest";
import type { ProfileEsim } from "@/lib/esim-account";
import { profileEsimStatus } from "@/lib/profile-esim-status";

const sim: ProfileEsim = { id: "test", iccid: "8900000000000000001", planLabel: "Test", validUntil: "2026-12-31", request: null, requestedAt: null, live: null };
const live = { status: "Enabled", activatedAt: "2026-12-01 09:00:00", expiresAt: "2026-12-10 09:00:00", packageMb: 1000, usedMb: 100, leftMb: 900 };
const now = Date.parse("2026-12-08T09:00:00Z");

describe("customer eSIM validity and activation", () => {
  it("shows activation and remaining validity from live data", () => {
    expect(profileEsimStatus({ ...sim, live }, now)).toMatchObject({ activation: "Aktiviert", validity: "Noch 2 Tage gültig", expiry: live.expiresAt, liveExpiry: true });
  });
  it("does not claim activation when no live information exists", () => {
    expect(profileEsimStatus(sim, now)).toMatchObject({ activation: "Nicht bekannt", expiry: "2026-12-31", liveExpiry: false });
  });
  it("distinguishes installation from activation", () => {
    expect(profileEsimStatus({ ...sim, live: { ...live, status: "Installed", activatedAt: null } }, now).activation).toBe("Noch nicht aktiviert");
  });
  it("uses a reported activation date when the status is absent", () => {
    expect(profileEsimStatus({ ...sim, live: { ...live, status: null } }, now).activation).toBe("Aktiviert");
  });
  it("keeps deactivated status even after a previous activation", () => {
    expect(profileEsimStatus({ ...sim, live: { ...live, status: "Disabled" } }, now).activation).toBe("Deaktiviert");
  });
  it("shows expired validity separately from activation", () => {
    expect(profileEsimStatus({ ...sim, live }, Date.parse("2026-12-11T09:00:00Z"))).toMatchObject({ activation: "Aktiviert", validity: "Abgelaufen" });
  });
  it("does not invent missing dates", () => {
    expect(profileEsimStatus({ ...sim, validUntil: null }, now).validity).toBe("Gültigkeit nicht bekannt");
    expect(profileEsimStatus({ ...sim, validUntil: "2026-99-99" }, now).validity).toBe("Gültigkeit nicht bekannt");
  });
  it("includes the last calendar day and handles German summer time", () => {
    expect(profileEsimStatus({ ...sim, validUntil: "2026-07-01" }, Date.parse("2026-07-01T21:59:00Z")).validity).toBe("Noch 1 Tag gültig");
    expect(profileEsimStatus({ ...sim, validUntil: "2026-07-01" }, Date.parse("2026-07-01T22:00:00Z")).validity).toBe("Abgelaufen");
  });
});