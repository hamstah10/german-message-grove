import { describe, expect, it } from "vitest";

import {
  applyCustomerPrices,
  normalizePhone,
  parseCustomerPricesForm,
  parseMiniAppServiceForm,
} from "@/lib/mini-app-services";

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

describe("own prices per phone number", () => {
  it("brings every usual spelling to the digits Telegram reports", () => {
    for (const phone of [
      "+49 170 1234567",
      "0049 170/1234567",
      "0170-1234567",
      "+49 (0)170 1234567",
    ])
      expect(normalizePhone(phone)).toBe("491701234567");
    expect(normalizePhone("+43 660 1234567")).toBe("436601234567");
    for (const phone of ["", "abc", "123", "@kunde"]) expect(normalizePhone(phone)).toBeNull();
  });
  it("keeps only filled fields and refuses bad or missing prices", () => {
    const parse = (...prices: string[]) =>
      parseCustomerPricesForm(
        { phone: "01701234567", label: " Max " },
        prices.map((price, i) => ({ id: `s${i}`, name: `S${i}`, price })),
      );
    expect(parse("5", "")).toEqual({
      ok: true,
      phone: "491701234567",
      label: "Max",
      prices: { s0: 500 },
    });
    expect(parse("", "").ok).toBe(false);
    expect(parse("5", "abc").ok).toBe(false);
  });
  it("replaces only the prices set for the customer", () => {
    const services = [
      { id: "a", priceCents: 1000 },
      { id: "b", priceCents: null },
      { id: "c", priceCents: 300 },
    ];
    expect(applyCustomerPrices(services, { a: 700, b: 900 }).map((s) => s.priceCents)).toEqual([
      700, 900, 300,
    ]);
  });
});
