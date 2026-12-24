import { afterEach, describe, expect, it, vi } from "vitest";

import { ALIAS_NO_END_DAY, aliasCheckoutSchema, aliasEnd, aliasExpiry, aliasMailSchema, createAliasSchema, isAliasExpired, mailAddressedTo } from "@/lib/alias-email";
import { createNamedAlias, describeSafeAliasError, fetchAliasEndings } from "@/lib/safealias.server";

const CUSTOMER = "3f2b8c1e-7a4d-4e5f-9b6a-1c2d3e4f5a6b";

describe("Alias E-Mail is time-limited", () => {
  it("runs for the chosen number of hours", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    expect(aliasExpiry(now, 1).toISOString()).toBe("2026-12-05T11:00:00.000Z");
    expect(aliasExpiry(now, 720).toISOString()).toBe("2027-01-04T10:00:00.000Z");
  });
  it("is active before its end time and expired from that moment", () => {
    const end = "2026-12-05T11:00:00.000Z";
    expect(isAliasExpired(end, new Date("2026-12-05T10:59:59Z"))).toBe(false);
    expect(isAliasExpired(end, new Date("2026-12-05T11:00:00Z"))).toBe(true);
  });
});

describe("creating an alias", () => {
  it("accepts only the offered run times", () => {
    for (const hours of [1, 6, 24, 72, 168, 720]) {
      expect(createAliasSchema.safeParse({ customerId: CUSTOMER, durationHours: hours, note: "" }).success).toBe(true);
    }
    expect(createAliasSchema.safeParse({ customerId: CUSTOMER, durationHours: 2, note: "" }).success).toBe(false);
  });
  it("needs a customer and keeps the note to 2,000 characters", () => {
    expect(createAliasSchema.safeParse({ customerId: "", durationHours: 24, note: "" }).success).toBe(false);
    expect(createAliasSchema.safeParse({ customerId: CUSTOMER, durationHours: 24, note: "x".repeat(2001) }).success).toBe(false);
    expect(createAliasSchema.parse({ customerId: CUSTOMER, durationHours: "24", note: "  " })).toEqual({ customerId: CUSTOMER, durationHours: 24, note: null });
  });
});

describe("an alias without an end", () => {
  it("can be created by the owner, but never by a missing run time or in the shop", () => {
    const create = (durationHours: unknown) => createAliasSchema.safeParse({ customerId: CUSTOMER, durationHours });
    expect(create("unlimited").data?.durationHours).toBe("unlimited");
    for (const missing of ["", null, undefined, 0, "0"]) expect(create(missing).success, String(missing)).toBe(false);
    expect(aliasCheckoutSchema.safeParse({ durationHours: "unlimited", email: "a@b.de", acceptedRules: true }).success).toBe(false);
  });
  it("has no end and never expires, unlike other rows", () => {
    expect(aliasEnd({ expires_at: null, valid_until: ALIAS_NO_END_DAY })).toBeNull();
    expect(isAliasExpired(null, new Date("2999-01-01T00:00:00Z"))).toBe(false);
    expect(aliasEnd({ expires_at: null, valid_until: "2026-12-05" })).toBe("2026-12-05T23:59:59Z");
    expect(aliasEnd({ expires_at: "2026-12-05T11:00:00Z", valid_until: "2026-12-05" })).toBe("2026-12-05T11:00:00Z");
  });
});

describe("choosing the name of an alias", () => {
  const withName = (name: string) => createAliasSchema.safeParse({ custom: { name, signedSuffix: "@safealias.xyz.sig" }, customerId: CUSTOMER, durationHours: 24, note: "" });
  it("accepts a plain name and lowercases it", () => {
    expect(withName(" Max.Muster-1_a ").data?.custom?.name).toBe("max.muster-1_a");
    expect(withName("a").success).toBe(true);
  });
  it("refuses names the alias server would refuse or change", () => {
    for (const name of ["", "müller", "max muster", "max@x", ".max", "max.", "max..muster", "a".repeat(41)]) expect(withName(name).success, name).toBe(false);
  });
  it("needs an ending", () => {
    expect(createAliasSchema.safeParse({ custom: { name: "max", signedSuffix: "" }, customerId: CUSTOMER, durationHours: 24 }).success).toBe(false);
  });
});

describe("alias server requests", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  function answer(status: number, body: unknown) {
    vi.stubEnv("SAFEALIAS_API_URL", "https://alias.test/api");
    vi.stubEnv("SAFEALIAS_API_KEY", "key");
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  it("creates the chosen name with the signed ending", async () => {
    const fetchMock = answer(201, { id: 7, email: "max@safealias.xyz" });
    await expect(createNamedAlias({ name: "max", signedSuffix: "@safealias.xyz.sig", note: "n" })).resolves.toEqual({ id: 7, email: "max@safealias.xyz" });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://alias.test/api/v2/alias/custom/new");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1].body))).toEqual({ alias_prefix: "max", signed_suffix: "@safealias.xyz.sig", note: "n" });
  });
  it("reads the endings", async () => {
    answer(200, { can_create: true, suffixes: [{ suffix: "@safealias.xyz", signed_suffix: "@safealias.xyz.sig", is_custom: true }] });
    await expect(fetchAliasEndings()).resolves.toEqual([{ suffix: "@safealias.xyz", signed: "@safealias.xyz.sig" }]);
  });
  it("explains a taken name", async () => {
    answer(409, { error: "alias max@safealias.xyz already exists" });
    const error = await createNamedAlias({ name: "max", signedSuffix: "s", note: "" }).catch((cause: unknown) => cause);
    expect(describeSafeAliasError(error)).toContain("schon vergeben");
  });
});

describe("mail is only shown for its own alias", () => {
  it("matches the exact address, whatever its case", () => {
    expect(mailAddressedTo(["Kino.7f3k@safealias.xyz"], "kino.7f3k@safealias.xyz")).toBe(true);
    expect(mailAddressedTo(["other@safealias.xyz", "kino.7f3k@safealias.xyz"], "kino.7f3k@safealias.xyz")).toBe(true);
  });
  it("refuses another address, a partial match and a mail without recipients", () => {
    expect(mailAddressedTo(["akino.7f3k@safealias.xyz"], "kino.7f3k@safealias.xyz")).toBe(false);
    expect(mailAddressedTo(["other@safealias.xyz"], "kino.7f3k@safealias.xyz")).toBe(false);
    expect(mailAddressedTo([], "kino.7f3k@safealias.xyz")).toBe(false);
  });
  it("refuses a mail ID that could change the request path", () => {
    expect(aliasMailSchema.safeParse({ aliasId: CUSTOMER, messageId: "4oRBnPtCXgAqZniRhzLNmS" }).success).toBe(true);
    expect(aliasMailSchema.safeParse({ aliasId: CUSTOMER, messageId: "../messages" }).success).toBe(false);
  });
});

describe("attachment download path", () => {
  it("refuses a part or mail ID that could change the request path", async () => {
    const { aliasAttachmentSchema } = await import("@/lib/alias-email");
    const base = { aliasId: CUSTOMER, messageId: "4oRBnPtCXgAqZniRhzLNmS" };
    expect(aliasAttachmentSchema.safeParse({ ...base, partId: "2" }).success).toBe(true);
    expect(aliasAttachmentSchema.safeParse({ ...base, partId: "../2" }).success).toBe(false);
    expect(aliasAttachmentSchema.safeParse({ ...base, messageId: "a/b", partId: "2" }).success).toBe(false);
  });
});

describe("booking an alias in the shop", () => {
  it("offers only run times the owner has priced, in display order", async () => {
    const { aliasOffers } = await import("@/lib/alias-email");
    expect(aliasOffers([{ durationHours: 168, priceCents: 500 }, { durationHours: 1, priceCents: 100 }])).toEqual([
      { durationHours: 1, label: "1 Stunde", priceCents: 100 },
      { durationHours: 168, label: "7 Tage", priceCents: 500 },
    ]);
    expect(aliasOffers([])).toEqual([]);
    expect(aliasOffers([{ durationHours: 2, priceCents: 100 }])).toEqual([]);
  });
  it("reads the owner's price in euros and an empty field as not bookable", async () => {
    const { parseAliasPrice } = await import("@/lib/alias-email");
    expect(parseAliasPrice("2,50")).toEqual({ ok: true, priceCents: 250 });
    expect(parseAliasPrice(" 3 € ")).toEqual({ ok: true, priceCents: 300 });
    expect(parseAliasPrice("")).toEqual({ ok: true, priceCents: null });
    expect(parseAliasPrice("0,10").ok).toBe(false);
    expect(parseAliasPrice("abc").ok).toBe(false);
  });
  it("needs accepted rules and a priced run time shape for checkout", async () => {
    const { aliasCheckoutSchema } = await import("@/lib/alias-email");
    expect(aliasCheckoutSchema.safeParse({ durationHours: 24, email: "a@b.de", acceptedRules: true }).success).toBe(true);
    expect(aliasCheckoutSchema.safeParse({ durationHours: 24, email: "a@b.de", acceptedRules: false }).success).toBe(false);
    expect(aliasCheckoutSchema.safeParse({ durationHours: 5, email: "a@b.de", acceptedRules: true }).success).toBe(false);
  });
});

describe("the buyer's private alias link", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const running = "2026-12-05T13:00:00Z";
  const paid = { paymentStatus: "paid", fulfillmentStatus: "ready", revoked: false, aliasValidUntil: running };
  it("shows the address only for a paid, created and still running alias", async () => {
    const { resolveAliasLinkState } = await import("@/lib/alias-email");
    expect(resolveAliasLinkState(paid, now)).toBe("ready");
    expect(resolveAliasLinkState({ ...paid, paymentStatus: "pending", fulfillmentStatus: "none", aliasValidUntil: null }, now)).toBe("awaiting_payment");
    expect(resolveAliasLinkState({ ...paid, paymentStatus: "expired" }, now)).toBe("payment_failed");
    expect(resolveAliasLinkState({ ...paid, fulfillmentStatus: "provisioning", aliasValidUntil: null }, now)).toBe("provisioning");
    expect(resolveAliasLinkState({ ...paid, fulfillmentStatus: "needs_review", aliasValidUntil: null }, now)).toBe("needs_review");
    expect(resolveAliasLinkState({ ...paid, revoked: true }, now)).toBe("revoked");
  });
  it("is expired once the run time ended or the address was removed", async () => {
    const { resolveAliasLinkState } = await import("@/lib/alias-email");
    expect(resolveAliasLinkState({ ...paid, aliasValidUntil: "2026-12-05T12:00:00Z" }, now)).toBe("expired");
    expect(resolveAliasLinkState({ ...paid, aliasValidUntil: null }, now)).toBe("expired");
  });
});
