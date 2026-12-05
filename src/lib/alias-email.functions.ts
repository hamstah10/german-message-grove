import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aliasMailSchema, createAliasSchema } from "@/lib/alias-email";
import {
  createCustomerAlias, deleteAliasMail, deleteCustomerAlias, loadAliasInbox, loadAliasMailBody, loadCustomerAliases,
} from "@/lib/alias-email.server";

const aliasRef = z.object({ aliasId: z.string().uuid() });

export const getAliasesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ customerId: z.string().uuid().nullish() }).parse(data ?? {}))
  .handler(({ data, context }) => loadCustomerAliases(context.supabase, context.userId, data.customerId ?? null));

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
