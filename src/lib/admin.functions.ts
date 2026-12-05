import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assertAdmin,
  buyOwnerNumber,
  cancelOrderNumber,
  claimMailbox,
  deleteMail,
  deleteOffer,
  deleteOrder,
  importAllOffers,
  loadDashboard,
  loadMailBody,
  loadMailbox,
  loadMailList,
  loadNumberInbox,
  loadProviderPricing,
  reissueLink,
  renewOrderNumber,
  retryOrder,
  revokeLink,
  saveOffer,
  setOfferActive,
  setOfferPrice,
  setOrderDetails,
  setServiceVerifyLink,
} from "./admin.server";
import {
  DURATIONS,
  MIN_PRICE_CENTS,
  NUMBER_TYPES,
  ORDER_NOTE_MAX,
  parseExternalLink,
  RENEW_PACKAGES,
} from "./sms-rules";

// Every function here checks the admin role on the server; the page guard only protects the screen.

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadDashboard(context.supabase);
  });

export const getProviderPricing = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadProviderPricing();
  });

const offerSchema = z.object({
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  numberType: z.enum(NUMBER_TYPES),
  duration: z.enum(DURATIONS),
  priceCents: z.number().int().min(MIN_PRICE_CENTS).max(1_000_000),
});

export const saveOfferFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => offerSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return saveOffer(context.supabase, data);
  });

export const importAllOffersFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({ markupPercent: z.number().int().min(0).max(500), overwritePrices: z.boolean() })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return importAllOffers(context.supabase, data);
  });

export const setOfferActiveFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ offerId: z.string().uuid(), active: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setOfferActive(context.supabase, data);
  });

export const setOfferPriceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        offerId: z.string().uuid(),
        priceCents: z.number().int().min(MIN_PRICE_CENTS).max(1_000_000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setOfferPrice(context.supabase, data);
  });

export const deleteOfferFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ offerId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return deleteOffer(context.supabase, data.offerId);
  });

export const retryOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ orderId: z.string().uuid(), confirmRealPurchase: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return retryOrder(data);
  });

export const renewNumberFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        numberId: z.number().int().positive(),
        renewPackage: z.enum(RENEW_PACKAGES),
        actionId: z.string().uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return renewOrderNumber(data);
  });

export const cancelNumberFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ numberId: z.number().int().positive(), actionId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return cancelOrderNumber(data);
  });

export const reissueLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return reissueLink(data.orderId);
  });

export const revokeLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return revokeLink(data.orderId);
  });

export const setOrderDetailsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({
      orderId: z.string().uuid(),
      email: z.string().trim().toLowerCase().email().max(255),
      note: z.string().trim().max(ORDER_NOTE_MAX).transform((value) => value || null),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setOrderDetails(data.orderId, data.email, data.note);
  });

export const deleteOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return deleteOrder(data.orderId);
  });

export const getNumberInboxFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ numberId: z.number().int().positive() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadNumberInbox(data.numberId);
  });

const numberIdSchema = z.object({ numberId: z.number().int().positive() });

export const getMailboxFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => numberIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadMailbox(data.numberId);
  });

export const claimMailboxFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    numberIdSchema.extend({ localPart: z.string().trim().min(1).max(100) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return claimMailbox(data);
  });

export const getMailListFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => numberIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadMailList(data.numberId);
  });

export const getMailBodyFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    numberIdSchema.extend({ messageId: z.number().int().positive() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return loadMailBody(data);
  });

export const deleteMailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    numberIdSchema.extend({ messageId: z.number().int().positive() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return deleteMail(data);
  });

export const buyOwnerNumberFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        countryCode: z.string().regex(/^[A-Z]{2}$/),
        numberType: z.enum(NUMBER_TYPES),
        duration: z.enum(DURATIONS),
        expectedPriceUsd: z.number().positive().max(10_000),
        actionId: z.string().uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return buyOwnerNumber(data);
  });

export const setServiceVerifyLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ url: z.string().max(600).nullable() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.url === null) return setServiceVerifyLink(context.supabase, null);
    const link = parseExternalLink(data.url);
    if (!link.ok) return link;
    return setServiceVerifyLink(context.supabase, link.url);
  });
