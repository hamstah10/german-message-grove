import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Gift,
  Loader2,
  Mail,
  Paperclip,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { Flag } from "@/components/flag";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  claimMailboxFn,
  deleteMailFn,
  getMailBodyFn,
  getMailboxFn,
  getMailListFn,
} from "@/lib/admin.functions";
import type { AdminMail, AdminMailbox, AdminNumber } from "@/lib/admin.server";
import { formatDateTime } from "@/lib/format";
import { extractCode, INBOX_POLL_MS } from "@/lib/sms-rules";
import { CodeChip } from "./code-chip";
import { useAdminAction } from "./use-admin-action";
import { inboxNumbers } from "./use-inboxes";

const MAIL_DOMAIN = "privnum.com";

/** Blocks scripts and anything loaded from elsewhere, so opening a mail tells its sender nothing. */
export const MAIL_FRAME_POLICY =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:\">";

export function EmailTab({
  numbers,
  error,
  selectedNumberId,
}: {
  numbers: AdminNumber[];
  error: string | null;
  selectedNumberId: number | null;
}) {
  const loadMailbox = useServerFn(getMailboxFn);
  // Only active numbers can have or get a mailbox.
  const active = inboxNumbers(numbers).filter((number) => number.status === "active");
  const results = useQueries({
    queries: active.map((number) => ({
      queryKey: ["admin", "mailbox", number.id],
      queryFn: () => loadMailbox({ data: { numberId: number.id } }),
      staleTime: 60_000,
    })),
  });
  const rows = active.map((number, index) => {
    const result = results[index]?.data;
    return {
      number,
      mailbox: result?.ok ? result.mailbox : null,
      error:
        result && !result.ok ? result.error : results[index]?.isError ? "Nicht erreichbar." : null,
    };
  });
  const loading = results.some((result) => result.isLoading);
  const claimed = rows.filter((row) => row.mailbox?.address);
  const unread = claimed.reduce((sum, row) => sum + (row.mailbox?.unreadCount ?? 0), 0);
  const available = rows.filter(
    (row) => row.mailbox && !row.mailbox.address && row.mailbox.eligible,
  );

  const open = claimed.find((row) => row.number.id === selectedNumberId);
  if (open?.mailbox?.address) {
    return <MailList number={open.number} address={open.mailbox.address} />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Private E-Mail</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Zu jeder aktiven Nummer gehört ein kostenloses Postfach mit der Endung{" "}
          <strong className="text-foreground">@{MAIL_DOMAIN}</strong>. Die Postfächer empfangen nur,
          senden ist nicht möglich.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die Nummern konnten nicht geladen werden: {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Postfächer" value={claimed.length} icon={Mail} />
        <Stat label="Ungelesen" value={unread} icon={Bell} />
        <Stat label="Kostenlos erhältlich" value={available.length} icon={Gift} />
      </div>

      <section className="rounded-xl border border-border bg-card shadow-card">
        <h2 className="border-b border-border px-5 py-3.5 font-sans text-base font-semibold">
          Deine Postfächer
        </h2>
        {rows.length === 0 ? (
          <div className="p-10 text-center">
            <Mail className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">Keine aktive Nummer</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ein Postfach gibt es nur zu einer aktiven Nummer.
            </p>
          </div>
        ) : loading ? (
          <div className="flex justify-center p-10">
            <Loader2 className="size-6 animate-spin text-ink-soft" />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.number.id} className="px-5 py-4">
                <MailboxRow number={row.number} mailbox={row.mailbox} error={row.error} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Mail }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="min-w-0">
        <p className="truncate text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground">
          {label}
        </p>
        <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      </div>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
        <Icon className="size-4" />
      </span>
    </div>
  );
}

function NumberLine({ number }: { number: AdminNumber }) {
  return (
    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
      {number.countryCode && <Flag code={number.countryCode} />}
      {number.phoneNumber}
    </p>
  );
}

function MailboxRow({
  number,
  mailbox,
  error,
}: {
  number: AdminNumber;
  mailbox: AdminMailbox | null;
  error: string | null;
}) {
  if (!mailbox) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          Postfach nicht lesbar: {error ?? "Nicht erreichbar."}
        </p>
        <NumberLine number={number} />
      </div>
    );
  }

  if (mailbox.address) {
    return (
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <p className="break-all font-semibold">{mailbox.address}</p>
          <NumberLine number={number} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mailbox.unreadCount > 0 ? (
            <StatusBadge tone="wait">{mailbox.unreadCount} ungelesen</StatusBadge>
          ) : (
            <StatusBadge tone="good">Empfängt</StatusBadge>
          )}
          <CopyButton value={mailbox.address} label="Adresse kopieren" />
          <Button asChild size="sm">
            <Link to="/admin" search={{ bereich: "email", nummer: number.id }}>
              Posteingang öffnen <ChevronRight />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!mailbox.eligible) {
    return (
      <div>
        <p className="text-sm text-ink-soft">Für diese Nummer gibt es kein Postfach.</p>
        <NumberLine number={number} />
      </div>
    );
  }

  return <ClaimForm number={number} suggestions={mailbox.suggestions} />;
}

function ClaimForm({ number, suggestions }: { number: AdminNumber; suggestions: string[] }) {
  const input = useRef<HTMLInputElement>(null);
  const claim = useAdminAction(useServerFn(claimMailboxFn), { success: "Adresse gesichert" });
  const fieldId = `mail-name-${number.id}`;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const localPart = (input.current?.value ?? "").trim();
        if (!localPart) {
          input.current?.focus();
          return;
        }
        claim.mutate({ data: { numberId: number.id, localPart } });
      }}
    >
      <div>
        <label htmlFor={fieldId} className="font-semibold">
          Kostenlose Adresse sichern
        </label>
        <NumberLine number={number} />
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <Input
            id={fieldId}
            ref={input}
            name="localPart"
            autoComplete="off"
            placeholder="wunschname"
            maxLength={64}
          />
          <span className="text-sm text-muted-foreground">@{MAIL_DOMAIN}</span>
        </div>
        <Button type="submit" disabled={claim.isPending}>
          {claim.isPending && <Loader2 className="animate-spin" />}
          Adresse sichern
        </Button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Vorschläge:
          {suggestions.map((name) => (
            <button
              key={name}
              type="button"
              className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-xs text-foreground hover:border-primary/40"
              onClick={() => {
                if (input.current) input.current.value = name;
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        3 bis 64 Zeichen: Buchstaben, Zahlen, Punkt, Bindestrich, Unterstrich. Die Adresse lässt
        sich später nicht mehr ändern.
      </p>
    </form>
  );
}

function MailList({ number, address }: { number: AdminNumber; address: string }) {
  const queryClient = useQueryClient();
  const loadList = useServerFn(getMailListFn);
  const [openMail, setOpenMail] = useState<AdminMail | null>(null);
  const listQuery = useQuery({
    queryKey: ["admin", "mail", number.id],
    queryFn: () => loadList({ data: { numberId: number.id } }),
    staleTime: INBOX_POLL_MS,
    refetchInterval: INBOX_POLL_MS,
  });
  const result = listQuery.data;
  const emails = result?.ok ? result.emails : [];

  return (
    <div className="space-y-5">
      <Link
        to="/admin"
        search={{ bereich: "email" }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Alle Postfächer
      </Link>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <h1 className="break-all text-2xl font-bold sm:text-3xl">{address}</h1>
          <NumberLine number={number} />
        </div>
        <div className="flex items-center gap-2">
          <CopyButton value={address} label="Adresse kopieren" />
          <Button
            variant="outline"
            size="icon"
            aria-label="Postfach neu lesen"
            disabled={listQuery.isFetching}
            onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin", "mail"] })}
          >
            <RefreshCw className={listQuery.isFetching ? "animate-spin" : undefined} />
          </Button>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card shadow-card">
        {(listQuery.isError || (result && !result.ok)) && (
          <p role="alert" className="p-5 text-sm text-destructive">
            {result && !result.ok ? result.error : "Das Postfach ist gerade nicht erreichbar."}
          </p>
        )}
        {listQuery.isLoading ? (
          <div className="flex justify-center p-10">
            <Loader2 className="size-6 animate-spin text-ink-soft" />
          </div>
        ) : (
          result?.ok &&
          (emails.length === 0 ? (
            <div className="p-10 text-center">
              <Mail className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-semibold">Noch keine E-Mail eingegangen</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Das Postfach wird alle 20 Sekunden neu gelesen.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {emails.map((email) => {
                const code = extractCode(`${email.subject} ${email.preview}`);
                return (
                  <li
                    key={email.id}
                    className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
                  >
                    <button
                      type="button"
                      className="min-w-0 text-left"
                      onClick={() => setOpenMail(email)}
                    >
                      <span className="flex items-center gap-2">
                        {!email.isRead && (
                          <span className="size-2 shrink-0 rounded-full bg-primary" />
                        )}
                        <span className={email.isRead ? "truncate" : "truncate font-semibold"}>
                          {email.fromName || email.fromEmail}
                        </span>
                        {!email.isRead && <span className="sr-only">ungelesen</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-sm font-medium">
                        {email.subject || "(ohne Betreff)"}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-ink-soft">
                        {email.preview}
                      </span>
                    </button>
                    <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {email.attachmentCount > 0 && <Paperclip className="size-3.5" />}
                        {formatDateTime(email.receivedAt)}
                      </span>
                      {code && <CodeChip code={code} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          ))
        )}
      </section>

      <Dialog open={openMail != null} onOpenChange={(next) => !next && setOpenMail(null)}>
        {openMail && (
          <MailDialog numberId={number.id} email={openMail} onDeleted={() => setOpenMail(null)} />
        )}
      </Dialog>
    </div>
  );
}

function MailDialog({
  numberId,
  email,
  onDeleted,
}: {
  numberId: number;
  email: AdminMail;
  onDeleted: () => void;
}) {
  const remove = useAdminAction(useServerFn(deleteMailFn), {
    success: "E-Mail gelöscht",
    onDone: onDeleted,
  });
  const loadBody = useServerFn(getMailBodyFn);
  const bodyQuery = useQuery({
    queryKey: ["admin", "mail-body", numberId, email.id],
    queryFn: () => loadBody({ data: { numberId, messageId: email.id } }),
    staleTime: 5 * 60_000,
  });
  const result = bodyQuery.data;
  const mail = result?.ok ? result.mail : null;
  const code = mail ? extractCode(`${mail.subject} ${mail.text}`) : null;

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle className="break-words">{email.subject || "(ohne Betreff)"}</DialogTitle>
        <DialogDescription className="break-all">
          Von {email.fromName ? `${email.fromName} · ` : ""}
          {email.fromEmail} · {formatDateTime(email.receivedAt)}
        </DialogDescription>
      </DialogHeader>
      {bodyQuery.isLoading && (
        <div className="flex justify-center py-10">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {(bodyQuery.isError || (result && !result.ok)) && (
        <p role="alert" className="text-sm text-destructive">
          {result && !result.ok ? result.error : "Die E-Mail konnte nicht geladen werden."}
        </p>
      )}
      {mail && (
        <div className="space-y-4">
          {code && <CodeChip code={code} />}
          {mail.text.trim() ? (
            <p className="whitespace-pre-wrap break-words text-sm">{mail.text}</p>
          ) : mail.html ? (
            <iframe
              title="Inhalt der E-Mail"
              sandbox=""
              srcDoc={MAIL_FRAME_POLICY + mail.html}
              className="h-96 w-full rounded-md border border-border bg-card"
            />
          ) : (
            <p className="text-sm text-muted-foreground">Diese E-Mail hat keinen Text.</p>
          )}
          {mail.attachments.length > 0 && (
            <div>
              <p className="text-sm font-semibold">Anhänge</p>
              <ul className="mt-1 space-y-1 text-sm text-ink-soft">
                {mail.attachments.map((file, index) => (
                  <li key={`${index}-${file.filename}`} className="flex items-center gap-2">
                    <Paperclip className="size-3.5 shrink-0" />
                    <span className="min-w-0 break-all">{file.filename}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {Math.max(1, Math.round(file.sizeBytes / 1024))} KB
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end border-t border-border pt-4">
        <Button
          variant="outline"
          size="sm"
          disabled={remove.isPending}
          onClick={() => remove.mutate({ data: { numberId, messageId: email.id } })}
        >
          {remove.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
          E-Mail löschen
        </Button>
      </div>
    </DialogContent>
  );
}
