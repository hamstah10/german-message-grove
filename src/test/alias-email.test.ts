import { describe, expect, it } from "vitest";

import { aliasDaysLeft, aliasSchema, aliasState, berlinDay, dayAfter } from "@/lib/alias-email";

describe("Alias E-Mail is time-limited", () => {
  it("is valid through its last day and expired from the day after", () => {
    expect(aliasState("2026-12-12", "2026-12-05")).toBe("active");
    expect(aliasState("2026-12-12", "2026-12-12")).toBe("active");
    expect(aliasState("2026-12-12", "2026-12-13")).toBe("expired");
  });
  it("counts the days left, also across a month end", () => {
    expect(aliasDaysLeft("2026-12-12", "2026-12-05")).toBe(7);
    expect(aliasDaysLeft("2027-01-02", "2026-12-30")).toBe(3);
    expect(aliasDaysLeft("2026-12-12", "2026-12-12")).toBe(0);
    expect(aliasDaysLeft("2026-12-12", "2026-12-14")).toBe(-2);
    expect(dayAfter("2026-12-30", 7)).toBe("2027-01-06");
  });
  it("uses the German calendar day, not UTC", () => {
    expect(berlinDay(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-06");
    expect(berlinDay(new Date("2026-12-05T12:00:00Z"))).toBe("2026-12-05");
  });
});

describe("recording an alias address", () => {
  const base = { customerId: "", validUntil: "2026-12-12", note: "" };
  it("stores the address in lower case and an empty customer as none", () => {
    const parsed = aliasSchema.parse({ ...base, address: "  Kino-7F3K@Example.org " });
    expect(parsed).toEqual({ address: "kino-7f3k@example.org", customerId: null, validUntil: "2026-12-12", note: null });
  });
  it("refuses something that is no e-mail address or has no end date", () => {
    expect(aliasSchema.safeParse({ ...base, address: "kein alias" }).success).toBe(false);
    expect(aliasSchema.safeParse({ ...base, address: "a@b.de", validUntil: "" }).success).toBe(false);
    expect(aliasSchema.safeParse({ ...base, address: "a@b.de", validUntil: "2026-13-40" }).success).toBe(false);
  });
});
