import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Clock,
  Code2,
  Inbox,
  MessageSquareText,
  Phone,
  Plus,
  Receipt,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";

import { CopyButton } from "@/components/copy-button";
import { Flag } from "@/components/flag";
import { numberStatusBadge, StatusBadge } from "@/components/status-badge";
import type { AdminDashboard } from "@/lib/admin.server";
import {
  countryLabel,
  formatDateTime,
  formatProviderEur,
  formatRemaining,
  formatUsd,
} from "@/lib/format";
import { extractCode, formatMoney } from "@/lib/sms-rules";
import { isLow } from "./balance-menu";
import { CodeChip } from "./code-chip";
import { DashboardOverview } from "./dashboard-overview";
import { countPerDay, lastDays, Sparkline, sumPerDay } from "./sparkline";
import { inboxNumbers, MAX_INBOX_NUMBERS, useInboxes } from "./use-inboxes";

const MONTH_PRODUCTS = [
  ["sms", "SMS"],
  ["esim", "eSIM"],
  ["alias", "Alias"],
  ["proxy", "Proxy"],
] as const;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SOON_MS = 3 * 24 * 60 * 60 * 1000;

function Card({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  return (
    <section
      className={`rounded-xl border border-border bg-card shadow-card ${flush ? "" : "p-5"}`}
    >
      {children}
    </section>
  );
}

function CardLabel({ icon: Icon, children }: { icon: typeof Clock; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2.5 text-sm font-semibold">
      <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-ink-soft">
        <Icon className="size-4" />
      </span>
      {children}
    </p>
  );
}

function greeting(hour: number): string {
  if (hour < 11) return "Guten Morgen";
  if (hour < 18) return "Guten Tag";
  return "Guten Abend";
}

export function DashboardHome({ data }: { data: AdminDashboard }) {
  const now = new Date();
  const watched = inboxNumbers(data.numbers);
  const inbox = useInboxes(watched);

  const active = data.numbers.filter((number) => number.status === "active");
  const nextExpiring = [...active].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];
  const expiringSoon = active.filter(
    (number) => new Date(number.expiresAt).getTime() - now.getTime() < SOON_MS,
  );
  const newestWithCode = inbox.messages.find((message) => extractCode(message.body));
  const newestCode = newestWithCode ? extractCode(newestWithCode.body) : null;
  const smsThisWeek = inbox.messages.filter(
    (message) => now.getTime() - new Date(message.receivedAt).getTime() < WEEK_MS,
  ).length;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const paidThisMonth = data.orders.filter(
    (order) =>
      order.paymentStatus === "paid" &&
      order.environment === "live" &&
      new Date(order.createdAt).getTime() >= monthStart,
  );
  const monthTotal = MONTH_PRODUCTS.reduce((sum, [key]) => sum + data.monthSales[key].cents, 0);
  const problems = data.orders.filter((order) => order.fulfillmentStatus === "needs_review");
  const days = lastDays(now);
  const numbersTrend = countPerDay(
    days,
    data.numbers
      .filter((number) => number.status !== "cancelled")
      .map((number) => ({ from: number.purchasedAt, to: number.expiresAt })),
  );
  const smsTrend = sumPerDay(
    days,
    inbox.messages.map((message) => ({ at: message.receivedAt })),
  );
  const revenueTrend = sumPerDay(
    days,
    data.orders
      .filter((order) => order.paymentStatus === "paid" && order.environment === "live")
      .map((order) => ({ at: order.createdAt, amount: order.priceCents })),
  );
  const newestNumbers = [...data.numbers]
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))
    .slice(0, 5);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {new Intl.DateTimeFormat("de-DE", {
              weekday: "long",
              day: "numeric",
              month: "long",
            }).format(now)}
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{greeting(now.getHours())}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {active.length === 1
              ? "Du hast 1 aktive Nummer."
              : `Du hast ${active.length} aktive Nummern.`}
          </p>
        </div>
        <Link
          to="/admin"
          search={{ bereich: "kaufen" }}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-lift hover:bg-primary/90"
        >
          <Plus className="size-4" /> Nummer kaufen
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardLabel icon={Code2}>Neuester Code</CardLabel>
          {newestWithCode && newestCode ? (
            <>
              <p className="mt-4 font-mono text-3xl font-medium tracking-wider">{newestCode}</p>
              <p className="mt-1 truncate text-sm text-muted-foreground">
                {newestWithCode.from} · {formatDateTime(newestWithCode.receivedAt)}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <CopyButton value={newestCode} label="Kopieren" />
                <Link
                  to="/admin"
                  search={{ bereich: "posteingang" }}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
                >
                  Posteingang öffnen <ArrowRight className="size-4" />
                </Link>
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              {inbox.loading ? "Posteingang wird gelesen …" : "Noch kein Code eingegangen."}
            </p>
          )}
        </Card>

        <Card>
          <CardLabel icon={Clock}>Läuft als Nächstes ab</CardLabel>
          {nextExpiring ? (
            <>
              <p className="mt-4 flex items-center gap-2.5 font-mono text-xl font-medium">
                {nextExpiring.countryCode && (
                  <Flag code={nextExpiring.countryCode} className="h-5 w-7" />
                )}
                {nextExpiring.phoneNumber}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {countryLabel(nextExpiring.countryCode, nextExpiring.countryName)}
                <StatusBadge tone="wait">
                  {formatRemaining(nextExpiring.expiresAt, now)}
                </StatusBadge>
              </p>
              <Link
                to="/admin"
                search={{ bereich: "nummern" }}
                className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary"
              >
                Details <ArrowRight className="size-4" />
              </Link>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">Keine aktive Nummer.</p>
          )}
        </Card>

        <section className="rounded-xl bg-linear-to-br from-hero-from to-hero-to p-5 text-primary-foreground shadow-lift sm:col-span-2 xl:col-span-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Wallet className="size-4" /> Guthaben bei Anbietern
          </p>
          <ul className="mt-3 space-y-3">
            {data.providerBalances.map((balance) => (
              <li key={balance.key} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{balance.product} <span className="font-normal text-primary-foreground/70">· {balance.label}</span></p>
                  {(balance.error ?? balance.note) && <p className="text-xs text-primary-foreground/70">{balance.error ?? balance.note}</p>}
                  {balance.topUpUrl && (
                    <a href={balance.topUpUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-highlight hover:underline">
                      <Plus className="size-3" /> Aufladen
                    </a>
                  )}
                </div>
                {balance.amountUsd != null && (
                  <div className="shrink-0 text-right">
                    <p className={`font-display text-2xl font-extrabold ${isLow(balance) ? "text-highlight" : ""}`}>{formatProviderEur(balance.amountUsd, data.usdToEur)}</p>
                    {data.usdToEur != null && <p className="text-xs text-primary-foreground/70">{formatUsd(balance.amountUsd)}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardLabel icon={Phone}>Aktive Nummern</CardLabel>
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="font-display text-3xl font-extrabold">{active.length}</p>
            <Sparkline values={numbersTrend} label="Nummern in den letzten 7 Tagen" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {expiringSoon.length === 1
              ? "1 läuft in den nächsten 3 Tagen ab"
              : `${expiringSoon.length} laufen in den nächsten 3 Tagen ab`}
          </p>
        </Card>
        <Card>
          <CardLabel icon={MessageSquareText}>SMS diese Woche</CardLabel>
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="font-display text-3xl font-extrabold">{smsThisWeek}</p>
            <Sparkline values={smsTrend} label="SMS in den letzten 7 Tagen" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {inbox.messages.length} insgesamt empfangen
          </p>
        </Card>
        <Card>
          <CardLabel icon={Receipt}>Einnahmen diesen Monat</CardLabel>
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="font-display text-3xl font-extrabold">{formatMoney(monthTotal, "eur")}</p>
            <Sparkline values={revenueTrend} label="SMS-Einnahmen in den letzten 7 Tagen" />
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {MONTH_PRODUCTS.map(([key, label]) => (
              <li key={key} className="flex justify-between gap-2">
                <span>{label} ({data.monthSales[key].count})</span>
                <span className="font-semibold text-foreground">{formatMoney(data.monthSales[key].cents, "eur")}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {problems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4">
          <div className="flex min-w-0 items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold">Braucht deine Aufmerksamkeit</p>
              <p className="text-ink-soft">
                {problems.length === 1
                  ? "1 bezahlte Bestellung wartet auf deine Prüfung."
                  : `${problems.length} bezahlte Bestellungen warten auf deine Prüfung.`}
              </p>
            </div>
          </div>
          <Link
            to="/admin"
            search={{ bereich: "bestellungen" }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-warning px-3.5 py-2 text-sm font-semibold text-primary-foreground"
          >
            Bestellungen ansehen <ArrowRight className="size-4" />
          </Link>
        </div>
      )}

      <p className="pt-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Kunden &amp; eSIM
      </p>
      <DashboardOverview />

      <p className="pt-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Letzte Aktivitäten
      </p>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card flush>
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <CardLabel icon={Phone}>Neueste Nummern</CardLabel>
            <Link
              to="/admin"
              search={{ bereich: "nummern" }}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
            >
              Alle anzeigen <ArrowRight className="size-4" />
            </Link>
          </div>
          {data.numbersError ? (
            <p className="px-5 py-4 text-sm text-destructive">{data.numbersError}</p>
          ) : newestNumbers.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">Noch keine Nummern.</p>
          ) : (
            <ul className="divide-y divide-border">
              {newestNumbers.map((number) => {
                const badge = numberStatusBadge(number.status);
                return (
                  <li
                    key={number.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3"
                  >
                    {number.countryCode ? (
                      <Flag code={number.countryCode} className="h-5 w-7" />
                    ) : (
                      <span className="w-7" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-medium">{number.phoneNumber}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {countryLabel(number.countryCode, number.countryName)}
                        <StatusBadge tone={badge.tone}>
                          {number.status === "active"
                            ? formatRemaining(number.expiresAt, now)
                            : badge.label}
                        </StatusBadge>
                      </p>
                    </div>
                    <Link
                      to="/admin"
                      search={{ bereich: "posteingang", nummer: number.id }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent"
                    >
                      <Inbox className="size-3.5" /> Posteingang
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card flush>
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <CardLabel icon={MessageSquareText}>Neueste Nachrichten</CardLabel>
            <Link
              to="/admin"
              search={{ bereich: "posteingang" }}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
            >
              Posteingang öffnen <ArrowRight className="size-4" />
            </Link>
          </div>
          {inbox.errors.map((error) => (
            <p key={error} className="px-5 pt-3 text-sm text-destructive">
              {error}
            </p>
          ))}
          {inbox.messages.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">
              {inbox.loading ? "Posteingang wird gelesen …" : "Noch keine SMS eingegangen."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {inbox.messages.slice(0, 4).map((message) => {
                const code = extractCode(message.body);
                return (
                  <li key={`${message.numberId}-${message.id}`} className="px-5 py-3 text-sm">
                    <p className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{message.from}</span>{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          → {message.phoneNumber}
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(message.receivedAt)}
                      </span>
                    </p>
                    <p className="mt-1 break-words text-ink-soft">{message.body}</p>
                    {code && (
                      <div className="mt-2">
                        <CodeChip code={code} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {data.numbers.length > MAX_INBOX_NUMBERS && (
            <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
              Gelesen werden die {MAX_INBOX_NUMBERS} neuesten Nummern.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
