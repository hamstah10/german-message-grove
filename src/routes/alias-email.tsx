import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, AtSign, Clock, Compass, MailCheck, MessageSquareText, ShieldCheck } from "lucide-react";

import { AliasBooking } from "@/components/alias-booking";
import { AliasExample } from "@/components/alias-example";
import { ALIAS_DURATIONS } from "@/lib/alias-email";
import { OPERATOR } from "@/lib/legal";
import { aliasShopQuery } from "@/lib/shop-queries";
import { pageSeo } from "@/lib/seo";

const title = "Alias E-Mail – E-Mail-Adresse auf Zeit | smsFUX";
const description =
  "Alias E-Mail von smsFUX: eine E-Mail-Adresse für eine feste Laufzeit, die nur empfängt – für Anmeldungen und Bestätigungen, ohne deine echte Adresse. Laufzeiten von 1 Stunde bis 30 Tage.";

export const Route = createFileRoute("/alias-email")({
  validateSearch: (search: Record<string, unknown>): { laufzeit?: number } => {
    const hours = Number(search["laufzeit"]);
    return ALIAS_DURATIONS.some((entry) => entry.hours === hours) ? { laufzeit: hours } : {};
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(aliasShopQuery),
  errorComponent: () => <p role="alert" className="mx-auto max-w-xl px-4 py-24 text-center text-ink-soft">Die Seite konnte nicht geladen werden. Bitte lade sie neu.</p>,
  notFoundComponent: () => <p className="mx-auto max-w-xl px-4 py-24 text-center text-ink-soft">Diese Seite gibt es nicht.</p>,
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/alias-email").meta,
    ],
    links: pageSeo("/alias-email").links,
  }),
  component: AliasEmailPage,
});

const benefits = [
  { icon: MailCheck, title: "Nur Empfang", text: "Die Adresse nimmt E-Mails an. Versenden kannst du damit nicht." },
  { icon: Clock, title: "Feste Laufzeit", text: "Du nutzt sie für eine begrenzte Zeit. Danach erlischt sie." },
  { icon: ShieldCheck, title: "Echte Adresse bleibt privat", text: "Bei Anmeldungen gibst du die Alias-Adresse an statt deiner eigenen." },
];

const steps = [
  { title: "Laufzeit wählen", text: "Du wählst, wie lange du die Adresse brauchst, und bekommst deine eigene E-Mail-Adresse." },
  { title: "Bei der Anmeldung angeben", text: "Trage sie dort ein, wo du deine echte Adresse nicht nennen möchtest." },
  { title: "E-Mails empfangen", text: "Bestätigungen und Nachrichten kommen an, bis die Laufzeit endet." },
];

function AliasEmailPage() {
  const { laufzeit } = Route.useSearch();
  const { data: shop } = useSuspenseQuery(aliasShopQuery);
  const interest = OPERATOR.email
    ? `mailto:${OPERATOR.email}?subject=${encodeURIComponent("Alias E-Mail anfragen")}&body=${encodeURIComponent("Hallo smsFUX,\n\nich möchte eine Alias E-Mail.\n\nGewünschte Laufzeit: \n")}`
    : null;

  return (
    <>
      <section className="relative overflow-hidden hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div className="pointer-events-none absolute -right-24 -top-40 size-80 rounded-full bg-highlight/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-44 -left-24 size-80 rounded-full bg-primary-foreground/10 blur-3xl" aria-hidden="true" />
        <header className="stagger relative mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
            <AtSign className="size-3.5" aria-hidden="true" /> Neu · jetzt verfügbar
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            Alias E-Mail. <span className="text-highlight">Eine Adresse auf Zeit.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-primary-foreground/85">
            Eine eigene E-Mail-Adresse für eine feste Laufzeit – für Anmeldungen und Bestätigungen,
            ohne deine echte Adresse herauszugeben.
          </p>
          {shop.bookable ? (
            <a
              href="#buchen"
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-primary shadow-card transition-colors hover:bg-accent"
            >
              Jetzt buchen <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          ) : interest && (
            <a
              href={interest}
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-primary shadow-card transition-colors hover:bg-accent"
            >
              Adresse anfragen <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          )}
        </header>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-16 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-center">
        <div className="reveal">
          <h2 className="text-3xl font-extrabold">Was Alias E-Mail kann</h2>
          <ul className="mt-7 space-y-4">
            {benefits.map(({ icon: Icon, title: heading, text }) => (
              <li key={heading} className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-bold">{heading}</span>
                  <span className="block text-sm leading-relaxed text-ink-soft">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <AliasExample />
      </section>

      <section className="border-y border-border bg-secondary/50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 className="reveal text-center text-3xl font-extrabold">So funktioniert es</h2>
          <ol className="mt-9 grid gap-5 md:grid-cols-3">
            {steps.map(({ title: heading, text }, index) => (
              <li key={heading} className="reveal lift rounded-2xl border border-border bg-card p-5 shadow-card">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">{index + 1}</span>
                <h3 className="mt-4 font-bold">{heading}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="buchen" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 sm:py-16">
        <AliasBooking offers={shop.offers} bookable={shop.bookable} selectedHours={laufzeit ?? null} requestHref={interest} />
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/angebote" className="inline-flex items-center gap-2 rounded-xl border border-primary bg-background px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent">
            <MessageSquareText className="size-4" aria-hidden="true" /> SMS Nummer ansehen
          </Link>
          <Link to="/berater" className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-5 py-3 text-sm font-semibold transition-colors hover:bg-secondary">
            <Compass className="size-4" aria-hidden="true" /> Zum Berater
          </Link>
        </div>
      </section>
    </>
  );
}
