import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Globe2,
  Inbox,
  Link2,
  MessageSquareText,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wifi,
} from "lucide-react";

const title = "smsFUX – SMS Nummer und eSIM online";
const description =
  "SMS Nummern für den privaten SMS-Empfang und eSIM-Datenpakete für Deutschland und Europa – übersichtlich bei smsFUX.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
  notFoundComponent: () => <p className="p-8 text-center">Seite nicht gefunden.</p>,
});

const smsBenefits = [
  "Nummer für eine feste Laufzeit",
  "Eingehende SMS im privaten Posteingang",
  "Ohne Kundenkonto, direkt per privatem Link",
];

const esimBenefits = [
  "Datenpakete für Deutschland und Europa",
  "Festes Datenvolumen oder unbegrenzt",
  "Digitale Einrichtung per QR-Code",
];

function LandingPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div
          className="pointer-events-none absolute -right-28 -top-36 size-[28rem] rounded-full bg-highlight/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-48 -left-28 size-[26rem] rounded-full bg-primary-foreground/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:items-center md:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
              SMS Nummer & eSIM · direkt bei smsFUX
            </p>
            <h1 className="mt-6 max-w-2xl text-4xl font-extrabold leading-[1.06] sm:text-5xl md:text-6xl">
              SMS empfangen. Mobil surfen. <span className="text-highlight">Einfach online.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-primary-foreground/85">
              Zwei digitale Produkte für mehr Flexibilität: eine private SMS Nummer auf Zeit oder
              mobiles Internet per eSIM – klar auswählen und ohne unnötige Umwege nutzen.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/angebote"
                onClick={() =>
                  window.__lovableEvents?.track?.("project.product_clicked", {
                    product: "sms_number",
                    placement: "home_hero",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-primary shadow-lift transition-colors hover:bg-background/90"
              >
                SMS Nummer wählen <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                to="/esim"
                onClick={() =>
                  window.__lovableEvents?.track?.("project.product_clicked", {
                    product: "esim",
                    placement: "home_hero",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border border-primary-foreground/30 px-5 py-3 text-sm font-semibold transition-colors hover:bg-primary-foreground/10"
              >
                eSIM entdecken <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary-foreground/80">
              <li className="flex items-center gap-2">
                <Check className="size-4 text-signal" aria-hidden="true" /> Ohne Kundenkonto
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-signal" aria-hidden="true" /> Digitaler Zugang
              </li>
              <li className="flex items-center gap-2">
                <Check className="size-4 text-signal" aria-hidden="true" /> Transparente Auswahl
              </li>
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-md" aria-label="Beispielansicht der smsFUX-Produkte">
            <div className="rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 p-5 shadow-lift backdrop-blur-sm sm:p-6">
              <div className="flex items-center justify-between border-b border-primary-foreground/20 pb-4">
                <span className="font-display text-lg font-bold">smsFUX</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-foreground/85">
                  <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" /> digital verbunden
                </span>
              </div>
              <div className="mt-5 rounded-xl bg-background p-4 text-foreground shadow-card">
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <MessageSquareText className="size-4 text-primary" aria-hidden="true" /> SMS Nummer
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">+44 7700 900123</span>
                </div>
                <div className="mt-4 rounded-lg bg-secondary p-3">
                  <p className="text-xs text-muted-foreground">Beispiel-Absender · gerade eben</p>
                  <p className="mt-1 font-mono text-sm">Dein Bestätigungscode lautet 482 913</p>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 p-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Smartphone className="size-4 text-highlight" aria-hidden="true" /> eSIM Europa
                  </span>
                  <Wifi className="size-4 text-highlight" aria-hidden="true" />
                </div>
                <div className="mt-4 flex items-end justify-between gap-4">
                  <div>
                    <p className="font-display text-3xl font-extrabold">10 GB</p>
                    <p className="mt-1 text-xs text-primary-foreground/70">Beispielpaket · 30 Tage</p>
                  </div>
                  <span className="flex size-11 items-center justify-center rounded-lg bg-background text-primary">
                    <QrCode className="size-6" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="produkte" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Unsere Produkte</p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Was brauchst du heute?</h2>
          <p className="mt-3 text-lg leading-relaxed text-ink-soft">
            Wähle das Produkt, das zu deinem Vorhaben passt. Beide Angebote sind getrennt und
            jeweils in wenigen Schritten erklärt.
          </p>
        </div>

        <div className="mt-9 grid gap-6 lg:grid-cols-2">
          <article className="flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
                <MessageSquareText className="size-6" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-signal-soft px-3 py-1 text-xs font-semibold text-signal-strong">
                Jetzt verfügbar
              </span>
            </div>
            <h3 className="mt-6 text-2xl font-extrabold">SMS Nummer</h3>
            <p className="mt-3 leading-relaxed text-ink-soft">
              Eine virtuelle Telefonnummer für genau die Zeit, die du brauchst. Nach bestätigter
              Zahlung erhältst du deinen privaten Link zum SMS-Posteingang.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {smsBenefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-signal-strong" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
            <Link
              to="/angebote"
              onClick={() =>
                window.__lovableEvents?.track?.("project.product_clicked", {
                  product: "sms_number",
                  placement: "home_card",
                })
              }
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lift transition-colors hover:bg-primary/90"
            >
              SMS Nummer auswählen <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </article>

          <article className="flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
                <Smartphone className="size-6" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                Tarifvorschau
              </span>
            </div>
            <h3 className="mt-6 text-2xl font-extrabold">eSIM</h3>
            <p className="mt-3 leading-relaxed text-ink-soft">
              Mobiles Internet ohne physische SIM-Karte. Vergleiche Datenpakete und Laufzeiten für
              Deutschland und Europa direkt bei smsFUX.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {esimBenefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-signal-strong" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-muted-foreground">
              Aktuell mit Beispieltarifen. Die Buchung startet in Kürze.
            </p>
            <Link
              to="/esim"
              onClick={() =>
                window.__lovableEvents?.track?.("project.product_clicked", {
                  product: "esim",
                  placement: "home_card",
                })
              }
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-primary bg-background px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent"
            >
              eSIM-Tarife ansehen <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </article>
        </div>
      </section>

      <section className="border-y border-border bg-secondary/50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Einfach digital</p>
            <h2 className="mt-3 text-3xl font-extrabold">So kommst du zu deinem Produkt</h2>
          </div>
          <ol className="mt-9 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Globe2,
                title: "Passendes Angebot wählen",
                text: "Entscheide dich für eine SMS Nummer oder eine eSIM und stelle deinen Tarif zusammen.",
              },
              {
                icon: ShieldCheck,
                title: "Klare Angaben erhalten",
                text: "Du siehst Auswahl und Preis vor dem nächsten Schritt. Die eSIM-Buchung ist noch nicht freigeschaltet.",
              },
              {
                icon: Link2,
                title: "Digital zugreifen",
                text: "Bei der SMS Nummer führt dich dein privater Link direkt zur Nummer und zum Posteingang.",
              },
            ].map(({ icon: Icon, title: heading, text }, index) => (
              <li key={heading} className="rounded-2xl border border-border bg-card p-6 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-sm font-semibold text-muted-foreground">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{heading}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Gut zu wissen</p>
          <h2 className="mt-3 text-3xl font-extrabold">Zwei Produkte, zwei klare Zwecke.</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <Inbox className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-4 font-bold">SMS Nummer</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Ausschließlich für eingehende SMS. Kein SMS-Versand und keine Anrufe.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Wifi className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-4 font-bold">eSIM</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Für mobile Daten auf einem kompatiblen Gerät – nicht für den SMS-Empfang über eine virtuelle Nummer.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
