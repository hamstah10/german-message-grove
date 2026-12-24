import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronRight, Download, Loader2, Paperclip, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/copy-button";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AliasMail } from "@/lib/alias-email";
import { deleteAliasMailFn, getAliasInboxFn, getAliasMailBodyFn } from "@/lib/alias-email.functions";
import { formatDateTime } from "@/lib/format";

import { MAIL_FRAME_POLICY } from "@/lib/mail-frame";

/** How often the open inbox asks the inbox server for new mail. */
const ALIAS_INBOX_POLL_MS = 10_000;

/** One alias with its mail, read live from the inbox server. */
export function AliasInbox({ aliasId }: { aliasId: string }) {
  const load = useServerFn(getAliasInboxFn);
  const [openMail, setOpenMail] = useState<AliasMail | null>(null);
  const inbox = useQuery({
    queryKey: ["admin", "alias-inbox", aliasId],
    queryFn: () => load({ data: { aliasId } }),
    refetchInterval: ALIAS_INBOX_POLL_MS,
  });
  const result = inbox.data;
  const alias = result?.ok ? result.alias : null;
  const mails = result?.ok ? result.mails : [];

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/admin" search={{ bereich: "email-aliases" }}><ArrowLeft /> Alle Aliases</Link>
      </Button>

      {inbox.isLoading && <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-ink-soft" /></div>}
      {(inbox.isError || (result && !result.ok)) && (
        <p role="alert" className="rounded-lg border border-border bg-card p-4 text-sm text-destructive">
          {result && !result.ok ? result.error : "Der Posteingang konnte nicht geladen werden."}
        </p>
      )}

      {alias && (
        <>
          <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <h1 className="min-w-0 break-all font-mono text-lg font-bold sm:text-xl">{alias.address}</h1>
              <CopyButton value={alias.address} label="Kopieren" className="shrink-0" />
            </div>
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div><dt className="text-xs text-muted-foreground">Kunde</dt><dd className="font-medium">{alias.customerName ?? "–"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd className="font-medium">{alias.validUntil ? formatDateTime(alias.validUntil) : "Unbegrenzt"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Status</dt><dd><StatusBadge tone={alias.isExpired ? "neutral" : "good"}>{alias.isExpired ? "Abgelaufen" : "Aktiv"}</StatusBadge></dd></div>
            </dl>
          </div>

          <div className="rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 className="font-semibold">Posteingang</h2>
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                {inbox.isFetching && <Loader2 className="size-3 animate-spin" />} aktualisiert sich alle 10 Sekunden
              </p>
            </div>
            {mails.length === 0 ? (
              <p role="status" className="px-4 py-10 text-center text-sm text-muted-foreground">Noch keine E-Mail für diese Adresse.</p>
            ) : (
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
                        <span className="block truncate text-xs text-muted-foreground">{mail.fromName ? `${mail.fromEmail} · ` : ""}{formatDateTime(mail.receivedAt)}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      <Dialog open={openMail !== null} onOpenChange={(next) => !next && setOpenMail(null)}>
        {openMail && <AliasMailDialog aliasId={aliasId} mail={openMail} onDeleted={() => setOpenMail(null)} />}
      </Dialog>
    </div>
  );
}

function AliasMailDialog({ aliasId, mail, onDeleted }: { aliasId: string; mail: AliasMail; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const loadBody = useServerFn(getAliasMailBodyFn);
  const removeFn = useServerFn(deleteAliasMailFn);
  const [confirming, setConfirming] = useState(false);
  const bodyQuery = useQuery({
    queryKey: ["admin", "alias-mail", aliasId, mail.id],
    queryFn: () => loadBody({ data: { aliasId, messageId: mail.id } }),
    staleTime: 5 * 60_000,
  });
  const remove = useMutation({
    mutationFn: () => removeFn({ data: { aliasId, messageId: mail.id } }),
    onSuccess: (result) => {
      if (!result.ok) { toast.error(result.error); return; }
      toast.success("E-Mail gelöscht");
      setConfirming(false);
      onDeleted();
    },
    onError: () => toast.error("Die Aktion ist fehlgeschlagen. Bitte versuche es erneut."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin", "alias-inbox", aliasId] }),
  });
  const result = bodyQuery.data;
  const body = result?.ok ? result.mail : null;
  const [downloading, setDownloading] = useState<string | null>(null);

  // The download path needs the owner's session, which a plain link cannot carry.
  async function download(file: { partId: string; filename: string; url: string | null }) {
    if (!file.url) return;
    setDownloading(file.partId);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch(file.url, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const href = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = href;
      link.download = file.filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch {
      toast.error("Der Anhang konnte nicht geladen werden.");
    } finally {
      setDownloading(null);
    }
  }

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
              <ul className="mt-1 space-y-1 text-sm">
                {body.attachments.map((file) => (
                  <li key={file.partId} className="flex items-center gap-2">
                    <Download className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <button type="button" disabled={downloading !== null} onClick={() => void download(file)} className="min-w-0 break-all text-left text-primary underline-offset-4 hover:underline disabled:opacity-60">{file.filename}</button>
                    {downloading === file.partId && <Loader2 className="size-3.5 shrink-0 animate-spin" aria-label="wird geladen" />}
                    <span className="shrink-0 text-xs text-muted-foreground">{Math.max(1, Math.round(file.sizeBytes / 1024))} KB</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end border-t border-border pt-4">
        <Button variant="outline" size="sm" onClick={() => setConfirming(true)}><Trash2 /> E-Mail löschen</Button>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>E-Mail löschen?</AlertDialogTitle>
            <AlertDialogDescription>Die E-Mail wird endgültig vom Posteingang-Server gelöscht.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); remove.mutate(); }}>
              {remove.isPending && <Loader2 className="animate-spin" />} Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  );
}
