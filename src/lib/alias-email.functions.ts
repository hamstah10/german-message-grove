import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { setResponseHeader } from "@tanstack/react-start/server";

import { aliasCheckoutSchema, aliasMailSchema, aliasPriceSchema, createAliasSchema, privateAliasMailSchema, profileAliasMailSchema, profileAliasSchema } from "@/lib/alias-email";
import {
  fetchPrivateAlias, fetchPrivateAliasInbox, fetchPrivateAliasMail, fetchProfileAliasInbox, fetchProfileAliasMail,
  loadAliasOrders, loadAliasShop, retryAliasOrder, setAliasPrice, startAliasCheckout,
} from "@/lib/alias-orders.server";
import {
  createCustomerAlias, deleteAliasMail, deleteCustomerAlias, loadAliasEndings, loadAliasInbox, loadAliasMailBody, loadCustomerAliases,
} from "@/lib/alias-email.server";

const aliasRef = z.object({ aliasId: z.string().uuid() });

export const getAliasesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ customerId: z.string().uuid().nullish() }).parse(data ?? {}))
  .handler(({ data, context }) => loadCustomerAliases(context.supabase, context.userId, data.customerId ?? null));

export const getAliasEndingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadAliasEndings(context.supabase, context.userId));

export const createAliasFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => createAliasSchema.parse(data))
  .handler(({ data, context }) => createCustomerAlias(context.supabase, context.userId, data));

export const deleteAliasFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => aliasRef.parse(data))
  .handler(({ data, context }) => deleteCustomerAlias(context.supabase, context.userId, data.aliasId));

export const getAliasInboxFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => aliasRef.parse(data))
  .handler(({ data, context }) => loadAliasInbox(context.supabase, context.userId, data.aliasId));

export const getAliasMailBodyFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => aliasMailSchema.parse(data))
  .handler(({ data, context }) => loadAliasMailBody(context.supabase, context.userId, data));

export const deleteAliasMailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => aliasMailSchema.parse(data))
  .handler(({ data, context }) => deleteAliasMail(context.supabase, context.userId, data));

// --- Shop booking and private views. Public functions check the private link token on every call. ---

export const getAliasShopFn = createServerFn({ method: "GET" }).handler(() => loadAliasShop());

export const createAliasCheckoutFn = createServerFn({ method: "POST" })
  .inputValidator((data) => aliasCheckoutSchema.parse(data))
  .handler(({ data }) => startAliasCheckout({ durationHours: data.durationHours, email: data.email }));

const tokenOnly = z.object({ token: z.string().min(1).max(100) });

export const getPrivateAliasFn = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenOnly.parse(data))
  .handler(({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchPrivateAlias(data.token);
  });

export const getPrivateAliasInboxFn = createServerFn({ method: "POST" })
  .inputValidator((data) => tokenOnly.parse(data))
  .handler(({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchPrivateAliasInbox(data.token);
  });

export const getPrivateAliasMailFn = createServerFn({ method: "POST" })
  .inputValidator((data) => privateAliasMailSchema.parse(data))
  .handler(({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchPrivateAliasMail(data.token, data.messageId);
  });

export const getProfileAliasInboxFn = createServerFn({ method: "POST" })
  .inputValidator((data) => profileAliasSchema.parse(data))
  .handler(({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchProfileAliasInbox(data.token, data.aliasId);
  });

export const getProfileAliasMailFn = createServerFn({ method: "POST" })
  .inputValidator((data) => profileAliasMailSchema.parse(data))
  .handler(({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchProfileAliasMail(data.token, data.aliasId, data.messageId);
  });

export const setAliasPriceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => aliasPriceSchema.parse(data))
  .handler(({ data, context }) => setAliasPrice(context.supabase, context.userId, data));

export const getAliasOrdersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadAliasOrders(context.supabase, context.userId));

export const retryAliasOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(({ data, context }) => retryAliasOrder(context.supabase, context.userId, data.orderId));
