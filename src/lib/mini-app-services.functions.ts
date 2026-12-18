import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { miniAppCustomerPricesSchema, miniAppServiceSchema } from "@/lib/mini-app-services";
import {
  deleteMiniAppCustomerPrices,
  loadMiniAppAllowList,
  loadMiniAppCustomerPrices,
  loadMiniAppOrders,
  loadMiniAppServices,
  saveMiniAppCustomerPrices,
  saveMiniAppService,
} from "@/lib/mini-app-services.server";

export const getMiniAppServicesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMiniAppServices(context.supabase, context.userId));

export const saveMiniAppServiceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => miniAppServiceSchema.parse(data))
  .handler(({ data, context }) => saveMiniAppService(context.supabase, context.userId, data));

export const getMiniAppOrdersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMiniAppOrders(context.supabase, context.userId));

export const getMiniAppAllowListFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMiniAppAllowList(context.supabase, context.userId));

export const getMiniAppCustomerPricesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMiniAppCustomerPrices(context.supabase, context.userId));

export const saveMiniAppCustomerPricesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => miniAppCustomerPricesSchema.parse(data))
  .handler(({ data, context }) =>
    saveMiniAppCustomerPrices(context.supabase, context.userId, data),
  );

export const deleteMiniAppCustomerPricesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => miniAppCustomerPricesSchema.pick({ phone: true }).parse(data))
  .handler(({ data, context }) =>
    deleteMiniAppCustomerPrices(context.supabase, context.userId, data.phone),
  );
