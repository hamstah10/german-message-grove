// Owner-only alias management: addresses live at the alias server, only the pointer is stored here.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin, type ActionResult } from "./admin.server";
import {
  ALIAS_NO_END_DAY, ALIAS_UNLIMITED, aliasEnd, aliasExpiry, aliasAttachmentSchema, berlinDay, isAliasExpired, mailAddressedTo, MAIL_PART_PATTERN,
  type AdminAlias, type AliasEnding, type AliasMail, type AliasMailBody, type CreateAliasInput,
} from "./alias-email";
import {
  attachmentDownloadUrl, createNamedAlias, createRandomAlias, deleteAlias, deleteMail, describeSafeAliasError, fetchAliasEndings, fetchAttachment, fetchMailBody, fetchMails, SafeAliasError,
} from "./safealias.server";

type Client = SupabaseClient<Database>;

const COLUMNS = "id, address, customer_id, sl_alias_id, expires_at, valid_until, note, created_at, esim_customers(name, email)";
const GONE = "Diesen Alias gibt es nicht mehr.";

function logProvider(what: string, error: unknown): void {
  if (error instanceof SafeAliasError) console.error(`[alias-email] ${what}`, { status: error.status, message: error.message, details: error.details });
  else console.error(`[alias-email] ${what}`, error);
}

interface AliasRow {
  id: string; address: string; customer_id: string | null; sl_alias_id: number | null; expires_at: string | null; valid_until: string;
  note: string | null; created_at: string; esim_customers: { name: string; email: string | null } | null;
}

function toAlias(row: AliasRow, now: Date): AdminAlias {
  const validUntil = aliasEnd(row);
  return {
    id: row.id, address: row.address, customerId: row.customer_id,
    customerName: row.esim_customers?.name ?? null, customerEmail: row.esim_customers?.email ?? null,
    validUntil, isExpired: isAliasExpired(validUntil, now), note: row.note, createdAt: row.created_at,
  };
}

async function findAlias(supabase: Client, aliasId: string): Promise<AliasRow | null> {
  const { data, error } = await supabase.from("email_aliases").select(COLUMNS).eq("id", aliasId).maybeSingle();
  if (error) throw new Error(`Could not load alias: ${error.message}`);
  return data;
}

/** The endings the owner can put behind a chosen name. */
export async function loadAliasEndings(supabase: Client, userId: string): Promise<ActionResult<{ endings: AliasEnding[] }>> {
  await assertAdmin(supabase, userId);
  try {
    const endings = await fetchAliasEndings();
    return endings.length > 0 ? { ok: true, endings } : { ok: false, error: "Der Alias-Server bietet gerade keine Adressen mit eigenem Namen an." };
  } catch (error) {
    logProvider("could not load endings", error);
    return { ok: false, error: describeSafeAliasError(error) };
  }
}

export async function createCustomerAlias(supabase: Client, userId: string, input: CreateAliasInput): Promise<ActionResult<{ address: string }>> {
  await assertAdmin(supabase, userId);
  const customer = await supabase.from("esim_customers").select("id").eq("id", input.customerId).maybeSingle();
  if (customer.error || !customer.data) return { ok: false, error: "Dieser Kunde existiert nicht mehr." };

  let alias: { id: number; email: string };
  try {
    const note = input.note ?? "";
    alias = input.custom ? await createNamedAlias({ ...input.custom, note }) : await createRandomAlias(note);
  } catch (error) {
    logProvider("could not create alias", error);
    return { ok: false, error: describeSafeAliasError(error) };
  }
  const expires = input.durationHours === ALIAS_UNLIMITED ? null : aliasExpiry(new Date(), input.durationHours);
  const { error } = await supabase.from("email_aliases").insert({
    customer_id: input.customerId, address: alias.email, sl_alias_id: alias.id,
    expires_at: expires?.toISOString() ?? null, valid_until: expires ? berlinDay(expires) : ALIAS_NO_END_DAY, note: input.note,
  });
  if (error) {
    console.error("[alias-email] could not store alias", error);
    // Nothing points at the new address, so take it back at the server.
    try { await deleteAlias(alias.id); } catch (cleanup) { logProvider(`could not remove unsaved alias ${alias.id}`, cleanup); }
    return { ok: false, error: "Der Alias konnte nicht gespeichert werden und wurde wieder entfernt." };
  }
  return { ok: true, address: alias.email };
}

export async function loadCustomerAliases(supabase: Client, userId: string, customerId: string | null): Promise<AdminAlias[]> {
  await assertAdmin(supabase, userId);
  let query = supabase.from("email_aliases").select(COLUMNS).order("created_at", { ascending: false }).limit(500);
  if (customerId) query = query.eq("customer_id", customerId);
  const { data, error } = await query;
  if (error) {
    console.error("[alias-email] could not load aliases", error);
    throw new Error("Aliases konnten nicht geladen werden.");
  }
  const now = new Date();
  return data.map((row) => toAlias(row, now));
}

/** Mail for exactly this address, newest first. Throws SafeAliasError. */
export async function readAliasInbox(address: string): Promise<AliasMail[]> {
  return (await fetchMails(address))
    // The inbox search also finds partial matches; keep only mail for exactly this address.
    .filter((mail) => mailAddressedTo(mail.to, address))
    .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))
    .map(({ to: _to, ...mail }) => mail);
}

/** One mail, or null when it is not addressed to this address. Throws SafeAliasError. */
export async function readAliasMail(address: string, messageId: string, downloadUrl: ((partId: string) => string) | null): Promise<AliasMailBody | null> {
  const mail = await fetchMailBody(messageId);
  if (!mailAddressedTo(mail.to, address)) return null;
  return {
    subject: mail.subject, fromName: mail.fromName, fromEmail: mail.fromEmail, date: mail.date, text: mail.text, html: mail.html,
    attachments: mail.attachments
      .filter((file) => MAIL_PART_PATTERN.test(file.partId))
      .map((file) => ({ ...file, url: downloadUrl ? downloadUrl(file.partId) : null })),
  };
}

export function aliasReadFailed(what: string, error: unknown): { ok: false; error: string } {
  logProvider(what, error);
  return { ok: false, error: describeSafeAliasError(error) };
}

export async function loadAliasInbox(supabase: Client, userId: string, aliasId: string): Promise<ActionResult<{ alias: AdminAlias; mails: AliasMail[] }>> {
  await assertAdmin(supabase, userId);
  const row = await findAlias(supabase, aliasId);
  if (!row) return { ok: false, error: GONE };
  try {
    return { ok: true, alias: toAlias(row, new Date()), mails: await readAliasInbox(row.address) };
  } catch (error) {
    return aliasReadFailed("could not load inbox", error);
  }
}

export const FOREIGN_MAIL = "Diese E-Mail gehört nicht zu dieser Adresse.";
const FOREIGN = FOREIGN_MAIL;

export async function loadAliasMailBody(supabase: Client, userId: string, input: { aliasId: string; messageId: string }): Promise<ActionResult<{ mail: AliasMailBody }>> {
  await assertAdmin(supabase, userId);
  const row = await findAlias(supabase, input.aliasId);
  if (!row) return { ok: false, error: GONE };
  try {
    const mail = await readAliasMail(row.address, input.messageId, (partId) => attachmentDownloadUrl(input.aliasId, input.messageId, partId));
    return mail ? { ok: true, mail } : { ok: false, error: FOREIGN };
  } catch (error) {
    return aliasReadFailed("could not load mail", error);
  }
}

const refused = (status: number, message: string) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * Attachment download for the owner: the request carries the owner's session token, the mail must
 * be addressed to this alias, and the file is always sent as a download, never shown in the page.
 */
export async function serveAliasAttachment(request: Request, params: Record<string, string | undefined>): Promise<Response> {
  const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || !url || !key) return refused(401, "Unauthorized");
  const supabase = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const claims = await supabase.auth.getClaims(token);
  const userId = claims.data?.claims?.sub;
  if (claims.error || !userId) return refused(401, "Unauthorized");
  try {
    await assertAdmin(supabase, userId);
  } catch {
    return refused(403, "Forbidden");
  }

  const input = aliasAttachmentSchema.safeParse(params);
  if (!input.success) return refused(400, "Bad request");
  const row = await findAlias(supabase, input.data.aliasId);
  if (!row) return refused(404, "Not found");
  try {
    const mail = await fetchMailBody(input.data.messageId);
    const file = mail.attachments.find((entry) => entry.partId === input.data.partId);
    if (!mailAddressedTo(mail.to, row.address) || !file) return refused(404, "Not found");
    const upstream = await fetchAttachment(input.data.messageId, input.data.partId);
    const headers = new Headers({
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      // Mail attachments are untrusted: always a download, never rendered on the shop's own address.
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    const length = upstream.headers.get("content-length");
    if (length) headers.set("Content-Length", length);
    return new Response(upstream.body, { headers });
  } catch (error) {
    logProvider("could not load attachment", error);
    return refused(502, "Attachment unavailable");
  }
}

export async function deleteCustomerAlias(supabase: Client, userId: string, aliasId: string): Promise<ActionResult<{ warning: string | null }>> {
  await assertAdmin(supabase, userId);
  const row = await findAlias(supabase, aliasId);
  if (!row) return { ok: false, error: GONE };
  let warning: string | null = null;
  if (row.sl_alias_id !== null) {
    try {
      await deleteAlias(row.sl_alias_id);
    } catch (error) {
      if (!(error instanceof SafeAliasError && error.status === 404)) {
        logProvider(`could not delete alias ${row.sl_alias_id} at the server`, error);
        warning = `${row.address} wurde aus der Liste gelöscht, aber nicht auf dem Alias-Server (${describeSafeAliasError(error)}). Bitte lösche die Adresse dort von Hand, sonst empfängt sie weiter.`;
      }
    }
  }
  const { error } = await supabase.from("email_aliases").delete().eq("id", aliasId);
  if (error) {
    console.error("[alias-email] could not delete alias row", error);
    return { ok: false, error: "Der Alias konnte nicht aus der Liste gelöscht werden." };
  }
  return { ok: true, warning };
}

export async function deleteAliasMail(supabase: Client, userId: string, input: { aliasId: string; messageId: string }): Promise<ActionResult> {
  await assertAdmin(supabase, userId);
  const row = await findAlias(supabase, input.aliasId);
  if (!row) return { ok: false, error: GONE };
  try {
    const mail = await fetchMailBody(input.messageId);
    if (!mailAddressedTo(mail.to, row.address)) return { ok: false, error: FOREIGN };
    await deleteMail(input.messageId);
    return { ok: true };
  } catch (error) {
    logProvider("could not delete mail", error);
    return { ok: false, error: describeSafeAliasError(error) };
  }
}

/**
 * Daily job: removes expired addresses at the alias server and then from the list.
 * A row stays when the server could not delete it, so the next run tries again.
 */
export async function cleanupExpiredAliases(): Promise<{ expired: number; removed: number; failed: number }> {
  const { data, error } = await supabaseAdmin
    .from("email_aliases").select("id, sl_alias_id").lt("expires_at", new Date().toISOString()).order("expires_at").limit(200);
  if (error) throw new Error(`Could not load expired aliases: ${error.message}`);
  let removed = 0;
  let failed = 0;
  for (const row of data) {
    try {
      if (row.sl_alias_id !== null) {
        try {
          await deleteAlias(row.sl_alias_id);
        } catch (cause) {
          if (!(cause instanceof SafeAliasError && cause.status === 404)) throw cause;
        }
      }
      const gone = await supabaseAdmin.from("email_aliases").delete().eq("id", row.id);
      if (gone.error) throw gone.error;
      removed += 1;
    } catch (cause) {
      failed += 1;
      logProvider(`cleanup failed for alias ${row.id}`, cause);
    }
  }
  return { expired: data.length, removed, failed };
}
