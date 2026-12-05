import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Loader2, RefreshCw } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { EsimQr } from "@/components/esim-qr";
import { Button } from "@/components/ui/button";
import { esimStatus, formatEsimDate, formatEsimMb } from "@/lib/esim-account";
import type { PrivateEsimView } from "@/lib/esim-orders.server";
import { esimPlanLabel } from "@/lib/esim-rules";
import { privateEsimQuery } from "@/lib/shop-queries";

export const Route = createFileRoute("/e/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(privateEsimQuery(params.token)),
  head: () => ({
    meta: [
      { title: "Deine eSIM – smsFUX" },
      { name: "description", content: "Privater Zugang zu deiner eSIM und ihrem QR-Code." },
      // Private page: keep it out of search engines and never leak the address to other sites.
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Deine eSIM – smsFUX" },
      { property: "og:description", content: "Privater Zugang zu deiner eSIM und ihrem QR-Code." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivateEsimPage,
  errorComponent: PrivateError,
  notFoundComponent: () => <Panel title="Link ungültig" text="Dieser Link ist nicht gültig." />,
});

function Panel({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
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
    <Panel title="Die Seite konnte nicht geladen werden" text="Bitte versuche es gleich noch einmal. Dein Link bleibt gültig.">
      <Button className="mt-6" onClick={() => reset()}>Erneut versuchen</Button>
    </Panel>
  );
}

const WAITING: ReadonlySet<PrivateEsimView["state"]> = new Set(["awaiting_payment", "provisioning"]);

function PrivateEsimPage() {
  const { token } = Route.useParams();
  // While the payment or the issue is still running the page asks again by itself.
  const query = useSuspenseQuery({
    ...privateEsimQuery(token),
    refetchInterval: (current) => (current.state.data && WAITING.has(current.state.data.state) ? 5_000 : false),
  });
  const view = query.data;

  if (view.state === "not_found") return <Panel title="Link ungültig" text="Zu diesem Link gibt es keine eSIM. Bitte prüfe, ob du ihn vollständig kopiert hast." />;
  if (view.state === "revoked") return <Panel title="Link gesperrt" text="Dieser Link wurde gesperrt. Bitte wende dich an den Verkäufer." />;
  if (view.state === "payment_failed") {
    return (
      <Panel title="Zahlung nicht abgeschlossen" text="Für diese Bestellung ist keine Zahlung eingegangen. Du kannst die eSIM einfach neu buchen.">
        <Link to="/esim" className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">eSIM-Tarife ansehen</Link>
      </Panel>
    );
  }
  if (view.state === "awaiting_payment" || view.state === "provisioning") {
    return (
      <Panel
        title={view.state === "awaiting_payment" ? "Wir warten auf deine Zahlung" : "Deine eSIM wird ausgestellt"}
        text={view.state === "awaiting_payment"
          ? "Sobald deine Zahlung bestätigt ist, erscheint hier deine eSIM. Diese Seite aktualisiert sich von selbst."
          : "Die Zahlung ist da. Dein QR-Code erscheint gleich hier."}
      >
        <Loader2 role="status" aria-label="Wird geprüft" className="mx-auto mt-6 size-6 animate-spin text-ink-soft motion-reduce:animate-none" />
      </Panel>
    );
  }
  if (view.state === "needs_review") {
    return <Panel title="Wir kümmern uns darum" text="Deine Zahlung ist eingegangen, die eSIM konnte aber noch nicht automatisch ausgestellt werden. Der Verkäufer prüft das; dein Link bleibt gültig." />;
  }

  const [, address, matchingId] = (view.activationCode ?? "").split("$");
  const label = view.region && view.days ? esimPlanLabel({ region: view.region, days: view.days, gb: view.gb }) : "eSIM";
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Deine eSIM</p>
          <h1 className="mt-1 text-3xl font-bold">{label}</h1>
        </div>
        <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          <RefreshCw className={query.isFetching ? "animate-spin motion-reduce:animate-none" : undefined} /> Aktualisieren
        </Button>
      </div>

      {!view.liveAvailable && (
        <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die Angaben zu deiner eSIM konnten gerade nicht abgerufen werden. Bitte versuche es gleich noch einmal.
        </p>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-start">
        {view.activationCode && (
          <section className="rounded-xl border border-border bg-card p-5 text-center shadow-card" aria-labelledby="qr-title">
            <h2 id="qr-title" className="font-semibold">QR-Code scannen</h2>
            <EsimQr value={view.activationCode} className="mx-auto mt-4 w-full max-w-56 rounded-lg" />
            <p className="mt-3 text-xs text-muted-foreground">Installiere die eSIM nur einmal und lösche sie danach nicht vom Gerät.</p>
            <a
              href={`https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=${encodeURIComponent(view.activationCode)}`}
              className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4"
            >
              Auf diesem iPhone installieren
            </a>
          </section>
        )}

        <div className="min-w-0 space-y-6">
          <section className="rounded-xl border border-border bg-card p-5 shadow-card" aria-labelledby="install-title">
            <h2 id="install-title" className="font-semibold">So installierst du die eSIM</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
              <li>Verbinde dein Gerät mit dem WLAN.</li>
              <li>Öffne die Einstellungen für Mobilfunk bzw. SIM-Karten und wähle „eSIM hinzufügen“.</li>
              <li>Scanne den QR-Code oder gib die Daten unten von Hand ein.</li>
              <li>Schalte am Reiseziel Datenroaming für diese eSIM ein.</li>
            </ol>
            {address && matchingId && (
              <dl className="mt-4 space-y-3 border-t border-border pt-4 text-sm">
                {([["SM-DP+-Adresse", address], ["Aktivierungscode", matchingId]] as const).map(([name, value]) => (
                  <div key={name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{name}</dt>
                      <dd className="mt-0.5 break-all font-mono">{value}</dd>
                    </div>
                    <CopyButton variant="outline" size="sm" label={`${name} kopieren`} value={value}>Kopieren</CopyButton>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-5 shadow-card" aria-labelledby="usage-title">
            <h2 id="usage-title" className="font-semibold">Status und Verbrauch</h2>
            <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
              {([
                ["Status", esimStatus(view.status)],
                ["Gültig bis", view.expiresAt ? formatEsimDate(view.expiresAt) : "Beginnt mit der ersten Nutzung"],
                ["Verbraucht", formatEsimMb(view.dataUsedMb)],
                ["Verbleibend", view.gb === null ? "Unbegrenzt" : formatEsimMb(view.dataLeftMb)],
              ] as const).map(([name, value]) => (
                <div key={name} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{name}</dt>
                  <dd className="mt-1 break-words font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
