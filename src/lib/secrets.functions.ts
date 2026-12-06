import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { whitelabelInquirySchema } from "@/lib/secrets";

export const submitWhitelabelInquiryFn = createServerFn({ method: "POST" })
  .inputValidator((data) => whitelabelInquirySchema.parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const fingerprintSecret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    if (!fingerprintSecret) return { ok: false as const, error: "Die Anfrage konnte gerade nicht gesendet werden." };
    const { submitWhitelabelInquiry } = await import("@/lib/secrets.server");
    return submitWhitelabelInquiry(data, getRequest(), fingerprintSecret);
  });

export const getWhitelabelInquiriesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { loadWhitelabelInquiries } = await import("@/lib/secrets.server");
    return loadWhitelabelInquiries(context.supabase, context.userId);
  });
