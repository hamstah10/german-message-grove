import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { assertAdmin } from "./admin.server";
import { installfuxTopupSchema } from "./installfux";
import { listInstallfuxCustomers, topupInstallfuxSim } from "./installfux.server";

// Owner only: the admin role is checked on the server for every call.

export const getInstallfuxCustomersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return listInstallfuxCustomers();
  });

export const topupInstallfuxSimFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => installfuxTopupSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return topupInstallfuxSim(data);
  });
