import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { assertAdmin } from "@/lib/admin.server";
import type { WhitelabelInquiry, WhitelabelInquiryInput } from "@/lib/secrets";

type UserClient = SupabaseClient<Database>;
export type InquiryResult = { ok: true } | { ok: false; error: string };

const MAX_INQUIRIES_PER_HOUR = 5;

async function fingerprintRequest(request: Request, secret: string): Promise<string> {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = request.headers.get("cf-connecting-ip")?.trim() || forwarded || "unknown";
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign("HMAC", key, encoder.encode(address));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Stores one public enquiry. The table has no anonymous read or write policy. */
export async function submitWhitelabelInquiry(
  input: WhitelabelInquiryInput,
  request: Request,
  fingerprintSecret: string,
): Promise<InquiryResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const requestHash = await fingerprintRequest(request, fingerprintSecret);
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const recent = await supabaseAdmin
    .from("whitelabel_inquiries")
    .select("id", { count: "exact", head: true })
    .eq("request_hash", requestHash)
    .gte("created_at", since);
  if (recent.error) {
    console.error("[secrets] could not check inquiry rate", recent.error.message);
    return { ok: false, error: "Die Anfrage konnte gerade nicht gesendet werden. Bitte versuche es gleich noch einmal." };
  }
  if ((recent.count ?? 0) >= MAX_INQUIRIES_PER_HOUR) {
    return { ok: false, error: "Es wurden bereits mehrere Anfragen gesendet. Bitte versuche es später noch einmal." };
  }

  const { error } = await supabaseAdmin.from("whitelabel_inquiries").insert({
    name: input.name,
    email: input.email,
    company: input.company,
    domain: input.domain,
    message: input.message,
    request_hash: requestHash,
  });
  if (error) {
    console.error("[secrets] could not store inquiry", error.message);
    return { ok: false, error: "Die Anfrage konnte nicht gespeichert werden. Bitte versuche es gleich noch einmal." };
  }
  return { ok: true };
}

/** Newest first, bounded so the owner's list cannot grow into an unbounded read. */
export async function loadWhitelabelInquiries(
  supabase: UserClient,
  userId: string,
): Promise<WhitelabelInquiry[]> {
  await assertAdmin(supabase, userId);
  const { data, error } = await supabase
    .from("whitelabel_inquiries")
    .select("id, created_at, name, email, company, domain, message")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load whitelabel inquiries: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    name: row.name,
    email: row.email,
    company: row.company,
    domain: row.domain,
    message: row.message,
  }));
}
