import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  CreditCard,
  Globe,
  Inbox,
  MessageSquareText,
  Smartphone,
  Zap,
} from "lucide-react";

import { Flag } from "@/components/flag";
import { countryLabel } from "@/lib/format";

import { DURATIONS, durationLabel, formatMoney } from "@/lib/sms-rules";
import { catalogQuery } from "@/lib/shop-queries";
import type { PublicOffer } from "@/lib/shop.server";
import { pageSeo } from "@/lib/seo";

// The number catalogue ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
interface PickerSearch {
  land?: string;
  schritt?: string;
  typ?: string;
  tarif?: string;
}

function readParam(search: Record<string, unknown>, key: string): string | undefined {
  const value = search[key];
  return typeof value === "string" && /^[A-Za-z_]{2,12}$/.test(value) ? value : undefined;
}

export const Route = createFileRoute("/angebote")({
  validateSearch: (search: Record<string, unknown>): PickerSearch => {
    const land = readParam(search, "land");
    const typ = readParam(search, "typ");
    const schritt = readParam(search, "schritt");
    const tarif = readParam(search, "tarif");
    return {
      ...(land ? { land } : {}),
      ...(schritt ? { schritt } : {}),
      ...(typ ? { typ } : {}),
      ...(tarif ? { tarif } : {}),
    };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  head: () => ({
    meta: [
      { title: "SMS Nummer kaufen und SMS online empfangen – smsFUX" },
      {
        name: "description",
        content:
          "Virtuelle Telefonnummer für eine feste Laufzeit kaufen, online bezahlen und eingehende SMS über einen privaten Link im Browser lesen.",
      },
      {
        property: "og:title",
        content: "SMS Nummer kaufen und SMS online empfangen – smsFUX",
      },
      {
        property: "og:description",
        content: "Nummer wählen, online bezahlen, SMS über deinen privaten Link lesen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/angebote").meta,
    ],
    links: pageSeo("/angebote").links,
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
    text: "Sicher über eine geschützte Zahlungsseite. Deine Nummer wird erst nach bestätigter Zahlung für dich gekauft.",
  },
  {
    icon: Inbox,
    title: "SMS lesen",
    text: "Du bekommst einen privaten Link. Dort stehen deine Nummer und alle eingehenden SMS.",
  },
];

const TYPE_INFO: Record<string, { title: string; kind: string; text: string; icon: typeof Zap }> = {
  voip: {
    title: "Schnelle Verifizierung",
    kind: "VoIP",
    text: "Die günstige Wahl für die meisten Dienste.",
    icon: Zap,
  },
  non_voip: {
    title: "Dedizierte Nummer",
    kind: "Mobilfunk (Non-VoIP)",
    text: "Echte Mobilfunknummer für Dienste, die VoIP-Nummern nicht annehmen.",
    icon: Smartphone,
  },
};

const PROMISES = [
  "Bereit nach bestätigter Zahlung",
  "Privater Posteingang – nur du siehst deine SMS",
  "Sichere Online-Zahlung",
];

const WIZARD_STEPS = ["Land", "Tarif", "Zur Kasse"];

function minPrice(offers: PublicOffer[]): PublicOffer | undefined {
  return offers.reduce<PublicOffer | undefined>(
    (best, offer) => (!best || offer.priceCents < best.priceCents ? offer : best),
    undefined,
  );
}

function RadioDot({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={
        active
          ? "flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          : "size-5 shrink-0 rounded-full border-2 border-input"
      }
    >
      {active && <Check className="size-3" strokeWidth={3} />}
    </span>
  );
}

function NumberPicker({ offers }: { offers: PublicOffer[] }) {
  const search = Route.useSearch();

  const byCountry = new Map<string, PublicOffer[]>();
  for (const offer of offers) {
    byCountry.set(offer.countryCode, [...(byCountry.get(offer.countryCode) ?? []), offer]);
  }
  const countries = [...byCountry.entries()]
    .map(([code, list]) => ({
      code,
      name: countryLabel(code, list[0]?.countryName ?? code),
      offers: list,
      cheapest: minPrice(list),
    }))
    .sort((a, b) => b.offers.length - a.offers.length || a.name.localeCompare(b.name, "de"));

  const country =
    countries.find((entry) => entry.code.toLowerCase() === search.land?.toLowerCase()) ??
    countries[0];
  if (!country) return null;
  const land = country.code.toLowerCase();
  const onTariffStep = search.schritt === "tarif";

  const types = ["voip", "non_voip"].filter((type) =>
    country.offers.some((offer) => offer.numberType === type),
  );
  const type = types.find((entry) => entry === search.typ) ?? types[0] ?? "voip";
  const order: readonly string[] = DURATIONS;
  const tariffs = country.offers
    .filter((offer) => offer.numberType === type)
    .sort((a, b) => order.indexOf(a.duration) - order.indexOf(b.duration));
  const selected = onTariffStep
    ? (tariffs.find((offer) => offer.duration === search.tarif) ?? tariffs[0])
    : undefined;

  const featured = countries.slice(0, 3);
  const others = countries.slice(3);
  const activeStep = onTariffStep ? 1 : 0;

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-linear-to-br from-hero-from to-hero-to px-6 py-6 text-primary-foreground shadow-lift">
        <div className="min-w-0">
          <h3 className="text-2xl font-extrabold">Private Nummer holen</h3>
          <p className="mt-1 text-sm text-primary-foreground/85">
            Deine eigene Nummer mit privatem Posteingang.
          </p>
        </div>
        <ol className="flex w-full items-center justify-between gap-2 rounded-full bg-primary-foreground/10 px-3 py-2 text-xs font-semibold sm:w-fit sm:justify-start sm:gap-3 sm:px-4">
          {WIZARD_STEPS.map((label, index) => (
            <li key={label} className="flex items-center gap-1.5 whitespace-nowrap sm:gap-2">
              {index > 0 && (
                <span
                  className="hidden h-px w-10 bg-primary-foreground/30 sm:block"
                  aria-hidden="true"
                />
              )}
              <span
                className={
                  index <= activeStep
                    ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-primary"
                    : "flex size-6 shrink-0 items-center justify-center rounded-full border border-primary-foreground/50"
                }
              >
                {index + 1}
              </span>
              <span className={index <= activeStep ? "" : "text-primary-foreground/70"}>
                {label}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          {!onTariffStep ? (
            <>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
                  <Globe className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold">Wo brauchst du eine Nummer?</h3>
                  <p className="text-sm text-muted-foreground">
                    Wähle das Land, aus dem deine Nummer kommen soll.{" "}
                    {countries.length === 1 ? "1 Land" : `${countries.length} Länder`} verfügbar.
                  </p>
                </div>
              </div>

              <ul className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Land wählen">
                {featured.map((entry) => {
                  const active = entry.code === country.code;
                  return (
                    <li key={entry.code}>
                      <Link
                        to="/angebote"
                        search={{ land: entry.code.toLowerCase() }}
                        onClick={() =>
                          window.__lovableEvents?.track?.("project.sms_number_country_selected", {
                            country_code: entry.code,
                            placement: "featured",
                          })
                        }
                        resetScroll={false}
                        replace
                        aria-current={active ? "true" : undefined}
                        className={
                          active
                            ? "flex h-full flex-col rounded-xl border-2 border-primary bg-accent p-4"
                            : "flex h-full flex-col rounded-xl border-2 border-border bg-card p-4 transition-colors hover:border-primary/40"
                        }
                      >
                        <span className="flex items-start justify-between">
                          <Flag code={entry.code} className="h-7 w-[2.35rem]" />
                          <RadioDot active={active} />
                        </span>
                        <span className="mt-3 block font-semibold">{entry.name}</span>
                        <span className="mt-2 flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                          <span>{entry.code}</span>
                          {entry.cheapest && (
                            <span>
                              ab{" "}
                              <span className="text-base font-bold text-foreground">
                                {formatMoney(entry.cheapest.priceCents, entry.cheapest.currency)}
                              </span>
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {others.length > 0 && (
                <>
                  <p className="mt-6 text-sm font-semibold">Weitere Länder</p>
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {others.map((entry) => {
                      const active = entry.code === country.code;
                      return (
                        <li key={entry.code}>
                          <Link
                            to="/angebote"
                            search={{ land: entry.code.toLowerCase() }}
                            onClick={() =>
                              window.__lovableEvents?.track?.("project.sms_number_country_selected", {
                                country_code: entry.code,
                                placement: "more",
                              })
                            }
                            resetScroll={false}
                            replace
                            aria-current={active ? "true" : undefined}
                            className={
                              active
                                ? "grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl border-2 border-primary bg-accent px-4 py-3"
                                : "grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl border-2 border-border bg-card px-4 py-3 transition-colors hover:border-primary/40"
                            }
                          >
                            <Flag code={entry.code} className="h-6 w-8" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{entry.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {entry.code}
                              </span>
                            </span>
                            {entry.cheapest && (
                              <span className="text-xs text-muted-foreground">
                                ab{" "}
                                <span className="text-base font-bold text-foreground">
                                  {formatMoney(entry.cheapest.priceCents, entry.cheapest.currency)}
                                </span>
                              </span>
                            )}
                            <RadioDot active={active} />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          ) : (
            <>
              <Link
                to="/angebote"
                search={{ land }}
                resetScroll={false}
                replace
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-foreground"
              >
                <ArrowLeft className="size-4" /> Land ändern
              </Link>
              <h3 className="mt-3 flex min-w-0 items-center gap-2.5 text-lg font-bold">
                <Flag code={country.code} className="h-6 w-8 shrink-0" />
                <span className="min-w-0">Welcher Tarif für {country.name}?</span>
              </h3>

              <p className="mt-5 text-sm font-semibold">Nummerntyp</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Nummerntyp wählen">
                {types.map((entry) => {
                  const info = TYPE_INFO[entry];
                  if (!info) return null;
                  const active = entry === type;
                  const cheapest = minPrice(
                    country.offers.filter((offer) => offer.numberType === entry),
                  );
                  return (
                    <li key={entry}>
                      <Link
                        to="/angebote"
                        search={{ land, schritt: "tarif", typ: entry }}
                        resetScroll={false}
                        replace
                        aria-current={active ? "true" : undefined}
                        className={
                          active
                            ? "flex h-full items-start gap-3 rounded-xl border-2 border-primary bg-accent p-4"
                            : "flex h-full items-start gap-3 rounded-xl border-2 border-border bg-card p-4 transition-colors hover:border-primary/40"
                        }
                      >
                        <span
                          className={
                            active
                              ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"
                              : "flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"
                          }
                        >
                          <info.icon className="size-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{info.title}</span>
                          <span className="block text-sm text-ink-soft">
                            {info.kind}
                            {cheapest
                              ? ` · ab ${formatMoney(cheapest.priceCents, cheapest.currency)}`
                              : ""}
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {info.text}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <p className="mt-6 text-sm font-semibold">Laufzeit</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Laufzeit wählen">
                {tariffs.map((offer) => {
                  const active = offer.id === selected?.id;
                  return (
                    <li key={offer.id}>
                      <Link
                        to="/angebote"
                        search={{ land, schritt: "tarif", typ: type, tarif: offer.duration }}
                        onClick={() =>
                          window.__lovableEvents?.track?.("project.sms_number_tariff_selected", {
                            country_code: country.code,
                            number_type: offer.numberType,
                            duration: offer.duration,
                            price_cents: offer.priceCents,
                            currency: offer.currency,
                          })
                        }
                        resetScroll={false}
                        replace
                        aria-current={active ? "true" : undefined}
                        className={
                          active
                            ? "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border-2 border-primary bg-accent px-4 py-3"
                            : "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border-2 border-border bg-card px-4 py-3 transition-colors hover:border-primary/40"
                        }
                      >
                        <RadioDot active={active} />
                        <span className="min-w-0">
                          <span className="block font-semibold">
                            {durationLabel(offer.duration)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            einmalig · kein Abo
                          </span>
                        </span>
                        <span className="font-display text-lg font-bold">
                          {formatMoney(offer.priceCents, offer.currency)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        <aside className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          <h3 className="flex items-center gap-2.5 text-base font-bold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
              <ClipboardList className="size-4" />
            </span>
            Deine Bestellung
          </h3>
          <dl className="mt-4 divide-y divide-border text-sm">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Land</dt>
              <dd className="flex min-w-0 items-center gap-2 font-semibold">
                <Flag code={country.code} />
                <span className="truncate">{country.name}</span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Nummerntyp</dt>
              <dd className={onTariffStep ? "font-semibold" : "text-muted-foreground"}>
                {onTariffStep ? (TYPE_INFO[type]?.kind ?? type) : "Nächster Schritt"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Laufzeit</dt>
              <dd className={selected ? "font-semibold" : "text-muted-foreground"}>
                {selected ? durationLabel(selected.duration) : "Nächster Schritt"}
              </dd>
            </div>
          </dl>
          <div className="mt-3 flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold">{selected ? "Preis" : "Tarife ab"}</span>
            <span className="font-display text-3xl font-extrabold">
              {selected
                ? formatMoney(selected.priceCents, selected.currency)
                : country.cheapest
                  ? formatMoney(country.cheapest.priceCents, country.cheapest.currency)
                  : "–"}
            </span>
          </div>
          {selected ? (
            <Link
              to="/kaufen/$offerId"
              params={{ offerId: selected.id }}
              onClick={() =>
                window.__lovableEvents?.track?.("project.sms_number_checkout_started", {
                  country_code: selected.countryCode,
                  number_type: selected.numberType,
                  duration: selected.duration,
                  price_cents: selected.priceCents,
                  currency: selected.currency,
                })
              }
              className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lift transition-colors hover:bg-primary/90"
            >
              Zur Kasse <ArrowRight className="size-4" />
            </Link>
          ) : (
            <Link
              to="/angebote"
              search={{ land, schritt: "tarif" }}
              onClick={() =>
                window.__lovableEvents?.track?.("project.sms_number_tariff_step_started", {
                  country_code: country.code,
                })
              }
              resetScroll={false}
              replace
              className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lift transition-colors hover:bg-primary/90"
            >
              Weiter zu den Tarifen <ArrowRight className="size-4" />
            </Link>
          )}
          <ul className="mt-5 space-y-2 text-sm text-ink-soft">
            {PROMISES.map((promise) => (
              <li key={promise} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-signal-strong" />
                {promise}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Preise in Euro inklusive Steuern. Die Verfügbarkeit wird vor der Zahlung live geprüft.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Index() {
  const { data: offers } = useSuspenseQuery(catalogQuery);
  const cheapest = minPrice(offers);

  return (
    <div>
      <section className="hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:items-center md:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
              SMS Nummer · nur Empfang · kein Konto nötig
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] sm:text-5xl md:text-6xl">
              Deine SMS Nummer auf Zeit. <span className="text-highlight">Deine SMS im Browser.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-primary-foreground/85">
              Kaufe eine virtuelle Telefonnummer für genau die Laufzeit, die du brauchst, und lies
              eingehende SMS über deinen privaten Link.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#angebote"
                className="inline-flex items-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-primary shadow-lift transition-colors hover:bg-background/90"
              >
                Nummer auswählen <ArrowRight className="size-4" />
              </a>
              <Link
                to="/regeln"
                className="inline-flex items-center rounded-xl border border-primary-foreground/30 px-5 py-3 text-sm font-semibold hover:bg-primary-foreground/10"
              >
                Nutzungsregeln
              </Link>
            </div>
          </div>

          <div
            className="self-center rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-lift"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-mono text-sm text-ink-soft">+44 7700 900123</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-signal-strong">
                <span className="size-1.5 rounded-full bg-signal" /> aktiv
              </span>
            </div>
            <div className="space-y-3 pt-4">
              <div className="rounded-xl bg-secondary p-3">
                <p className="text-xs text-muted-foreground">Beispiel-Absender · gerade eben</p>
                <p className="mt-1 font-mono text-sm">Dein Bestätigungscode lautet 482 913</p>
              </div>
              <div className="rounded-xl bg-secondary p-3">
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

      <section id="angebote" className="mx-auto max-w-6xl scroll-mt-6 px-4 pt-14 sm:px-6">
        <div className="text-center">
          {cheapest && (
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              Nummern ab {formatMoney(cheapest.priceCents, cheapest.currency)}
            </p>
          )}
          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">Deine private Nummer wählen</h2>
          <p className="mx-auto mt-3 max-w-2xl text-ink-soft">
            Land aussuchen, Tarif festlegen, bezahlen – fertig.
          </p>
        </div>

        {offers.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-input bg-card p-10 text-center">
            <h3 className="text-lg font-semibold">Noch keine Angebote</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Im Moment ist keine Nummer im Verkauf. Schau bald wieder vorbei.
            </p>
          </div>
        ) : (
          <NumberPicker offers={offers} />
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
        <h2 className="reveal text-center text-2xl font-bold sm:text-3xl">So funktioniert es</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="reveal lift rounded-2xl border border-border bg-card p-6 shadow-card"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
                  <step.icon className="size-5" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Schritt {index + 1}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <div className="reveal rounded-2xl border border-border bg-secondary p-6">
          <h2 className="text-xl font-bold">Wichtig vor dem Kauf</h2>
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
            className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4"
          >
            Alle Nutzungsregeln lesen
          </Link>
        </div>
      </section>
    </div>
  );
}
