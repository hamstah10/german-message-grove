import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/admin.server";
import { loadAdminEsim, loadShopCatalogue, setEsimPlanHidden, setEsimPlanPrice } from "@/lib/esim-admin.server";
import { EsimProviderError, getEsimInfo, listEsimOrders, readEsimCustomer, readEsimDetails } from "@/lib/esim-provider.server";
import type { EsimVariant, ProviderId } from "@/lib/esim-providers/types";
import { customerOrderSchema, manualEsimSaleSchema, customerRequestSchema, esimLookupSchema, esimQuestionSchema, CUSTOMER_REQUEST_TARGETS, ownCustomerSchema, ownEsimSchema, ownNumberSchema, type EsimAnswer, type EsimLookupResult } from "@/lib/esim-account";
import { addOwnEsim, addOwnNumber, removeOwnNumber, clearCustomerOrder, clearEsimRequest, settleCustomerWish, createCustomerLink, createOwnCustomer, deleteOwnCustomer, fetchCustomerProfile, loadOwnCustomers, placeCustomerOrder, removeOwnEsim, requestEsimChange, revokeCustomerLink, setCustomerCredit, withdrawCustomerOrder, withdrawEsimRequest } from "@/lib/esim-customers.server";
import { bookTopupSchema, customerCreditSchema, settleWishSchema, topupSchema } from "@/lib/customer-credit";
import { addCustomerTopup, bookCustomerTopup, clearCustomerTopup, deleteTopupIncome, loadTopupIncome, markCustomerTopupRedeemed, withdrawCustomerTopup } from "@/lib/esim-customers.server";
import { answerEsimQuestion } from "@/lib/esim-assistant.server";
import { addManualEsimSale, deleteManualEsimSale, fetchPrivateEsim, loadEsimSales, orderOwnerFirstyEsim, retryEsimOrder, startEsimCheckout } from "@/lib/esim-orders.server";
import { ESIM_PLAN_ID_PATTERN, FIRSTY_PLAN_ID_PATTERN, FIRSTY_SANDBOX_WARNING, esimBookable, type EsimPlan } from "@/lib/esim-rules";
import { isRampexConfigured } from "@/lib/rampex.server";
import { MIN_PRICE_CENTS } from "@/lib/sms-rules";

export interface EsimCatalogue {
  plans: EsimPlan[];
  /** True while the list is example data because no provider access is connected yet. */
  demo: boolean;
  unavailable: boolean;
  /** True when a visitor can really buy: live tariffs and a working payment method. */
  bookable: boolean;
}

/** Public eSIM catalogue: sale prices only, the purchase cost never leaves the server. */
export const getEsimCatalogue = createServerFn({ method: "GET" }).handler(async (): Promise<EsimCatalogue> => {
  try {
    // Without the owner's settings nothing is shown: a hidden plan or a standard price must not slip out.
    // Sale plans only: neither the purchase cost nor the provider of a plan leaves the server.
    const { entries, demo } = await loadShopCatalogue();
    return {
      plans: entries.map((entry) => entry.shown),
      demo,
      unavailable: false,
      bookable: esimBookable({ demo, paymentAvailable: isRampexConfigured() }),
    };
  } catch (error) {
    console.error("[esim] catalogue unavailable", error);
    return { plans: [], demo: false, unavailable: true, bookable: false };
  }
});

// The functions below check the admin role on the server; the page guard only protects the screen.
const planId = z.string().min(1).max(200);

export const getAdminEsim = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadAdminEsim(context.supabase);
  });

export const setEsimPlanPriceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ planId, priceCents: z.number().int().min(MIN_PRICE_CENTS).max(1_000_000).nullable() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setEsimPlanPrice(context.supabase, data.planId, data.priceCents);
  });

export const setEsimPlanHiddenFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ planId, hidden: z.boolean() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setEsimPlanHidden(context.supabase, data.planId, data.hidden);
  });

const rowId = (data: unknown) => z.object({ id: z.string().uuid() }).parse(data);

export const getOwnEsimCustomers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadOwnCustomers(context.supabase);
  });

export const createOwnEsimCustomerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => ownCustomerSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return createOwnCustomer(context.supabase, data);
  });

export const deleteOwnEsimCustomerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return deleteOwnCustomer(context.supabase, data.id);
  });

export const setCustomerCreditFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => customerCreditSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setCustomerCredit(context.supabase, data);
  });

export const addOwnEsimFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => ownEsimSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return addOwnEsim(context.supabase, data);
  });

export const removeOwnEsimFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return removeOwnEsim(context.supabase, data.id);
  });

export const createOwnCustomerLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return createCustomerLink(context.supabase, data.id);
  });

export const revokeOwnCustomerLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return revokeCustomerLink(context.supabase, data.id);
  });

export const addOwnNumberFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => ownNumberSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return addOwnNumber(context.supabase, data);
  });

export const removeOwnNumberFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return removeOwnNumber(context.supabase, data.id);
  });

export const clearOwnEsimRequestFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid(), target: z.enum(CUSTOMER_REQUEST_TARGETS).default("esim") }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return clearEsimRequest(context.supabase, data.id, data.target);
  });

/** Closes an extend or cancel wish and deducts the owner's amount from the customer's credit. */
export const settleCustomerWishFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => settleWishSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return settleCustomerWish(context.supabase, data);
  });

export const clearOwnCustomerOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return clearCustomerOrder(context.supabase, data.id);
  });

export const clearCustomerTopupFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return clearCustomerTopup(context.supabase, data.id);
  });

/** Books income without confirming redemption. */
export const bookCustomerTopupFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => bookTopupSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return bookCustomerTopup(context.supabase, data);
  });

export const markCustomerTopupRedeemedFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return markCustomerTopupRedeemed(context.supabase, data.id);
  });

export const deleteTopupIncomeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(rowId)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return deleteTopupIncome(context.supabase, data.id);
  });

export const getTopupIncome = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadTopupIncome(context.supabase);
  });

/** Public by token: the customer hands in a paysafe code. Only stored for the owner. */
export const addCustomerTopupFn = createServerFn({ method: "POST" })
  .inputValidator((data) => topupSchema.parse(data))
  .handler(async ({ data }) => addCustomerTopup(data));

export const withdrawCustomerTopupFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ token: z.string().min(1).max(100), topupId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => withdrawCustomerTopup(data.token, data.topupId));

/** Public by token: the customer orders a new package or number. Only recorded for the owner. */
export const placeCustomerOrderFn = createServerFn({ method: "POST" })
  .inputValidator((data) => customerOrderSchema.parse(data))
  .handler(async ({ data }) => placeCustomerOrder(data));

export const withdrawCustomerOrderFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ token: z.string().min(1).max(100), orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => withdrawCustomerOrder(data.token, data.orderId));

/** Public by token: the customer's profile. */
export const getCustomerProfile = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ token: z.string().min(1).max(100) }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchCustomerProfile(data.token);
  });

/** Public by token: records a wish for one of the customer's own eSIMs. */
export const requestCustomerEsimChangeFn = createServerFn({ method: "POST" })
  .inputValidator((data) => customerRequestSchema.parse(data))
  .handler(async ({ data }) => requestEsimChange(data.token, data.simId, data.request, data.target));

export const withdrawCustomerEsimRequestFn = createServerFn({ method: "POST" })
  .inputValidator((data) => customerRequestSchema.omit({ request: true }).parse(data))
  .handler(async ({ data }) => withdrawEsimRequest(data.token, data.simId, data.target));

export const getAdminEsimOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    // Both providers' accounts in one list; a failure at one of them is named and never hides the other.
    const read = async (provider: ProviderId) => {
      try {
        const result = await listEsimOrders(provider);
        return { ...result, failed: false, orders: result.orders.map((order) => ({ ...order, provider, variant: order.variant ?? null })) };
      } catch {
        return { orders: [], demo: false, truncated: false, failed: true };
      }
    };
    const [legacy, firsty] = await Promise.all([read("legacy"), read("firsty")]);
    if (legacy.failed && firsty.failed) return { ok: false as const, error: "Die eSIM-Bestellübersicht konnte nicht abgerufen werden. Bitte erneut versuchen." };
    return {
      ok: true as const,
      orders: [...legacy.orders, ...firsty.orders],
      demo: legacy.demo,
      firstyDemo: firsty.demo,
      truncated: legacy.truncated || firsty.truncated,
      failedProviders: [...(legacy.failed ? ["legacy" as const] : []), ...(firsty.failed ? ["firsty" as const] : [])],
    };
  });

/** One eSIM at the second provider, addressed by its two references. Read only. */
export const lookupAdminFirstyEsim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => {
    const reference = z.string().trim().regex(/^[\w.:-]{1,100}$/);
    return z.object({ profileReference: reference, esimReference: reference, variant: z.enum(["sandbox", "travel_ota"]).nullable().default(null) }).parse(data);
  })
  .handler(async ({ data, context }): Promise<EsimLookupResult> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      const esim = await getEsimInfo({ provider: "firsty", profileReference: data.profileReference, esimReference: data.esimReference });
      return { ok: true, kind: "esim", esim, demo: false, ...(data.variant === "sandbox" ? { warning: FIRSTY_SANDBOX_WARNING } : {}) };
    } catch {
      return { ok: false, error: "Die Angaben konnten bei Firsty nicht abgerufen werden. Bitte erneut versuchen." };
    }
  });

const esimVariant = z.enum(["sandbox", "travel_ota"]);

/** The owner orders an eSIM at the second provider. Sandbox unless real eSIMs are allowed and he picked travel_ota. */
export const orderFirstyEsimFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ planId: z.string().regex(FIRSTY_PLAN_ID_PATTERN).max(100), variant: esimVariant, confirmOrder: z.literal(true) }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const variant: EsimVariant = data.variant;
    return orderOwnerFirstyEsim({ planId: data.planId, variant });
  });

export const lookupAdminEsim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => esimLookupSchema.parse(data))
  .handler(async ({ data, context }): Promise<EsimLookupResult> => {
    await assertAdmin(context.supabase, context.userId);
    try {
      return data.kind === "customer"
        ? { ok: true, kind: "customer", ...await readEsimCustomer(data.value) }
        : { ok: true, kind: "esim", ...await readEsimDetails(data.value) };
    } catch (error) {
      return { ok: false, error: error instanceof EsimProviderError && error.status === 404
        ? "Nicht gefunden. Bitte die Kennung prüfen; ohne Zugangsschlüssel ist nur das angezeigte Beispiel abrufbar."
        : "Die Angaben konnten nicht abgerufen werden. Bitte die Kennung prüfen oder erneut versuchen." };
    }
  });

/** The owner asks a question; a model answers it from the read-only account data. */
export const askAdminEsim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => esimQuestionSchema.parse(data))
  .handler(async ({ data, context }): Promise<EsimAnswer> => {
    await assertAdmin(context.supabase, context.userId);
    return answerEsimQuestion(data);
  });

/** Public: starts an eSIM purchase. The price is taken from the live list on the server. */
export const createEsimCheckout = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z.object({
      planId: z.string().regex(ESIM_PLAN_ID_PATTERN),
      email: z.string().trim().toLowerCase().email().max(255),
      // No payment without accepted terms.
      acceptedRules: z.literal(true),
    }).parse(data),
  )
  .handler(async ({ data }) => startEsimCheckout({ planId: data.planId, email: data.email }));

/** Public by token: the buyer's private eSIM page. */
export const getPrivateEsim = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ token: z.string().min(1).max(100) }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchPrivateEsim(data.token);
  });

export const getAdminEsimSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadEsimSales(context.supabase);
  });

export const addManualEsimSaleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => manualEsimSaleSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return addManualEsimSale(data);
  });

export const deleteManualEsimSaleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return deleteManualEsimSale(data.id);
  });

export const retryEsimOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string().uuid(), confirmRealPurchase: z.literal(true), variant: esimVariant.optional() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return retryEsimOrder(data.orderId, data.variant);
  });
