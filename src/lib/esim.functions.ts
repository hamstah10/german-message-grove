import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/admin.server";
import { loadAdminEsim, loadEsimSettings, setEsimPlanHidden, setEsimPlanPrice } from "@/lib/esim-admin.server";
import { EsimProviderError, listEsimOrders, listProviderPlans, readEsimCustomer, readEsimDetails } from "@/lib/esim-provider.server";
import { esimLookupSchema, esimQuestionSchema, type EsimAnswer, type EsimLookupResult } from "@/lib/esim-account";
import { answerEsimQuestion } from "@/lib/esim-assistant.server";
import { parseProviderPlan, shopEsimPlan, type EsimPlan } from "@/lib/esim-rules";
import { createPublicClient } from "@/lib/shop.server";
import { MIN_PRICE_CENTS } from "@/lib/sms-rules";

export interface EsimCatalogue {
  plans: EsimPlan[];
  /** True while the list is example data because no provider access is connected yet. */
  demo: boolean;
  unavailable: boolean;
}

/** Public eSIM catalogue: sale prices only, the purchase cost never leaves the server. */
export const getEsimCatalogue = createServerFn({ method: "GET" }).handler(async (): Promise<EsimCatalogue> => {
  try {
    // Without the owner's settings nothing is shown: a hidden plan or a standard price must not slip out.
    const [{ plans, demo }, settings] = await Promise.all([listProviderPlans(), loadEsimSettings(createPublicClient())]);
    return {
      plans: plans.flatMap((plan) => {
        const parsed = parseProviderPlan(plan);
        const shown = parsed && shopEsimPlan(parsed, settings.get(parsed.id));
        return shown ? [shown] : [];
      }),
      demo,
      unavailable: false,
    };
  } catch (error) {
    console.error("[esim] catalogue unavailable", error);
    return { plans: [], demo: false, unavailable: true };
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

export const getAdminEsimOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    try {
      return { ok: true as const, ...await listEsimOrders() };
    } catch {
      return { ok: false as const, error: "Die eSIM-Bestellübersicht konnte nicht abgerufen werden. Bitte erneut versuchen." };
    }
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
