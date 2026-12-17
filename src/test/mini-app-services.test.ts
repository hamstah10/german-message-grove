import { describe, expect, it } from "vitest";

import { parseMiniAppServiceForm } from "@/lib/mini-app-services";

const form = (price: string, name = "Paket") =>
  parseMiniAppServiceForm({ name, description: " Text ", price });

describe("parseMiniAppServiceForm", () => {
  it("reads name, description and price", () => {
    expect(form("19,90")).toEqual({
      ok: true,
      name: "Paket",
      description: "Text",
      priceCents: 1990,
    });
  });
  it("treats an empty price as on request", () => {
    expect(form(" ")).toMatchObject({ ok: true, priceCents: null });
  });
  it("refuses an invalid price instead of storing it as on request", () => {
    for (const price of ["abc", "0,10", "1,999", "-5"]) expect(form(price).ok).toBe(false);
  });
  it("needs a name", () => {
    expect(form("5", "  ").ok).toBe(false);
  });
});
