import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { ProxyLinkState } from "@/lib/proxy-shop";
import { privateProxyQuery } from "@/lib/shop-queries";

export const Route = createFileRoute("/p/$token")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(privateProxyQuery(params.token)),
  head: () => ({
    meta: [
      { title: "Deine Proxys – smsFUX" },
      { name: "description", content: "Privater Zugang zu deinen Proxys." },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: PrivateProxyPage,
  errorComponent: PrivateError,
});

function Panel({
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

function PrivateError({ reset }: ErrorComponentProps) {
  return (
    <Panel
      title="Die Seite konnte nicht geladen werden"
      text="Bitte versuche es gleich noch einmal. Dein Link bleibt gültig."
    >
      <Button className="mt-6" onClick={() => reset()}>
        Erneut versuchen
      </Button>
    </Panel>
  );
}

const WAITING: ReadonlySet<ProxyLinkState> = new Set(["awaiting_payment", "provisioning"]);
const NOTICES: Partial<Record<ProxyLinkState, { title: string; text: string }>> = {
  not_found: { title: "Link ungültig", text: "Dieser Link ist nicht gültig." },
  revoked: {
    title: "Link gesperrt",
    text: "Dieser Link wurde gesperrt. Bitte melde dich bei uns.",
  },
  payment_failed: {
    title: "Zahlung nicht abgeschlossen",
    text: "Für diese Bestellung ist keine Zahlung eingegangen. Du kannst jederzeit neu bestellen.",
  },
  needs_review: {
    title: "Wir prüfen deine Bestellung",
    text: "Deine Zahlung ist da, die Proxys konnten aber noch nicht eingerichtet werden. Wir kümmern uns darum – dein Link bleibt gültig.",
  },
};

function PrivateProxyPage() {
  const { token } = Route.useParams();
  const query = useSuspenseQuery({
    ...privateProxyQuery(token),
    refetchInterval: (current) => {
      const data = current.state.data;
      return data && (WAITING.has(data.state) || data.supplierStatus === "processing")
        ? 10_000
        : false;
    },
  });
  const view = query.data;
  const [reveal, setReveal] = useState(false);

  if (WAITING.has(view.state) || view.supplierStatus === "processing") {
    return (
      <Panel
        title={
          view.state === "awaiting_payment"
            ? "Wir warten auf deine Zahlung"
            : "Deine Proxys werden eingerichtet"
        }
        text={
          view.state === "awaiting_payment"
            ? "Sobald die Zahlung bestätigt ist, erscheinen hier deine Zugänge. Die Seite aktualisiert sich von selbst."
            : "Die Zahlung ist da. Deine Zugänge erscheinen in wenigen Minuten hier."
        }
      >
        <Loader2 className="mx-auto mt-6 size-6 animate-spin text-primary" aria-hidden="true" />
      </Panel>
    );
  }
  const notice = NOTICES[view.state];
  if (notice) {
    return (
      <Panel title={notice.title} text={notice.text}>
        <Link
          to="/proxy"
          className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Zu den Proxys
        </Link>
      </Panel>
    );
  }
  if (view.proxies.length === 0) {
    return (
      <Panel
        title="Keine aktiven Proxys"
        text={
          view.supplierStatus === "expired"
            ? "Die Laufzeit dieser Proxys ist beendet."
            : "Für diese Bestellung sind gerade keine Zugänge aktiv. Bitte melde dich bei uns."
        }
      >
        <Link
          to="/proxy"
          className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Neue Proxys bestellen
        </Link>
      </Panel>
    );
  }

  const allLines = view.proxies
    .map(
      (proxy) =>
        `${proxy.host}:${proxy.httpPort ?? proxy.socksPort ?? ""}:${proxy.login ?? ""}:${proxy.password ?? ""}`,
    )
    .join("\n");

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
        Proxy · {view.label}
      </p>
      <h1 className="mt-1 text-3xl font-bold">Deine Proxys</h1>
      <p className="mt-2 text-sm text-ink-soft">
        {view.proxies.length} Zugänge, aktiv bis{" "}
        <span className="font-semibold text-foreground">
          {view.expiresAt ? formatDateTime(view.expiresAt) : "–"}
        </span>
        . Speichere diese Seite: Nur über diesen Link kommst du an deine Zugänge.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setReveal(!reveal)}>
          {reveal ? <EyeOff /> : <Eye />} {reveal ? "Passwörter verbergen" : "Passwörter zeigen"}
        </Button>
        <CopyButton variant="outline" size="sm" label="Alle Proxys kopieren" value={allLines}>
          Alle als host:port:login:pass kopieren
        </CopyButton>
      </div>
      <ul className="mt-4 space-y-3">
        {view.proxies.map((proxy, index) => (
          <li
            key={`${proxy.host}-${index}`}
            className="rounded-xl border border-border bg-card p-4 shadow-card"
          >
            <dl className="grid gap-2 text-sm sm:grid-cols-5">
              <div>
                <dt className="text-xs text-muted-foreground">Host</dt>
                <dd className="break-all font-mono">{proxy.host}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">HTTP-Port</dt>
                <dd className="font-mono">{proxy.httpPort ?? "–"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">SOCKS5-Port</dt>
                <dd className="font-mono">{proxy.socksPort ?? "–"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Login</dt>
                <dd className="break-all font-mono">{proxy.login ?? "–"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Passwort</dt>
                <dd className="break-all font-mono">
                  {proxy.password ? (reveal ? proxy.password : "••••••••") : "–"}
                </dd>
              </div>
            </dl>
            {proxy.login && proxy.password && (
              <CopyButton
                className="mt-3"
                variant="ghost"
                size="sm"
                label={`Proxy ${index + 1} kopieren`}
                value={`${proxy.host}:${proxy.httpPort ?? proxy.socksPort ?? ""}:${proxy.login}:${proxy.password}`}
              >
                Kopieren
              </CopyButton>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
