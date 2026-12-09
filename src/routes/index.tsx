import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Globe2,
  Inbox,
  Link2,
  LockKeyhole,
  MailCheck,
  MessageSquareText,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wifi,
} from "lucide-react";

import { AliasExample } from "@/components/alias-example";
import { Button } from "@/components/ui/button";
import { ESIM_REGION_NAMES, featuredEsimPlan, volumeLabel } from "@/lib/esim-rules";
import { esimCatalogueQuery } from "@/lib/shop-queries";
import { formatMoney } from "@/lib/sms-rules";
import { pageSeo, SITE_URL } from "@/lib/seo";

const title = "smsFUX – SMS Nummer, eSIM, Alias E-Mail & Secrets";
const description =
  "SMS Nummern, eSIM-Datenpakete, E-Mail-Adressen auf Zeit und smsFUX Secrets: Einmal-Geheimnisse mit Whitelabel-Abo und eigener Domain.";

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "smsFUX",
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/smsfux-icon-512.png`,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "smsFUX",
      url: `${SITE_URL}/`,
      inLanguage: "de-DE",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { produkt?: "esim" | "alias" | "secrets" } =>
    search["produkt"] === "esim" || search["produkt"] === "alias" || search["produkt"] === "secrets" ? { produkt: search["produkt"] } : {},
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/").meta,
    ],
    links: pageSeo("/").links,
    scripts: [{ type: "application/ld+json", children: JSON.stringify(structuredData) }],
  }),
  component: LandingPage,
  notFoundComponent: () => <p className="p-8 text-center">Seite nicht gefunden.</p>,
});

const smsBenefits = [
  "Nummer für eine feste Laufzeit",
  "Eingehende SMS im privaten Posteingang",
  "Ohne Kundenkonto, direkt per privatem Link",
];

const aliasBenefits = [
  { icon: MailCheck, title: "Nur Empfang", text: "Die Adresse nimmt E-Mails an. Versenden kannst du damit nicht." },
  { icon: Clock, title: "Feste Laufzeit", text: "Du nutzt sie für eine begrenzte Zeit. Danach erlischt sie." },
  { icon: ShieldCheck, title: "Echte Adresse bleibt privat", text: "Bei Anmeldungen gibst du die Alias-Adresse an statt deiner eigenen." },
];

const esimBenefits = [
  "Datenpakete für Deutschland und Europa",
  "Festes Datenvolumen oder unbegrenzt",
  "Digitale Einrichtung per QR-Code",
];

type HeroProduct = "sms" | "esim" | "alias" | "secrets";

const HERO: Record<
  HeroProduct,
  { tab: string; badge: string; lead: string; accent: string; text: string; cta: string; points: string[] }
> = {
  sms: {
    tab: "SMS Nummer",
    badge: "SMS Nummer · direkt bei smsFUX",
    lead: "SMS Nummer.",
    accent: "SMS online empfangen.",
    text: "Buche eine virtuelle Telefonnummer auf Zeit und empfange SMS sowie OTP-Bestätigungscodes in deinem privaten Posteingang. Ohne Kundenkonto, erreichbar über deinen persönlichen Link. Ob ein Dienst die Nummer akzeptiert, entscheidet der jeweilige Anbieter.",
    cta: "SMS Nummer buchen",
    points: ["Ohne Kundenkonto", "Privater Posteingang", "Feste Laufzeit"],
  },
  esim: {
    tab: "eSIM",
    badge: "eSIM · direkt bei smsFUX",
    lead: "eSIM.",
    accent: "Deutschland und Europa.",
    text: "Entdecke eSIM-Datenpakete für mobiles Internet in Deutschland und Europa: von 1 GB bis unbegrenzt, digital per QR-Code auf deinem kompatiblen Smartphone.",
    cta: "eSIM-Tarife ansehen",
    points: ["Deutschland und Europa", "1 GB bis unbegrenzt", "Einrichtung per QR-Code"],
  },
  alias: {
    tab: "Alias E-Mail",
    badge: "Alias E-Mail · direkt bei smsFUX",
    lead: "Alias E-Mail.",
    accent: "Temporäre E-Mail-Adresse.",
    text: "Buche eine temporäre E-Mail-Adresse für Anmeldungen und Bestätigungsmails. Empfange E-Mails für 1 Stunde bis 30 Tage über deinen privaten Link, ohne deine echte Adresse anzugeben. Nur Empfang, kein Versand.",
    cta: "Alias E-Mail buchen",
    points: ["1 Stunde bis 30 Tage", "Nur Empfang", "Privater Posteingang"],
  },
  secrets: {
    tab: "Secrets",
    badge: "smsFUX Secrets · One-Time-Secret",
    lead: "smsFUX Secrets.",
    accent: "One-Time-Secret.",
    text: "Teile Passwörter und vertrauliche Nachrichten über einen einmal abrufbaren Link. Nutze One-Time-Secret als Whitelabel-Lösung im Abonnement – mit deiner eigenen Marke und Domain.",
    cta: "Whitelabel-Abo anfragen",
    points: ["Einmaliger Abruf", "Eigene Domain", "Whitelabel im Abo"],
  },
};

const HERO_ORDER: HeroProduct[] = ["sms", "esim", "alias", "secrets"];

function LandingPage() {
  const search = Route.useSearch();
  const product: HeroProduct = search.produkt ?? "sms";
  const navigate = Route.useNavigate();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const index = HERO_ORDER.indexOf(product);
  const previous = HERO_ORDER[(index + HERO_ORDER.length - 1) % HERO_ORDER.length] ?? "sms";
  const next = HERO_ORDER[(index + 1) % HERO_ORDER.length] ?? "sms";

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (hovered || focused || motion.matches) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || motion.matches) return;
      void navigate({ search: next === "sms" ? {} : { produkt: next }, replace: true, resetScroll: false });
    }, 7000);
    return () => window.clearInterval(timer);
  }, [hovered, focused, next, navigate]);
  // The sales card fills in once the tariffs arrive; the page itself never waits for them.
  const esim = useQuery({ ...esimCatalogueQuery, enabled: product === "esim" });
  const featured = esim.data ? featuredEsimPlan(esim.data.plans) : null;
  const bookable = esim.data?.bookable === true;
  const hero = HERO[product];

  return (
    <>
      <section
        aria-label="smsFUX Produkte"
        aria-roledescription="Karussell"
        onMouseEnter={() => { if (window.matchMedia("(hover: hover)").matches) setHovered(true); }}
        onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
        className="relative overflow-hidden hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground"
      >
        <div
          className="pointer-events-none absolute -right-28 -top-36 size-[28rem] rounded-full bg-highlight/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-48 -left-28 size-[26rem] rounded-full bg-primary-foreground/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:items-center md:py-16 lg:gap-16">
          <div>
            <div key={product} className="stagger min-h-[27rem] sm:min-h-[25rem] md:min-h-[28rem]">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
              {hero.badge}
            </p>
            <h1 className="mt-5 max-w-2xl text-4xl font-extrabold leading-[1.06] sm:text-5xl md:text-6xl">
              {hero.lead} <span className="text-highlight">{hero.accent}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-primary-foreground/85">{hero.text}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {product === "secrets" ? (
                <Button asChild size="lg" variant="secondary" className="h-auto whitespace-normal bg-background px-5 py-3 text-primary hover:bg-background/90">
                  <Link to="/secrets">{hero.cta} <ArrowRight aria-hidden="true" /></Link>
                </Button>
              ) : (
              <Button asChild size="lg" variant="secondary" className="h-auto max-w-full whitespace-normal bg-background px-5 py-3 text-primary hover:bg-background/90">
              <Link
                to={product === "sms" ? "/angebote" : product === "alias" ? "/alias-email" : "/esim"}
                hash={product === "alias" ? "buchen" : ""}
                onClick={() =>
                  product !== "alias" && window.__lovableEvents?.track?.("project.product_clicked", {
                    product: product === "sms" ? "sms_number" : "esim",
                    placement: "home_hero",
                  })
                }
              >
                {product === "esim" && bookable ? "eSIM-Tarif wählen und buchen" : hero.cta} <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              </Button>
              )}
              <Button asChild size="icon" className="size-12 shrink-0 border border-primary-foreground/30 bg-primary text-primary-foreground hover:bg-primary/90 [&_svg]:size-5">
                <Link to="/berater" aria-label="Passendes Angebot finden – Berater öffnen" title="Passendes Angebot finden – Berater öffnen"><Compass aria-hidden="true" /></Link>
              </Button>
            </div>
            {product === "esim" && !bookable && <p className="mt-3 text-sm text-primary-foreground/85">Tarifvorschau – die eSIM-Buchung ist noch nicht freigeschaltet.</p>}
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary-foreground/80">
              {hero.points.map((point) => (
                <li key={point} className="flex items-center gap-2">
                  <Check className="size-4 text-signal" aria-hidden="true" /> {point}
                </li>
              ))}
            </ul>
            </div>
          </div>

          <div className="relative mx-auto min-h-[23rem] w-full max-w-xl md:mr-0" aria-label={`Beispielansicht ${hero.tab}`}>
            <div className="rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 p-5 shadow-lift backdrop-blur-sm sm:p-6">
              <div className="flex items-center justify-between border-b border-primary-foreground/20 pb-4">
                <span className="font-display text-lg font-bold">smsFUX</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-foreground/85">
                  <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" /> Beispiel
                </span>
              </div>
              {product === "sms" ? (
                <div key="sms" className="swap-in mt-5 rounded-xl bg-background p-4 text-foreground shadow-card">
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
                  <div className="mt-3 rounded-lg bg-secondary p-3">
                    <p className="text-xs text-muted-foreground">Beispiel-Absender · vor 4 Min.</p>
                    <p className="mt-1 font-mono text-sm">Ihr Code: 7719</p>
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                    <Inbox className="size-4 text-primary" aria-hidden="true" /> Privater Posteingang per Link
                  </p>
                </div>
              ) : product === "alias" ? (
                <div key="alias" className="swap-in mt-5 rounded-xl bg-background p-4 text-foreground shadow-card">
                  <p className="flex items-center gap-2 text-sm font-semibold"><MailCheck className="size-4 text-primary" aria-hidden="true" /> Alias E-Mail</p>
                  <p className="mt-4 text-xs text-muted-foreground">Beispiel-Adresse</p>
                  <p className="mt-1 break-all font-mono text-sm font-semibold">anmeldung-7k2m@beispiel.de</p>
                  <div className="mt-4 rounded-lg bg-secondary p-3">
                    <p className="text-xs text-muted-foreground">Beispiel-Absender · gerade eben</p>
                    <p className="mt-1 text-sm font-semibold">Bestätige deine E-Mail-Adresse</p>
                    <p className="mt-1 text-sm text-muted-foreground">Dein Bestätigungscode: 482913</p>
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><Clock className="size-4 shrink-0 text-primary" aria-hidden="true" /> Laufzeit wählen · privat empfangen</p>
                  <Link to="/alias-email" hash="buchen" className="mt-5 flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                    Laufzeit auswählen <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              ) : product === "secrets" ? (
                <div key="secrets" className="swap-in mt-5 rounded-lg bg-background p-4 text-foreground shadow-card">
                  <p className="flex items-center gap-2 text-sm font-semibold"><LockKeyhole className="size-4 text-primary" aria-hidden="true" /> smsFUX Secrets</p>
                  <div className="mt-5 rounded-lg border border-border bg-secondary p-4">
                    <p className="text-xs text-muted-foreground">Vertrauliche Nachricht</p>
                    <p className="mt-3 font-mono text-lg tracking-widest" aria-label="Verborgener Inhalt">•••• •••• ••••</p>
                    <p className="mt-3 flex items-center gap-2 text-xs text-primary"><ShieldCheck className="size-4 shrink-0" aria-hidden="true" /> Nach dem Lesen nicht mehr abrufbar</p>
                  </div>
                  <div className="mt-4 flex items-start gap-3">
                    <Globe2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                    <div><p className="text-sm font-semibold">Deine Marke. Deine Domain.</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Whitelabel-Lösung im Abonnement</p></div>
                  </div>
                  <Button asChild className="mt-5 w-full"><Link to="/secrets">Secrets ansehen <ArrowRight aria-hidden="true" /></Link></Button>
                </div>
              ) : (
                <div key="esim" className="swap-in mt-5 rounded-xl bg-background p-4 text-foreground shadow-card">
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Smartphone className="size-4 text-primary" aria-hidden="true" /> eSIM {featured ? ESIM_REGION_NAMES[featured.region] : "Europa"}
                    </span>
                    <Wifi className="size-4 text-primary" aria-hidden="true" />
                  </div>
                  <div className="mt-5 flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-display text-4xl font-extrabold">{featured ? volumeLabel(featured.gb) : "Datenpakete"}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {featured
                          ? `${featured.days} ${featured.days === 1 ? "Tag" : "Tage"} gültig${esim.data?.demo ? " · Beispielpreis" : ""}`
                          : "für Deutschland und Europa"}
                      </p>
                    </div>
                    {featured ? (
                      <p className="shrink-0 font-display text-3xl font-extrabold tabular-nums text-primary">{formatMoney(featured.priceCents, "eur")}</p>
                    ) : (
                      <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                        <QrCode className="size-10" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  {featured && bookable ? (
                    <Link
                      to="/esim/kaufen"
                      search={{ tarif: featured.id }}
                      className="mt-5 flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                      Jetzt buchen <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      to="/esim"
                      // Opens the wizard with this tariff already chosen; without a tariff, the plain list.
                      search={featured ? { ziel: featured.region, art: featured.gb === null ? "flat" : "paket", tarif: featured.id } : {}}
                      hash="tarife"
                      className="mt-5 flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-primary transition-colors hover:bg-secondary"
                    >
                      {featured ? "Tarif ansehen" : "Alle Tarife ansehen"} <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  )}
                  <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <QrCode className="size-4 shrink-0 text-primary" aria-hidden="true" /> QR-Code direkt nach der Zahlung, ohne Kundenkonto
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
        <Button asChild variant="ghost" size="icon" className="absolute left-1 top-6 z-10 size-10 rounded-full text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-primary-foreground md:left-2 md:top-1/2 md:-translate-y-1/2 lg:left-5 [&_svg]:size-7">
          <Link to="/" search={previous === "sms" ? {} : { produkt: previous }} replace resetScroll={false} aria-label="Vorheriges Produkt" title="Vorheriges Produkt">
            <ChevronLeft aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="ghost" size="icon" className="absolute right-1 top-6 z-10 size-10 rounded-full text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-primary-foreground md:right-2 md:top-1/2 md:-translate-y-1/2 lg:right-5 [&_svg]:size-7">
          <Link to="/" search={next === "sms" ? {} : { produkt: next }} replace resetScroll={false} aria-label="Nächstes Produkt" title="Nächstes Produkt">
            <ChevronRight aria-hidden="true" />
          </Link>
        </Button>
      </section>

      <section id="produkte" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
        <div className="reveal max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Unsere Produkte</p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Was brauchst du heute?</h2>
          <p className="mt-3 text-lg leading-relaxed text-ink-soft">
            SMS Nummer, eSIM, Alias E-Mail oder smsFUX Secrets – wähle das Produkt, das zu deinem Vorhaben passt.
          </p>
        </div>

        <div className="mt-9 grid gap-6 md:grid-cols-2">
          <article className="reveal lift flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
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
            <ul className="mt-6 mb-8 space-y-3 text-sm">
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
              className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lift transition-colors hover:bg-primary/90"
            >
              SMS Nummer auswählen <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </article>

          <article className="reveal lift flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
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
            <p className="mt-5 mb-5 text-xs text-muted-foreground">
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
              className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl border border-primary bg-background px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent"
            >
              eSIM-Tarife ansehen <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </article>
          <article className="reveal lift flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
                <MailCheck className="size-6" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-signal-soft px-3 py-1 text-xs font-semibold text-signal-strong">
                Jetzt verfügbar
              </span>
            </div>
            <h3 className="mt-6 text-2xl font-extrabold">Alias E-Mail</h3>
            <p className="mt-3 leading-relaxed text-ink-soft">
              Eine eigene E-Mail-Adresse auf Zeit für Anmeldungen und Bestätigungen.
              Eingehende Mails liest du über deinen privaten Link.
            </p>
            <ul className="mt-6 mb-8 space-y-3 text-sm">
              {["1 Stunde bis 30 Tage", "Nur Empfang, kein Versand", "Deine echte Adresse bleibt privat"].map((benefit) => (
                <li key={benefit} className="flex items-start gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-signal-strong" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
            <Link
              to="/alias-email"
              hash="buchen"
              className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lift transition-colors hover:bg-primary/90"
            >
              Alias E-Mail buchen <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </article>
          <article className="reveal lift flex flex-col rounded-lg border border-border bg-card p-6 shadow-card sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary"><LockKeyhole className="size-6" aria-hidden="true" /></span>
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">Whitelabel · Abo</span>
            </div>
            <h3 className="mt-6 text-2xl font-extrabold">smsFUX Secrets</h3>
            <p className="mt-3 leading-relaxed text-ink-soft">Vertrauliche Informationen per Einmal-Link teilen statt dauerhaft in Chats oder E-Mails hinterlegen. Auch als Whitelabel-Lösung mit deiner eigenen Domain abonnierbar.</p>
            <ul className="mt-6 mb-8 space-y-3 text-sm">
              {["One-Time-Secret: nach dem Lesen nicht mehr abrufbar", "Eigene Domain für deinen Auftritt", "Whitelabel-Lösung im Abonnement"].map((benefit) => (
                <li key={benefit} className="flex items-start gap-3"><Check className="mt-0.5 size-4 shrink-0 text-signal-strong" aria-hidden="true" />{benefit}</li>
              ))}
            </ul>
            <Button asChild size="lg" className="mt-auto h-auto whitespace-normal py-3"><Link to="/secrets">smsFUX Secrets entdecken <ArrowRight aria-hidden="true" /></Link></Button>
          </article>
        </div>
      </section>

      <section id="alias-email" className="scroll-mt-20 border-t border-border bg-accent/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-20 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-center">
          <div className="reveal">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-background px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
              <span className="size-1.5 rounded-full bg-highlight" aria-hidden="true" /> Neu · jetzt verfügbar
            </p>
            <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
              Alias E-Mail: <span className="text-primary">eine Adresse auf Zeit.</span>
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-soft">
              Eine eigene E-Mail-Adresse für eine feste Laufzeit – für Anmeldungen und Bestätigungen,
              ohne deine echte Adresse herauszugeben.
            </p>
            <ul className="mt-7 space-y-4">
              {aliasBenefits.map(({ icon: Icon, title: heading, text }) => (
                <li key={heading} className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-background text-primary shadow-card">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold">{heading}</span>
                    <span className="block text-sm leading-relaxed text-ink-soft">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Link
              to="/alias-email"
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl border border-primary bg-background px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent"
            >
              Mehr zu Alias E-Mail <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <AliasExample />
        </div>
      </section>

      <section className="border-y border-border bg-secondary/50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="reveal text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Einfach digital</p>
            <h2 className="mt-3 text-3xl font-extrabold">So kommst du zu deinem Produkt</h2>
          </div>
          <ol className="mt-9 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Globe2,
                title: "Passendes Angebot wählen",
                text: "Wähle SMS Nummer, eSIM, Alias E-Mail oder entdecke smsFUX Secrets mit eigener Domain.",
              },
              {
                icon: ShieldCheck,
                title: "Klare Angaben erhalten",
                text: "Für SMS Nummer, eSIM und Alias E-Mail siehst du den Preis vor der Zahlung. Auf der Secrets-Seite kannst du ein Abo mit eigener Domain anfragen.",
              },
              {
                icon: Link2,
                title: "Digital zugreifen",
                text: "Nutze dein privates Postfach, richte deine eSIM ein oder teile vertrauliche Informationen über smsFUX Secrets.",
              },
            ].map(({ icon: Icon, title: heading, text }, index) => (
              <li key={heading} className="reveal lift rounded-2xl border border-border bg-card p-6 shadow-card">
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

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6">
        <div className="reveal">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Gut zu wissen</p>
          <h2 className="mt-3 text-3xl font-extrabold">Vier Produkte, vier klare Zwecke.</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="reveal lift rounded-xl border border-border bg-card p-5">
            <Inbox className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-4 font-bold">SMS Nummer</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Ausschließlich für eingehende SMS. Kein SMS-Versand und keine Anrufe.
            </p>
          </div>
          <div className="reveal lift rounded-xl border border-border bg-card p-5">
            <Wifi className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-4 font-bold">eSIM</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Für mobile Daten auf einem kompatiblen Gerät – nicht für den SMS-Empfang über eine virtuelle Nummer.
            </p>
          </div>
          <div className="reveal lift rounded-xl border border-border bg-card p-5">
            <MailCheck className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-4 font-bold">Alias E-Mail</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Eine E-Mail-Adresse für eine feste Laufzeit. Nur zum Empfangen von E-Mails, ohne Versand oder Weiterleitung an deine echte Adresse.
            </p>
          </div>
          <div className="reveal lift rounded-lg border border-border bg-card p-5">
            <LockKeyhole className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-4 font-bold">smsFUX Secrets</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">Vertrauliche Inhalte einmalig teilen. Mit eigener Domain als Whitelabel-Lösung im Abo – kein SMS- oder E-Mail-Postfach.</p>
          </div>
        </div>
      </section>
    </>
  );
}
