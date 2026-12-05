import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Loader2, Paperclip } from "lucide-react";
import { useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AliasInboxResult, AliasMail, AliasMailResult } from "@/lib/alias-email";
import { formatDateTime } from "@/lib/format";
import { MAIL_FRAME_POLICY } from "@/lib/mail-frame";

/** How often an open mailbox asks for new mail. */
const MAILBOX_POLL_MS = 15_000;

/** A receive-only mailbox behind a private link: mail is read live and never stored. */
export function AliasMailbox({ queryKey, loadInbox, loadMail }: {
  queryKey: readonly unknown[];
  loadInbox: () => Promise<AliasInboxResult>;
  loadMail: (messageId: string) => Promise<AliasMailResult>;
}) {
  const [openMail, setOpenMail] = useState<AliasMail | null>(null);
  const inbox = useQuery({ queryKey: [...queryKey, "inbox"], queryFn: loadInbox, refetchInterval: MAILBOX_POLL_MS });
  const result = inbox.data;
  const mails = result?.ok ? result.mails : [];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <p className="text-sm font-semibold">Posteingang</p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {inbox.isFetching && <Loader2 className="size-3 animate-spin" aria-hidden="true" />} aktualisiert sich von selbst
        </p>
      </div>
      {inbox.isLoading && <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin text-ink-soft" /></div>}
      {(inbox.isError || (result && !result.ok)) && (
        <p role="alert" className="px-4 py-6 text-sm text-destructive">{result && !result.ok ? result.error : "Der Posteingang konnte nicht geladen werden."}</p>
      )}
      {result?.ok && mails.length === 0 && <p role="status" className="px-4 py-8 text-center text-sm text-muted-foreground">Noch keine E-Mail angekommen.</p>}
      {mails.length > 0 && (
        <ul className="divide-y divide-border">
          {mails.map((mail) => (
            <li key={mail.id}>
              <button type="button" onClick={() => setOpenMail(mail)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left hover:bg-accent/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold">{mail.fromName || mail.fromEmail || "Unbekannter Absender"}</span>
                    {mail.hasAttachments && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-label="mit Anhang" />}
                  </span>
                  <span className="block truncate text-sm">{mail.subject || "(ohne Betreff)"}</span>
                  <span className="block truncate text-xs text-muted-foreground">{formatDateTime(mail.receivedAt)}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={openMail !== null} onOpenChange={(next) => !next && setOpenMail(null)}>
        {openMail && <MailView queryKey={queryKey} mail={openMail} loadMail={loadMail} />}
      </Dialog>
    </div>
  );
}

function MailView({ queryKey, mail, loadMail }: { queryKey: readonly unknown[]; mail: AliasMail; loadMail: (messageId: string) => Promise<AliasMailResult> }) {
  const bodyQuery = useQuery({ queryKey: [...queryKey, "mail", mail.id], queryFn: () => loadMail(mail.id), staleTime: 5 * 60_000 });
  const result = bodyQuery.data;
  const body = result?.ok ? result.mail : null;
  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle className="break-words">{mail.subject || "(ohne Betreff)"}</DialogTitle>
        <DialogDescription className="break-all">
          Von {mail.fromName ? `${mail.fromName} · ` : ""}{mail.fromEmail} · {formatDateTime(body?.date || mail.receivedAt)}
        </DialogDescription>
      </DialogHeader>
      {bodyQuery.isLoading && <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-ink-soft" /></div>}
      {(bodyQuery.isError || (result && !result.ok)) && (
        <p role="alert" className="text-sm text-destructive">{result && !result.ok ? result.error : "Die E-Mail konnte nicht geladen werden."}</p>
      )}
      {body && (
        <div className="space-y-4">
          <Tabs defaultValue={body.text.trim() || !body.html ? "text" : "html"}>
            <TabsList>
              <TabsTrigger value="text">Text</TabsTrigger>
              <TabsTrigger value="html" disabled={!body.html}>HTML</TabsTrigger>
            </TabsList>
            <TabsContent value="text">
              {body.text.trim()
                ? <p className="whitespace-pre-wrap break-words text-sm">{body.text}</p>
                : <p className="text-sm text-muted-foreground">Diese E-Mail hat keinen Textteil.</p>}
            </TabsContent>
            <TabsContent value="html">
              {/* Untrusted mail: no scripts, no own origin, nothing loaded from elsewhere. */}
              <iframe title="Inhalt der E-Mail" sandbox="" srcDoc={MAIL_FRAME_POLICY + body.html} className="h-96 w-full rounded-md border border-border bg-card" />
            </TabsContent>
          </Tabs>
          {body.attachments.length > 0 && (
            <div>
              <p className="text-sm font-semibold">Anhänge</p>
              <ul className="mt-1 space-y-1 text-sm text-ink-soft">
                {body.attachments.map((file) => (
                  <li key={file.partId} className="flex items-center gap-2">
                    <Paperclip className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-all">{file.filename}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{Math.max(1, Math.round(file.sizeBytes / 1024))} KB</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">Anhänge können hier nicht heruntergeladen werden.</p>
            </div>
          )}
        </div>
      )}
    </DialogContent>
  );
}
