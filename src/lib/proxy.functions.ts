import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/admin.server";
import { proxyCheckoutSchema } from "@/lib/proxy-shop";
import { MIN_PRICE_CENTS } from "@/lib/sms-rules";
import {
  loadAdminProxy,
  storeProxySetting,
  t7,
  t7ErrorMessage,
  type T7Order,
  type T7Quote,
  type T7Transaction,
} from "@/lib/t7proxy.server";

// Every function here checks the admin role on the server. Buying and renewing spend the owner's T7Proxy wallet.

type Fail = { ok: false; error: string };

export const getAdminProxy = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadAdminProxy(context.supabase);
  });

const productId = z.number().int().positive();

export const setProxyPlanPriceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        productId,
        priceCents: z.number().int().min(MIN_PRICE_CENTS).max(1_000_000).nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return storeProxySetting(
      context.supabase,
      data.productId,
      data.priceCents == null
        ? { price_cents: null, hidden: true }
        : { price_cents: data.priceCents },
    );
  });

export const setProxyPlanHiddenFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ productId, hidden: z.boolean() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return storeProxySetting(context.supabase, data.productId, { hidden: data.hidden });
  });

export const quoteProxyFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        productId,
        quantity: z.number().int().min(1).max(1000).optional(),
        days: z.number().int().min(1).max(365).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }): Promise<{ ok: true; quote: T7Quote } | Fail> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      return { ok: true, quote: await t7.quote(data.productId, data.quantity, data.days) };
    } catch (error) {
      return { ok: false, error: t7ErrorMessage(error) };
    }
  });

export const buyProxyFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        productId,
        quantity: z.number().int().min(1).max(1000),
        days: z.number().int().min(1).max(365).optional(),
        expectedTotalUsd: z.number().positive(),
        autoRenew: z.boolean(),
        protocol: z.enum(["HTTPS", "SOCKS5"]).optional(),
        requestKey: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
        confirm: z.literal(true),
      })
      .parse(data),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: true; order: T7Order; alreadyPlaced: boolean } | Fail> => {
      await assertAdmin(context.supabase, context.userId);
      try {
        const result = await t7.buy({
          product_id: data.productId,
          quantity: data.quantity,
          days: data.days,
          auto_renew: data.autoRenew,
          protocol: data.protocol,
          expected_total_usd: data.expectedTotalUsd,
          request_key: data.requestKey,
        });
        return { ok: true, order: result.order, alreadyPlaced: result.already_placed };
      } catch (error) {
        return { ok: false, error: t7ErrorMessage(error) };
      }
    },
  );

export const getProxyOrdersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ includeExpired: z.boolean() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true; orders: T7Order[] } | Fail> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      return { ok: true, orders: await t7.orders(data.includeExpired) };
    } catch (error) {
      return { ok: false, error: t7ErrorMessage(error) };
    }
  });

const orderId = z.number().int().positive();

export const renewProxyOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        orderId,
        requestKey: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
        confirm: z.literal(true),
      })
      .parse(data),
  )
  .handler(async ({ data, context }): Promise<{ ok: true } | Fail> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      await t7.renew(data.orderId, data.requestKey);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: t7ErrorMessage(error) };
    }
  });

export const setProxyAutoRenewFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId, on: z.boolean() }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true } | Fail> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      await t7.autoRenew(data.orderId, data.on);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: t7ErrorMessage(error) };
    }
  });

export const exportProxyListFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId, protocol: z.enum(["http", "socks5"]) }).parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true; text: string } | Fail> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      return { ok: true, text: await t7.exportList(data.orderId, data.protocol) };
    } catch (error) {
      return { ok: false, error: t7ErrorMessage(error) };
    }
  });

export const getProxyTransactionsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ ok: true; balanceUsd: number; transactions: T7Transaction[] } | Fail> => {
      await assertAdmin(context.supabase, context.userId);
      try {
        const result = await t7.transactions();
        return { ok: true, balanceUsd: result.balance_usd, transactions: result.transactions };
      } catch (error) {
        return { ok: false, error: t7ErrorMessage(error) };
      }
    },
  );

// ---- Shop. Public functions check the private link token on every call. ----

export const getProxyShopFn = createServerFn({ method: "GET" }).handler(async () => {
  const { loadProxyShop } = await import("@/lib/proxy-orders.server");
  return loadProxyShop();
});

export const createProxyCheckoutFn = createServerFn({ method: "POST" })
  .inputValidator((data) => proxyCheckoutSchema.parse(data))
  .handler(async ({ data }) => {
    const { startProxyCheckout } = await import("@/lib/proxy-orders.server");
    return startProxyCheckout({
      productId: data.productId,
      quantity: data.quantity,
      email: data.email,
    });
  });

export const getPrivateProxyFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ token: z.string().min(1).max(100) }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { fetchPrivateProxy } = await import("@/lib/proxy-orders.server");
    return fetchPrivateProxy(data.token);
  });

export const getProxySalesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadProxySales } = await import("@/lib/proxy-orders.server");
    return loadProxySales(context.supabase, context.userId);
  });

export const retryProxyOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { retryProxyOrder } = await import("@/lib/proxy-orders.server");
    return retryProxyOrder(context.supabase, context.userId, data.id);
  });
