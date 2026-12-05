import { afterEach, describe, expect, it, vi } from "vitest";
import { canPlaceCustomerOrder, manualEsimSaleSchema, canRequestEsimChange, customerOrderSchema, customerRequestSchema, MAX_OPEN_CUSTOMER_ORDERS, esimInfoSchema, esimLookupSchema, ownCustomerSchema, ownEsimSchema, ownNumberSchema } from "@/lib/esim-account";
import { listEsimOrders, readEsimCustomer, readEsimDetails } from "@/lib/esim-provider.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("owner-recorded customers and eSIMs", () => {
  const customerId = "3f0c2a1e-5b7d-4c8e-9a10-1b2c3d4e5f60";
  it("needs a name; e-mail and note are optional but an e-mail must be valid", () => {
    expect(ownCustomerSchema.parse({ name: "  Max Muster ", email: "", note: "" })).toEqual({ name: "Max Muster", email: null, note: null });
    expect(ownCustomerSchema.safeParse({ name: "   ", email: "", note: "" }).success).toBe(false);
    expect(ownCustomerSchema.safeParse({ name: "Max", email: "max-at-example", note: "" }).success).toBe(false);
    expect(ownCustomerSchema.parse({ name: "Max", email: " max@example.com ", note: "" }).email).toBe("max@example.com");
  });
  it("a customer may ask to extend or cancel, and only once per eSIM until it is done", () => {
    const wish = { token: "t".repeat(43), simId: customerId };
    expect(customerRequestSchema.safeParse({ ...wish, request: "extend" }).success).toBe(true);
    expect(customerRequestSchema.safeParse({ ...wish, request: "cancel" }).success).toBe(true);
    expect(customerRequestSchema.safeParse({ ...wish, request: "delete" }).success).toBe(false);
    expect(canRequestEsimChange(null)).toBe(true);
    expect(canRequestEsimChange("extend")).toBe(false);
  });
  it("a customer may order a new eSIM package or SMS number with an optional message, up to the open-order limit", () => {
    const order = { token: "t".repeat(43), itemId: customerId, note: "" };
    expect(customerOrderSchema.parse({ ...order, kind: "esim" }).note).toBeNull();
    expect(customerOrderSchema.parse({ ...order, kind: "sms_number", note: " ab Montag " }).note).toBe("ab Montag");
    expect(customerOrderSchema.safeParse({ ...order, kind: "voucher" }).success).toBe(false);
    expect(customerOrderSchema.safeParse({ ...order, kind: "esim", itemId: "" }).success).toBe(false);
    expect(customerOrderSchema.safeParse({ ...order, kind: "esim", note: "x".repeat(1001) }).success).toBe(false);
    expect(MAX_OPEN_CUSTOMER_ORDERS).toBe(10);
    expect(canPlaceCustomerOrder(9)).toBe(true);
    expect(canPlaceCustomerOrder(10)).toBe(false);
  });
  it("a hand-recorded sale needs buyer, duration and a sale price; data volume, purchase cost, ICCID and date are optional", () => {
    const sale = { buyer: " Max Muster ", region: "eu", days: "30", gb: "", priceCents: "20", costCents: "", iccid: "", soldOn: "" };
    expect(manualEsimSaleSchema.parse(sale)).toEqual({ buyer: "Max Muster", region: "eu", days: 30, gb: null, priceCents: 2000, costCents: 0, iccid: null, soldOn: null });
    expect(manualEsimSaleSchema.parse({ ...sale, gb: "1,5", costCents: "9,50", iccid: "8948 6500 0003 4848 920", soldOn: "2026-12-01" }))
      .toMatchObject({ gb: 1.5, costCents: 950, iccid: "8948650000034848920", soldOn: "2026-12-01" });
    for (const bad of [{ buyer: " " }, { region: "us" }, { days: "0" }, { days: "abc" }, { gb: "0" }, { priceCents: "" }, { priceCents: "0,10" }, { costCents: "-1" }, { iccid: "123" }, { soldOn: "2999-01-01" }]) {
      expect(manualEsimSaleSchema.safeParse({ ...sale, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it("a customer can also hold SMS numbers, and a wish may be about an eSIM or a number", () => {
    const blank = { customerId, planLabel: "", validUntil: "", note: "" };
    const number = ownNumberSchema.parse({ ...blank, phoneNumber: "+44 7700-900 123" });
    expect(number.phoneNumber).toBe("+447700900123");
    expect(ownNumberSchema.parse(number)).toEqual(number);
    expect(ownNumberSchema.safeParse({ ...blank, phoneNumber: "12345" }).success).toBe(false);
    expect(ownNumberSchema.safeParse({ ...blank, phoneNumber: "keine Nummer" }).success).toBe(false);
    const wish = { token: "t".repeat(43), simId: customerId, request: "extend" };
    expect(customerRequestSchema.parse(wish).target).toBe("esim");
    expect(customerRequestSchema.parse({ ...wish, target: "number" }).target).toBe("number");
    expect(customerRequestSchema.safeParse({ ...wish, target: "order" }).success).toBe(false);
  });
  it("a checked entry passes the same check again on the server", () => {
    const customer = ownCustomerSchema.parse({ name: "Max", email: "", note: "" });
    expect(ownCustomerSchema.parse(customer)).toEqual(customer);
    const esim = ownEsimSchema.parse({ customerId, iccid: "8949 0000 0000 0000 123", planLabel: "", validUntil: "", note: "" });
    expect(ownEsimSchema.parse(esim)).toEqual(esim);
  });
  it("accepts only an ICCID of 18–22 digits, written with or without spaces", () => {
    const blank = { customerId, planLabel: "", validUntil: "", note: "" };
    expect(ownEsimSchema.parse({ ...blank, iccid: "8949 0000 0000 0000 123" }).iccid).toBe("8949000000000000123");
    expect(ownEsimSchema.safeParse({ ...blank, iccid: "12345678901234567" }).success).toBe(false);
    expect(ownEsimSchema.safeParse({ ...blank, iccid: "+4915112345678" }).success).toBe(false);
    expect(ownEsimSchema.safeParse({ ...blank, iccid: "89490000000000001234567" }).success).toBe(false);
    expect(ownEsimSchema.safeParse({ ...blank, iccid: "8949000000000000123", validUntil: "31.12.2027" }).success).toBe(false);
    expect(ownEsimSchema.parse({ ...blank, iccid: "8949000000000000123", validUntil: "2027-12-31" }).validUntil).toBe("2027-12-31");
  });
});

describe("eSIM support reads", () => {
  it("keeps an unassigned number empty rather than using the ICCID as a phone number", () => {
    expect(esimInfoSchema.parse({ iccid: "8900000000000000001", msisdn: null }).msisdn).toBeNull();
    expect(esimInfoSchema.parse({ iccid: "8900000000000000001", msisdn: "48123456789" }).msisdn).toBe("48123456789");
  });
  it("omits activation secrets and unknown provider fields from support responses", () => {
    const result = esimInfoSchema.parse({ iccid: "8900000000000000001", qrcode: "private-activation", esim_passport: "private-link", imsi: "internal" });
    expect(result).not.toHaveProperty("qrcode");
    expect(result).not.toHaveProperty("esim_passport");
    expect(result).not.toHaveProperty("imsi");
  });
  it("accepts only numeric customer IDs and complete ICCIDs", () => {
    expect(esimLookupSchema.safeParse({ kind: "customer", value: "1001" }).success).toBe(true);
    expect(esimLookupSchema.safeParse({ kind: "customer", value: "1001&token=other" }).success).toBe(false);
    expect(esimLookupSchema.safeParse({ kind: "esim", value: "1001" }).success).toBe(false);
    expect(esimLookupSchema.safeParse({ kind: "esim", value: "8900000000000000001" }).success).toBe(true);
  });
  it("without access uses matching synthetic orders, customers and eSIMs without network calls", async () => {
    vi.stubEnv("UDC_ESIM_PARTNER_API_KEY", "");
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    const history = await listEsimOrders();
    const order = history.orders[0];
    if (!order?.user_id) throw new Error("Expected example order with customer");
    const { customer, demo } = await readEsimCustomer(order.user_id);
    const { esim } = await readEsimDetails(order.iccid);
    expect(history.demo).toBe(true); expect(demo).toBe(true);
    expect(customer.esims[0]?.iccid).toBe(order.iccid);
    expect(esim.data_left_mb).toBe(4096);
    expect(network).not.toHaveBeenCalled();
    await expect(readEsimCustomer("9999")).rejects.toMatchObject({ status: 404 });
  });
  it("live support uses only documented read endpoints through the gateway", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "unit-test"); vi.stubEnv("UDC_ESIM_PARTNER_API_KEY", "unit-test");
    const fetchMock = vi.fn().mockImplementation(async (url: URL) => {
      const path = url.pathname;
      const body = path.endsWith("/orders") ? [] : path.endsWith("/user") ? { id: "1001", email: "test@example.com", esims: [] } : { iccid: "8900000000000000001" };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    await listEsimOrders(); await readEsimCustomer("1001"); await readEsimDetails("8900000000000000001");
    expect(fetchMock.mock.calls.map((args) => String(args[0]))).toEqual([
      "https://connector-gateway.lovable.dev/udc_esim_partner/orders",
      "https://connector-gateway.lovable.dev/udc_esim_partner/user?user_id=1001",
      "https://connector-gateway.lovable.dev/udc_esim_partner/sim_info?iccid=8900000000000000001",
    ]);
  });
});