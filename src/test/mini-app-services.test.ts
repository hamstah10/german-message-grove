import { describe, expect, it } from "vitest";

import type { AdminEsim } from "@/lib/esim-admin.server";
import {
  applyCustomerPrices,
  findMiniAppCustomer,
  miniAppAllowListSchema,
  releasedNumbers,
  emailItemOptions,
  esimItemOptions,
  miniAppItemSchema,
  miniAppOrdersSchema,
  miniAppServiceSchema,
  normalizePhone,
  parseCustomerPricesForm,
  parseMiniAppServiceForm,
  searchItemOptions,
  serviceItemOptions,
  smsItemOptions,
  type MiniAppService,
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
  it("keeps only filled fields and refuses bad prices", () => {
    const parse = (...prices: string[]) =>
      parseCustomerPricesForm(
        { phone: "01701234567", customerId: "c1" },
        prices.map((price, i) => ({ id: `s${i}`, name: `S${i}`, price })),
      );
    expect(parse("5", "")).toEqual({
      ok: true,
      phone: "491701234567",
      customerId: "c1",
      prices: { s0: 500 },
    });
    expect(parse("", "")).toMatchObject({ ok: true, prices: {} });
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

describe("package contents", () => {
  const firsty = (id: string, country: string, gb: number, coverage: string | null = null) => ({
    id,
    name: `Firsty ${id}`,
    country,
    days: 30,
    gb,
    costCents: null,
    currency: null,
    region: country === "de" ? ("de" as const) : null,
    coverage,
    ownPriceCents: null,
    hidden: true,
    shopable: false,
  });
  const esim: AdminEsim = {
    plans: [
      {
        id: "de-5",
        region: "de",
        days: 7,
        gb: null,
        costCents: 300,
        provider: "legacy",
        standardPriceCents: 600,
        ownPriceCents: null,
        hidden: false,
      },
      // The shop list repeats plans of the second provider; they must not appear twice.
      {
        id: "DE050GB030DGLN",
        region: "de",
        days: 30,
        gb: 5,
        costCents: 0,
        provider: "firsty",
        standardPriceCents: 0,
        ownPriceCents: null,
        hidden: true,
      },
    ],
    demo: false,
    unavailable: false,
    firsty: {
      plans: [
        firsty("DE050GB030DGLN", "de", 5),
        firsty("ES150GB030DGLN", "es", 15),
        firsty("ES050GB030DGLN", "es", 5),
        firsty("LBKC9EPPU3JNYN", "xx", 1, "Balkan"),
      ],
      demo: false,
      unavailable: false,
      liveAllowed: false,
    },
  };
  const labels = (options: { item: { label: string } }[]) => options.map((o) => o.item.label);

  it("lists the tariffs of every provider once, without naming the provider to customers", () => {
    expect(labels(esimItemOptions(esim))).toEqual([
      "eSIM Deutschland, Unbegrenzt, 7 Tage",
      "eSIM Deutschland, 5 GB, 30 Tage",
      "eSIM Spanien, 15 GB, 30 Tage",
      "eSIM Spanien, 5 GB, 30 Tage",
      "eSIM Balkan, 1 GB, 30 Tage",
    ]);
  });
  it("leaves out example tariffs of a provider that is not connected", () => {
    const options = esimItemOptions({ ...esim, demo: true });
    expect(options.every((o) => o.source === "firsty")).toBe(true);
    expect(
      esimItemOptions({ ...esim, demo: true, firsty: { ...esim.firsty, demo: true } }),
    ).toEqual([]);
  });
  it("finds tariffs by country, volume, plan ID and provider", () => {
    const options = esimItemOptions(esim);
    for (const query of ["spanien 5 GB", "5gb Spanien", "es050"])
      expect(labels(searchItemOptions(options, query, "all"))).toEqual([
        "eSIM Spanien, 5 GB, 30 Tage",
      ]);
    expect(searchItemOptions(options, "", "legacy")).toHaveLength(1);
    expect(searchItemOptions(options, "mond", "all")).toEqual([]);
  });
  it("offers other single services, never the package itself or another package", () => {
    const service = (id: string, items: MiniAppService["items"] = []): MiniAppService => ({
      id,
      name: id,
      description: "",
      priceCents: null,
      active: true,
      items,
    });
    const part = { type: "service" as const, id: "a", label: "a" };
    expect(
      labels(serviceItemOptions([service("a"), service("b"), service("c", [part])], "b")),
    ).toEqual(["a"]);
  });
  it("offers SMS numbers and alias addresses, and accepts both as contents", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const offer = {
      id,
      countryCode: "US",
      countryName: "United States",
      numberType: "voip",
      duration: "oneMonth",
      costUsd: 3,
      priceCents: 499,
      currency: "eur",
      active: true,
    };
    const sms = smsItemOptions([offer, { ...offer, active: false }]);
    expect(sms[0]?.item.label).toBe("SMS Nummer Vereinigte Staaten, VoIP, 1 Monat");
    expect(sms[1]?.hint).toBe("im Shop nicht aktiv");
    expect(JSON.stringify(sms)).not.toContain("costUsd");
    const all = [...sms, ...emailItemOptions()];
    expect(labels(searchItemOptions(all, "30 Tage", "email"))).toEqual(["Alias E-Mail, 30 Tage"]);
    for (const { item } of all) expect(miniAppItemSchema.safeParse(item).success).toBe(true);
    expect(
      miniAppItemSchema.safeParse({ type: "email", id: "2", label: "Alias E-Mail" }).success,
    ).toBe(false);
  });
  it("refuses invalid contents", () => {
    const parse = (items: unknown[]) =>
      miniAppServiceSchema.safeParse({
        name: "P",
        description: "",
        priceCents: null,
        active: true,
        items,
      }).success;
    expect(parse([{ type: "esim", id: "ES050GB030DGLN", label: "eSIM" }])).toBe(true);
    expect(parse([{ type: "esim", id: "a b", label: "eSIM" }])).toBe(false);
    expect(parse([{ type: "service", id: "x", label: "VPN" }])).toBe(false);
    expect(parse(Array(21).fill({ type: "esim", id: "a", label: "eSIM" }))).toBe(false);
  });
});

describe("orders from the Mini App", () => {
  it("reads current orders and early ones without price, contents and customer ID", () => {
    const [current, early] = miniAppOrdersSchema.parse([
      {
        id: 1002,
        userId: 5,
        username: "max",
        customerId: "K1",
        customerName: "Max",
        subject: "Paket",
        price: 2490,
        items: [{ label: "eSIM", ref: "Firsty X" }, { label: "VPN" }],
        details: "",
        status: "neu",
        createdAt: "2026-12-18T10:00:00Z",
      },
      {
        id: 1001,
        customerNo: 7,
        name: "Eva",
        subject: "VPN",
        details: "Text",
        status: "erledigt",
        createdAt: "2026-12-05T10:00:00Z",
      },
    ]);
    expect(current).toMatchObject({
      customerName: "Max",
      price: 2490,
      items: [{ ref: "Firsty X" }, { label: "VPN" }],
    });
    expect(early).toMatchObject({
      customerId: "7",
      customerName: "Eva",
      username: "",
      price: null,
      items: [],
    });
  });
});

describe("customers behind the Mini App", () => {
  const customers = [
    { id: "c1", installfuxId: "k1" },
    { id: "c2", installfuxId: null },
  ];
  const allow = miniAppAllowListSchema.parse([
    { number: "+49 170 1111111", customerId: "k1", name: "Eva" },
    { number: "+491702222222", customerId: "k9", name: "Ole" },
  ]);
  const entry = (phone: string, customerId: string | null) => ({
    phone,
    label: "",
    customerId,
    prices: { s: 500 },
  });

  it("finds a customer by own ID and by installFUX ID, never by an empty ID", () => {
    expect(findMiniAppCustomer(customers, "c2")?.id).toBe("c2");
    expect(findMiniAppCustomer(customers, "k1")?.id).toBe("c1");
    for (const id of ["", null, "x"]) expect(findMiniAppCustomer(customers, id)).toBeUndefined();
  });
  it("lists every released number once with its customer", () => {
    const rows = releasedNumbers(
      [entry("491701111111", null), entry("491703333333", "c2"), entry("491704444444", null)],
      allow,
      customers,
    );
    expect(rows.map((r) => [r.phone, r.customerId, r.stored, r.installfux])).toEqual([
      ["491701111111", "c1", true, true],
      ["491703333333", "c2", true, false],
      ["491704444444", null, true, false],
      ["491702222222", null, false, true],
    ]);
    expect(releasedNumbers([], allow, customers)[0]).toMatchObject({
      customerId: "c1",
      stored: false,
      prices: {},
    });
  });
  it("keeps the customer the owner chose over the installFUX one", () => {
    expect(releasedNumbers([entry("491701111111", "c2")], allow, customers)[0]?.customerId).toBe(
      "c2",
    );
  });
  it("needs a customer", () => {
    expect(parseCustomerPricesForm({ phone: "01701234567", customerId: "" }, []).ok).toBe(false);
  });
});
