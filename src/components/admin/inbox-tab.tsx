import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessageSquareText, RefreshCw, Search, Smartphone } from "lucide-react";
import { useState } from "react";

import { Flag } from "@/components/flag";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminNumber } from "@/lib/admin.server";
import { formatDateTime } from "@/lib/format";
import { extractCode } from "@/lib/sms-rules";
import { CodeChip } from "./code-chip";
import { inboxNumbers, MAX_INBOX_NUMBERS, useInboxes } from "./use-inboxes";

export function InboxTab({
  numbers,
  error,
  selectedNumberId,
}: {
  numbers: AdminNumber[];
  error: string | null;
  selectedNumberId: number | null;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const selected = numbers.find((number) => number.id === selectedNumberId);
  const watched = selected ? [selected] : inboxNumbers(numbers);
  const inbox = useInboxes(watched, { live: true });

  const term = search.trim().toLowerCase();
  const shown = term
    ? inbox.messages.filter((message) =>
        `${message.from} ${message.body} ${message.phoneNumber}`.toLowerCase().includes(term),
      )
    : inbox.messages;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold sm:text-3xl">
          Dein Posteingang
          <span className="rounded-full border border-border bg-card px-2.5 py-0.5 font-sans text-xs font-medium text-ink-soft">
            {inbox.messages.length === 1 ? "1 Nachricht" : `${inbox.messages.length} Nachrichten`}
          </span>
          <StatusBadge tone="good">Live</StatusBadge>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Jeder Code und jede Nachricht an deine Nummern. Wird alle 20 Sekunden neu gelesen und
          nirgends gespeichert.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die Nummern konnten nicht geladen werden: {error}
        </p>
      )}

      {numbers.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Nummer wählen">
          <Link
            to="/admin"
            search={{ bereich: "posteingang" }}
            aria-current={!selected ? "true" : undefined}
            className={
              !selected
                ? "rounded-lg border-2 border-primary bg-accent px-3 py-1.5 text-sm font-semibold"
                : "rounded-lg border-2 border-border bg-card px-3 py-1.5 text-sm font-medium hover:border-primary/40"
            }
          >
            Alle Nummern
          </Link>
          {inboxNumbers(numbers).map((number) => {
            const active = number.id === selected?.id;
            return (
              <Link
                key={number.id}
                to="/admin"
                search={{ bereich: "posteingang", nummer: number.id }}
                aria-current={active ? "true" : undefined}
                className={
                  active
                    ? "inline-flex items-center gap-2 rounded-lg border-2 border-primary bg-accent px-3 py-1.5 font-mono text-sm font-medium"
                    : "inline-flex items-center gap-2 rounded-lg border-2 border-border bg-card px-3 py-1.5 font-mono text-sm hover:border-primary/40"
                }
              >
                {number.countryCode && <Flag code={number.countryCode} />}
                {number.phoneNumber}
                {number.status !== "active" && (
                  <span className="font-sans text-xs text-muted-foreground">inaktiv</span>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <section className="rounded-xl border border-border bg-card shadow-card">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Nachrichten durchsuchen"
              placeholder="Nachrichten durchsuchen"
              className="pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Posteingang neu lesen"
            disabled={inbox.fetching}
            onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin", "inbox"] })}
          >
            <RefreshCw className={inbox.fetching ? "animate-spin" : undefined} />
          </Button>
        </div>

        {inbox.errors.map((message) => (
          <p key={message} role="alert" className="px-5 pt-4 text-sm text-destructive">
            {message}
          </p>
        ))}

        {shown.length === 0 ? (
          <div className="p-10 text-center">
            <MessageSquareText className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">
              {inbox.loading
                ? "Posteingang wird gelesen …"
                : term
                  ? "Keine Nachricht passt zur Suche"
                  : numbers.length === 0
                    ? "Noch keine Nummern"
                    : "Noch keine SMS eingegangen"}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((message) => {
              const code = extractCode(message.body);
              return (
                <li
                  key={`${message.numberId}-${message.id}`}
                  className="grid gap-3 px-5 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start"
                >
                  <span className="hidden size-10 items-center justify-center rounded-lg bg-accent font-display text-base font-bold text-primary sm:flex">
                    {message.from.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{message.from}</p>
                    <p className="mt-0.5 break-words text-sm text-ink-soft">{message.body}</p>
                    <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                      <Smartphone className="size-3.5" /> An {message.phoneNumber}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(message.receivedAt)}
                    </span>
                    {code && <CodeChip code={code} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {!selected && numbers.length > MAX_INBOX_NUMBERS && (
        <p className="text-xs text-muted-foreground">
          „Alle Nummern“ liest die {MAX_INBOX_NUMBERS} neuesten Nummern.
        </p>
      )}
    </div>
  );
}
