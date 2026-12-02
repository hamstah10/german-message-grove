import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Loader2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRemaining } from "@/lib/format";
import { privateNumberQuery } from "@/lib/shop-queries";
import type { PrivateNumberView } from "@/lib/shop.server";
import { durationLabel, MIN_POLL_MS, nextPollDelayMs, numberTypeLabel } from "@/lib/sms-rules";

export const Route = createFileRoute("/n/$token")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(privateNumberQuery(params.token)),
  head: () => ({
    meta: [
      { title: "Deine Nummer – SMS Desk" },
      { name: "description", content: "Privater Zugang zu deiner Nummer und deinen SMS." },
      // Private page: keep it out of search engines and never leak the address to other sites.
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Deine Nummer – SMS Desk" },
      { property: "og:description", content: "Privater Zugang zu deiner Nummer und deinen SMS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivateNumberPage,
  errorComponent: PrivateError,
  notFoundComponent: () => <InfoPanel title="Link ungültig" text="Dieser Link ist nicht gültig." />,
});

function PrivateError({ reset }: ErrorComponentProps) {
  return (
    <InfoPanel
      title="Die Seite konnte nicht geladen werden"
      text="Bitte versuche es gleich noch einmal. Dein Link bleibt gültig."
    >
      <Button className="mt-6" onClick={() => reset()}>
        Erneut versuchen
      </Button>
    </InfoPanel>
  );
}

function InfoPanel({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-3 text-ink-soft">{text}</p>
      {children}
    </div>
  );
}

/** How often the open page asks again; pages that are done stop asking. */
function refetchDelay(view: PrivateNumberView | undefined): number | false {
  if (!view) return false;
  // Waiting for payment or purchase only reads the order, not the SMS provider.
  if (view.state === "awaiting_payment" || view.state === "provisioning") return 4000;
  if (view.state === "ready") return nextPollDelayMs(view.retryAfterSeconds);
  return false;
}

function PrivateNumberPage() {
  const { token } = Route.useParams();
  const { data, refetch, isFetching } = useSuspenseQuery({
    ...privateNumberQuery(token),
    refetchInterval: (query) => refetchDelay(query.state.data),
    // Only while the tab is open and visible.
    refetchIntervalInBackground: false,
  });

  // The clock exists only in the browser; rendering it on the server would not match.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const sinceCheckMs = now ? now.getTime() - new Date(data.checkedAt).getTime() : 0;
  const refreshLocked = isFetching || sinceCheckMs < MIN_POLL_MS;

  switch (data.state) {
    case "not_found":
      return (
        <InfoPanel
          title="Link ungültig"
          text="Zu diesem Link gibt es keine Nummer. Prüfe, ob der Link vollständig ist."
        />
      );
    case "revoked":
      return (
        <InfoPanel
          title="Dieser Link wurde gesperrt"
          text="Der Zugang über diesen Link ist nicht mehr möglich. Wende dich an den Betreiber, wenn du einen neuen Link brauchst."
        />
      );
    case "payment_failed":
      return (
        <InfoPanel
          title="Die Zahlung wurde nicht abgeschlossen"
          text="Es wurde keine Nummer gekauft. Du kannst es mit einem neuen Kauf noch einmal versuchen."
        >
          <Link
            to="/"
            hash="angebote"
            className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Zu den Angeboten
          </Link>
        </InfoPanel>
      );
    case "awaiting_payment":
      return (
        <InfoPanel
          title="Zahlung wird bestätigt"
          text="Sobald deine Zahlung bestätigt ist, wird deine Nummer bereitgestellt. Diese Seite aktualisiert sich von selbst."
        >
          <Loader2 className="mx-auto mt-6 size-6 animate-spin text-ink-soft" />
          <SaveLinkHint />
        </InfoPanel>
      );
    case "provisioning":
      return (
        <InfoPanel
          title="Deine Nummer wird bereitgestellt"
          text="Die Zahlung ist bestätigt. Deine Nummer erscheint gleich hier – bitte lass die Seite geöffnet."
        >
          <Loader2 className="mx-auto mt-6 size-6 animate-spin text-ink-soft" />
          <SaveLinkHint />
        </InfoPanel>
      );
    case "needs_review":
      return (
        <InfoPanel
          title="Wir prüfen deine Bestellung"
          text="Deine Zahlung ist angekommen, aber die Nummer konnte nicht automatisch bereitgestellt werden. Der Betreiber kümmert sich darum – dein Link bleibt gültig."
        >
          <SaveLinkHint />
        </InfoPanel>
      );
    case "cancelled":
      return (
        <InfoPanel
          title="Diese Nummer wurde storniert"
          text="Die Nummer ist nicht mehr aktiv und empfängt keine SMS."
        />
      );
    default:
      break;
  }

  const expired = data.state === "expired";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-xl border border-border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {data.countryName} · {numberTypeLabel(data.numberType ?? "")} ·{" "}
            {durationLabel(data.duration ?? "")}
          </p>
          {expired ? (
            <StatusBadge tone="neutral">Abgelaufen</StatusBadge>
          ) : (
            <StatusBadge tone="good">Aktiv</StatusBadge>
          )}
        </div>
        <h1 className="mt-3 break-all font-mono text-3xl font-medium tracking-tight sm:text-4xl">
          {data.phoneNumber}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {data.phoneNumber && <CopyButton value={data.phoneNumber} label="Nummer kopieren" />}
          <span className="text-sm text-ink-soft">
            {expired ? "Abgelaufen am" : "Gültig bis"} {formatDateTime(data.expiresAt)}
            {now && !expired && ` · ${formatRemaining(data.expiresAt, now)}`}
          </span>
        </div>
      </div>

      <SaveLinkHint />

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">Posteingang</h2>
          {!expired && (
            <Button
              variant="outline"
              size="sm"
              disabled={refreshLocked}
              onClick={() => void refetch()}
            >
              <RefreshCw className={isFetching ? "animate-spin" : undefined} />
              Aktualisieren
            </Button>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {expired
            ? "Die Nummer ist abgelaufen und empfängt keine neuen SMS mehr."
            : "Neue SMS erscheinen automatisch, solange diese Seite geöffnet ist."}
        </p>

        {!data.inboxAvailable && (
          <p role="status" className="mt-4 rounded-md bg-warning-soft p-3 text-sm">
            Der Posteingang ist gerade nicht erreichbar. Wir versuchen es automatisch erneut.
          </p>
        )}

        {data.messages.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-input bg-card p-10 text-center">
            <h3 className="text-lg font-semibold">Noch keine SMS</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {expired
                ? "Es sind keine Nachrichten vorhanden."
                : "Sobald eine SMS an deine Nummer geht, steht sie hier."}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.messages.map((message) => (
              <li key={message.id} className="rounded-xl border border-border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <p className="min-w-0 truncate text-sm font-semibold">{message.from}</p>
                  <time
                    className="shrink-0 text-xs text-muted-foreground"
                    dateTime={message.receivedAt}
                  >
                    {formatDateTime(message.receivedAt)}
                  </time>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words font-mono text-sm">
                  {message.body}
                </p>
                <CopyButton value={message.body} label="Text kopieren" className="mt-3" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SaveLinkHint() {
  return (
    <div className="mt-6 rounded-xl border border-signal/40 bg-signal-soft p-4 text-left">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <p className="min-w-0 text-sm">
          <span className="font-semibold">Speichere diesen Link.</span> Er ist dein einziger Zugang
          zu Nummer und SMS – gib ihn nicht weiter.
        </p>
        <CopyButton value={() => window.location.href} label="Link kopieren" className="shrink-0" />
      </div>
    </div>
  );
}
