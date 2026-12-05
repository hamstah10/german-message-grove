// Owner-only alias management: addresses live at the alias server, only the pointer is stored here.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { assertAdmin, type ActionResult } from "./admin.server";
import {
  aliasExpiry, berlinDay, isAliasExpired, mailAddressedTo, MAIL_PART_PATTERN,
  type AdminAlias, type AliasMail, type AliasMailBody, type CreateAliasInput,
} from "./alias-email";
import {
  attachmentDownloadUrl, createRandomAlias, deleteAlias, deleteMail, describeSafeAliasError, fetchMailBody, fetchMails, SafeAliasError,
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
  // Rows recorded by hand before the server was connected only have a last valid day.
  const validUntil = row.expires_at ?? `${row.valid_until}T23:59:59Z`;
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

export async function createCustomerAlias(supabase: Client, userId: string, input: CreateAliasInput): Promise<ActionResult<{ address: string }>> {
  await assertAdmin(supabase, userId);
  const customer = await supabase.from("esim_customers").select("id").eq("id", input.customerId).maybeSingle();
  if (customer.error || !customer.data) return { ok: false, error: "Dieser Kunde existiert nicht mehr." };

  let alias: { id: number; email: string };
  try {
    alias = await createRandomAlias(input.note ?? "");
  } catch (error) {
    logProvider("could not create alias", error);
    return { ok: false, error: describeSafeAliasError(error) };
  }
  const expires = aliasExpiry(new Date(), input.durationHours);
  const { error } = await supabase.from("email_aliases").insert({
    customer_id: input.customerId, address: alias.email, sl_alias_id: alias.id,
    expires_at: expires.toISOString(), valid_until: berlinDay(expires), note: input.note,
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

export async function loadAliasInbox(supabase: Client, userId: string, aliasId: string): Promise<ActionResult<{ alias: AdminAlias; mails: AliasMail[] }>> {
  await assertAdmin(supabase, userId);
  const row = await findAlias(supabase, aliasId);
  if (!row) return { ok: false, error: GONE };
  try {
    const mails = (await fetchMails(row.address))
      // The inbox search also finds partial matches; keep only mail for exactly this address.
      .filter((mail) => mailAddressedTo(mail.to, row.address))
      .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))
      .map(({ to: _to, ...mail }) => mail);
    return { ok: true, alias: toAlias(row, new Date()), mails };
  } catch (error) {
    logProvider("could not load inbox", error);
    return { ok: false, error: describeSafeAliasError(error) };
  }
}

const FOREIGN = "Diese E-Mail gehört nicht zu diesem Alias.";

export async function loadAliasMailBody(supabase: Client, userId: string, input: { aliasId: string; messageId: string }): Promise<ActionResult<{ mail: AliasMailBody }>> {
  await assertAdmin(supabase, userId);
  const row = await findAlias(supabase, input.aliasId);
  if (!row) return { ok: false, error: GONE };
  try {
    const mail = await fetchMailBody(input.messageId);
    if (!mailAddressedTo(mail.to, row.address)) return { ok: false, error: FOREIGN };
    return {
      ok: true,
      mail: {
        subject: mail.subject, fromName: mail.fromName, fromEmail: mail.fromEmail, date: mail.date, text: mail.text, html: mail.html,
        attachments: mail.attachments
          .filter((file) => MAIL_PART_PATTERN.test(file.partId))
          .map((file) => ({ ...file, url: attachmentDownloadUrl(input.messageId, file.partId) })),
      },
    };
  } catch (error) {
    logProvider("could not load mail", error);
    return { ok: false, error: describeSafeAliasError(error) };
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
