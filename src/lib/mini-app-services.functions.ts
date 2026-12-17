import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { miniAppServiceSchema } from "@/lib/mini-app-services";
import { loadMiniAppServices, saveMiniAppService } from "@/lib/mini-app-services.server";

export const getMiniAppServicesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMiniAppServices(context.supabase, context.userId));

export const saveMiniAppServiceFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => miniAppServiceSchema.parse(data))
  .handler(({ data, context }) => saveMiniAppService(context.supabase, context.userId, data));
