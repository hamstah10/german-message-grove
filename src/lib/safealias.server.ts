// SimpleLogin (alias server) and Mailpit (its inbox) REST APIs. Server only: the key never reaches browser code.
import { z } from "zod";

import type { AliasEnding } from "./alias-email";

export class SafeAliasError extends Error {
  /** HTTP status; 0 when the server is not configured or could not be reached. */
  readonly status: number;
  readonly details: unknown;

  constructor(input: { status: number; message: string; details?: unknown }) {
    super(input.message);
    this.name = "SafeAliasError";
    this.status = input.status;
    this.details = input.details;
  }
}

/** A German sentence for the owner; provider details stay in the server log. */
export function describeSafeAliasError(error: unknown): string {
  if (!(error instanceof SafeAliasError)) return "Der Alias-Server hat unerwartet geantwortet. Bitte versuche es erneut.";
  if (error.message.startsWith("missing:")) return "Der Alias-Server ist noch nicht vollständig verbunden: Es fehlt ein Zugangswert in den Projekt-Einstellungen.";
  // SimpleLogin answers 400 with a plan message when the account may not hold more aliases.
  if (error.status === 400 && /limitation|upgrade/i.test(JSON.stringify(error.details ?? ""))) return "Der Alias-Server erlaubt keine weiteren Adressen: Das Konto dort hat sein Adress-Limit erreicht.";
  if (error.status === 401 || error.status === 403) return "Der Alias-Server hat den Zugangsschlüssel abgelehnt.";
  // Deleted addresses stay reserved at SimpleLogin, so an old name is refused as well.
  if (error.status === 409) return "Diese Adresse ist schon vergeben oder wurde früher schon einmal benutzt. Bitte wähle einen anderen Namen.";
  if (error.status === 412) return "Das Formular war zu lange offen. Bitte klicke noch einmal auf „Anlegen“.";
  if (error.status === 404) return "Das wurde auf dem Alias-Server nicht gefunden.";
  if (error.status === 429) return "Der Alias-Server nimmt gerade keine weiteren Anfragen an. Bitte versuche es gleich noch einmal.";
  if (error.status === 0) return "Der Alias-Server ist gerade nicht erreichbar.";
  return "Der Alias-Server hat die Anfrage abgelehnt.";
}

function setting(name: "SAFEALIAS_API_URL" | "SAFEALIAS_API_KEY" | "MAILPIT_API_URL" | "MAILPIT_API_USER" | "MAILPIT_API_PASS"): string {
  const value = process.env[name]?.trim();
  if (!value) throw new SafeAliasError({ status: 0, message: `missing: ${name}` });
  return value.replace(/\/+$/, "");
}

/** True when every value needed to create and read aliases is set. */
export function aliasServerConfigured(): boolean {
  return (["SAFEALIAS_API_URL", "SAFEALIAS_API_KEY", "MAILPIT_API_URL", "MAILPIT_API_USER", "MAILPIT_API_PASS"] as const).every((name) => Boolean(process.env[name]?.trim()));
}

async function request(url: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch (cause) {
    throw new SafeAliasError({ status: 0, message: "request failed", details: cause });
  }
  const text = await response.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* plain text answer */ }
  if (!response.ok) throw new SafeAliasError({ status: response.status, message: `HTTP ${response.status}`, details: body });
  return body;
}

const aliasApi = (path: string, init: RequestInit = {}) =>
  request(`${setting("SAFEALIAS_API_URL")}${path}`, {
    ...init,
    headers: { Authentication: setting("SAFEALIAS_API_KEY"), "Content-Type": "application/json", Accept: "application/json" },
  });
/** The inbox server sits behind Basic auth; the credentials stay on the server. */
const inboxAuth = () => `Basic ${btoa(`${setting("MAILPIT_API_USER")}:${setting("MAILPIT_API_PASS")}`)}`;
const inboxApi = (path: string, init: RequestInit = {}) =>
  request(`${setting("MAILPIT_API_URL")}${path}`, { ...init, headers: { Authorization: inboxAuth(), "Content-Type": "application/json", Accept: "application/json" } });

function parsed<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new SafeAliasError({ status: 502, message: "unexpected response", details: result.error.issues });
  return result.data;
}

const person = z.object({ Address: z.string().default(""), Name: z.string().default("") }).nullish();
const people = z.array(z.object({ Address: z.string().default("") })).nullish();

function createdAlias(body: unknown): { id: number; email: string } {
  const alias = parsed(z.object({ id: z.number().int().positive(), email: z.string().email() }), body);
  return { id: alias.id, email: alias.email.toLowerCase() };
}

export async function createRandomAlias(note: string): Promise<{ id: number; email: string }> {
  return createdAlias(await aliasApi("/alias/random/new", { method: "POST", body: JSON.stringify({ note }) }));
}

/** The endings a chosen name can get, the account's default first. Each signature is valid for ten minutes. */
export async function fetchAliasEndings(): Promise<AliasEnding[]> {
  const body = await aliasApi("/v5/alias/options");
  const options = parsed(z.object({ suffixes: z.array(z.object({ suffix: z.string().min(1), signed_suffix: z.string().min(1) })) }), body);
  return options.suffixes.map((entry) => ({ suffix: entry.suffix, signed: entry.signed_suffix }));
}

/** v2 delivers to the account's default mailbox, exactly like a random alias; v3 would need mailbox IDs. */
export async function createNamedAlias(input: { name: string; signedSuffix: string; note: string }): Promise<{ id: number; email: string }> {
  return createdAlias(await aliasApi("/v2/alias/custom/new", {
    method: "POST", body: JSON.stringify({ alias_prefix: input.name, signed_suffix: input.signedSuffix, note: input.note }),
  }));
}

export async function deleteAlias(id: number): Promise<void> {
  await aliasApi(`/aliases/${id}`, { method: "DELETE" });
}

export interface InboxMail {
  id: string; fromName: string; fromEmail: string; to: string[]; subject: string; receivedAt: string; snippet: string; hasAttachments: boolean;
}

export async function fetchMails(aliasAddress: string): Promise<InboxMail[]> {
  const query = new URLSearchParams({ query: `to:${aliasAddress}`, limit: "50" });
  const body = await inboxApi(`/search?${query.toString()}`);
  const list = parsed(
    z.object({
      messages: z.array(z.object({
        ID: z.string(), From: person, To: people, Subject: z.string().nullish(), Created: z.string(), Snippet: z.string().nullish(),
        // A count in current Mailpit versions, a list in others.
        Attachments: z.union([z.number(), z.array(z.unknown())]).nullish(),
      })).nullish(),
    }),
    body,
  );
  return (list.messages ?? []).map((mail) => ({
    id: mail.ID,
    fromName: mail.From?.Name ?? "",
    fromEmail: mail.From?.Address ?? "",
    to: (mail.To ?? []).map((entry) => entry.Address),
    subject: mail.Subject ?? "",
    receivedAt: mail.Created,
    snippet: mail.Snippet ?? "",
    hasAttachments: Array.isArray(mail.Attachments) ? mail.Attachments.length > 0 : (mail.Attachments ?? 0) > 0,
  }));
}

export interface InboxMailBody {
  fromName: string; fromEmail: string; to: string[]; subject: string; date: string; text: string; html: string;
  attachments: { partId: string; filename: string; contentType: string; sizeBytes: number }[];
}

export async function fetchMailBody(messageId: string): Promise<InboxMailBody> {
  const body = await inboxApi(`/message/${encodeURIComponent(messageId)}`);
  const mail = parsed(
    z.object({
      From: person, To: people, Subject: z.string().nullish(), Date: z.string().nullish(), HTML: z.string().nullish(), Text: z.string().nullish(),
      Attachments: z.array(z.object({ PartID: z.string(), FileName: z.string().nullish(), ContentType: z.string().nullish(), Size: z.number().nullish() })).nullish(),
    }),
    body,
  );
  return {
    fromName: mail.From?.Name ?? "",
    fromEmail: mail.From?.Address ?? "",
    to: (mail.To ?? []).map((entry) => entry.Address),
    subject: mail.Subject ?? "",
    date: mail.Date ?? "",
    text: mail.Text ?? "",
    html: mail.HTML ?? "",
    attachments: (mail.Attachments ?? []).map((file) => ({
      partId: file.PartID, filename: file.FileName || "Anhang", contentType: file.ContentType ?? "", sizeBytes: file.Size ?? 0,
    })),
  };
}

export async function deleteMail(messageId: string): Promise<void> {
  await inboxApi("/messages", { method: "DELETE", body: JSON.stringify({ IDs: [messageId] }) });
}

/** The raw attachment from the inbox server, for streaming on to the owner. */
export async function fetchAttachment(messageId: string, partId: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${setting("MAILPIT_API_URL")}/message/${encodeURIComponent(messageId)}/part/${encodeURIComponent(partId)}`, {
      headers: { Authorization: inboxAuth() },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (cause) {
    throw new SafeAliasError({ status: 0, message: "request failed", details: cause });
  }
  if (!response.ok) throw new SafeAliasError({ status: response.status, message: `HTTP ${response.status}` });
  return response;
}

/** The shop's own download path; the inbox server's address never reaches the browser. */
export function attachmentDownloadUrl(aliasId: string, messageId: string, partId: string): string {
  return `/api/public/alias/${encodeURIComponent(aliasId)}/attachment/${encodeURIComponent(messageId)}/${encodeURIComponent(partId)}`;
}
