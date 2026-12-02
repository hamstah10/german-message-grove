import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowRight, Clock, CreditCard, Inbox, MessageSquareText } from "lucide-react";

import { durationLabel, formatMoney, numberTypeLabel } from "@/lib/sms-rules";
import { catalogQuery } from "@/lib/shop-queries";
import type { PublicOffer } from "@/lib/shop.server";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  head: () => ({
    meta: [
      { title: "SMS Desk – virtuelle Nummer kaufen und SMS online empfangen" },
      {
        name: "description",
        content:
          "Virtuelle Telefonnummer für eine feste Laufzeit kaufen, per Karte bezahlen und eingehende SMS über einen privaten Link im Browser lesen.",
      },
      {
        property: "og:title",
        content: "SMS Desk – virtuelle Nummer kaufen und SMS online empfangen",
      },
      {
        property: "og:description",
        content: "Nummer wählen, online bezahlen, SMS über deinen privaten Link lesen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
  errorComponent: CatalogError,
  notFoundComponent: () => <p className="p-8 text-center">Seite nicht gefunden.</p>,
});

function CatalogError({ reset }: ErrorComponentProps) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Die Angebote konnten nicht geladen werden</h1>
      <p className="mt-2 text-muted-foreground">Bitte versuche es in einem Moment noch einmal.</p>
      <button
        onClick={() => reset()}
        className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        Erneut versuchen
      </button>
    </div>
  );
}

const STEPS = [
  {
    icon: MessageSquareText,
    title: "Nummer wählen",
    text: "Land, Nummerntyp und Laufzeit aussuchen. Der Preis steht direkt dabei.",
  },
  {
    icon: CreditCard,
    title: "Online bezahlen",
    text: "Sicher per Karte. Deine Nummer wird erst nach bestätigter Zahlung für dich gekauft.",
  },
  {
    icon: Inbox,
    title: "SMS lesen",
    text: "Du bekommst einen privaten Link. Dort stehen deine Nummer und alle eingehenden SMS.",
  },
];

function groupByCountry(offers: PublicOffer[]): Array<{ country: string; offers: PublicOffer[] }> {
  const groups = new Map<string, PublicOffer[]>();
  for (const offer of offers) {
    const list = groups.get(offer.countryName) ?? [];
    list.push(offer);
    groups.set(offer.countryName, list);
  }
  return [...groups.entries()].map(([country, list]) => ({ country, offers: list }));
}

function Index() {
  const { data: offers } = useSuspenseQuery(catalogQuery);
  const groups = groupByCountry(offers);

  return (
    <div>
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-signal/40 bg-signal-soft px-3 py-1 text-xs font-medium text-signal-strong">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
              Nur SMS-Empfang · kein Konto nötig
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] sm:text-5xl md:text-6xl">
              Eine Nummer auf Zeit. Deine SMS im Browser.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-soft">
              Kaufe eine virtuelle Telefonnummer für genau die Laufzeit, die du brauchst, und lies
              eingehende SMS über deinen privaten Link.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#angebote"
                className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lift transition-colors hover:bg-primary/90"
              >
                Angebote ansehen <ArrowRight className="size-4" />
              </a>
              <Link
                to="/regeln"
                className="inline-flex items-center rounded-md border border-input bg-card px-5 py-3 text-sm font-semibold hover:bg-secondary"
              >
                Nutzungsregeln
              </Link>
            </div>
          </div>

          <div
            className="self-start rounded-xl border border-border bg-card p-5 shadow-card"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-mono text-sm text-ink-soft">+44 7700 900123</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-signal-strong">
                <span className="size-1.5 rounded-full bg-signal" /> aktiv
              </span>
            </div>
            <div className="space-y-3 pt-4">
              <div className="rounded-lg bg-secondary p-3">
                <p className="text-xs text-muted-foreground">Beispiel-Absender · gerade eben</p>
                <p className="mt-1 font-mono text-sm">Dein Bestätigungscode lautet 482 913</p>
              </div>
              <div className="rounded-lg bg-secondary p-3">
                <p className="text-xs text-muted-foreground">Beispiel-Absender · vor 4 Min.</p>
                <p className="mt-1 font-mono text-sm">Willkommen! Deine Anmeldung ist bestätigt.</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Beispielansicht deines Posteingangs
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-semibold">So funktioniert es</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <step.icon className="size-4" />
                </span>
                <span className="font-mono text-xs text-muted-foreground">Schritt {index + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="angebote" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">Aktuelle Angebote</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Preise inklusive Steuern. Die Verfügbarkeit wird vor der Zahlung live geprüft.
            </p>
          </div>
        </div>

        {groups.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-input bg-card p-10 text-center">
            <h3 className="text-lg font-semibold">Noch keine Angebote</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Im Moment ist keine Nummer im Verkauf. Schau bald wieder vorbei.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {groups.map((group) => (
              <div key={group.country}>
                <h3 className="text-lg font-semibold">{group.country}</h3>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.offers.map((offer) => (
                    <li key={offer.id}>
                      <Link
                        to="/kaufen/$offerId"
                        params={{ offerId: offer.id }}
                        className="group flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-lift"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-ink-soft">
                            {numberTypeLabel(offer.numberType)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="size-3.5" /> {durationLabel(offer.duration)}
                          </span>
                        </div>
                        <p className="mt-5 font-display text-3xl font-semibold">
                          {formatMoney(offer.priceCents, offer.currency)}
                        </p>
                        <p className="mt-1 text-sm text-ink-soft">
                          Nummer aus {offer.countryName} für {durationLabel(offer.duration)}
                        </p>
                        <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                          Auswählen
                          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <div className="rounded-xl border border-border bg-secondary p-6">
          <h2 className="text-xl font-semibold">Wichtig vor dem Kauf</h2>
          <ul className="mt-3 grid gap-2 text-sm text-ink-soft md:grid-cols-2">
            <li>
              • Die Nummer gilt nur für die gekaufte Laufzeit und empfängt danach keine SMS mehr.
            </li>
            <li>• Es können nur SMS empfangen werden – Versand und Anrufe sind nicht möglich.</li>
            <li>• Nicht für Banken, Zahlungsdienste, Krypto, Behörden oder Identitätsprüfungen.</li>
            <li>• Kein Betrug, kein Spam, keine Täuschung – sonst wird der Zugang gesperrt.</li>
          </ul>
          <Link
            to="/regeln"
            className="mt-4 inline-block text-sm font-semibold underline underline-offset-4"
          >
            Alle Nutzungsregeln lesen
          </Link>
        </div>
      </section>
    </div>
  );
}
