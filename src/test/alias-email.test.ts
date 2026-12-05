import { describe, expect, it } from "vitest";

import { aliasExpiry, aliasMailSchema, createAliasSchema, isAliasExpired, mailAddressedTo } from "@/lib/alias-email";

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
