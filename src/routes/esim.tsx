import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDown, Globe2, QrCode, Signal, Smartphone, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EsimWizard, type EsimSearch } from "@/components/esim-wizard";
import { isEsimPlanId } from "@/lib/esim-rules";
import { formatMoney } from "@/lib/sms-rules";
import { esimCatalogueQuery } from "@/lib/shop-queries";
import { pageSeo } from "@/lib/seo";

const title = "eSIM für Deutschland und Europa – smsFUX";
const description = "smsFUX eSIM: mobiles Internet für Deutschland und Europa. Datenpakete nach Volumen und Laufzeit vergleichen.";

function readParam(search: Record<string, unknown>, key: string): string | undefined {
  const value = search[key];
  return typeof value === "string" && /^[\w-]{1,40}$/.test(value) ? value : undefined;
}

export const Route = createFileRoute("/esim")({
  validateSearch: (search: Record<string, unknown>): EsimSearch => {
    const ziel = readParam(search, "ziel");
    const art = readParam(search, "art");
    const tarif = isEsimPlanId(search["tarif"]) ? search["tarif"] : undefined;
    return { ...(ziel ? { ziel } : {}), ...(art ? { art } : {}), ...(tarif ? { tarif } : {}) };
  },
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/esim").meta,
    ],
    links: pageSeo("/esim").links,
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(esimCatalogueQuery),
  errorComponent: EsimError,
  notFoundComponent: () => <p className="p-8 text-center">Seite nicht gefunden.</p>,
  component: EsimPage,
});

function EsimError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="font-display text-2xl font-bold">Die eSIM-Tarife konnten nicht geladen werden</h1>
      <Button className="mt-6" onClick={() => { void router.invalidate(); reset(); }}>Erneut versuchen</Button>
    </div>
  );
}

function EsimPage() {
  const { data } = useSuspenseQuery(esimCatalogueQuery);
  const search = Route.useSearch();
  const from = data.plans.reduce<number | null>((min, plan) => (min === null || plan.priceCents < min ? plan.priceCents : min), null);
  return (
    <>
      <section className="relative overflow-hidden hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full bg-highlight/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-96 rounded-full bg-primary-foreground/10 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:items-center md:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
              <Globe2 className="size-3.5" aria-hidden="true" /> smsFUX eSIM · Deutschland & Europa
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] sm:text-5xl md:text-6xl">
              Online auf Reisen. <span className="text-highlight">Ohne SIM-Karte zu wechseln.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-primary-foreground/85">
              Mobiles Internet für Deutschland und Europa – als kleines Datenpaket ab 1 GB oder
              unbegrenzt für genau die Tage, die du unterwegs bist.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href="#tarife" className="inline-flex items-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-primary shadow-lift transition-colors hover:bg-background/90">
                Tarif zusammenstellen <ArrowDown className="size-4" aria-hidden="true" />
              </a>
              {from !== null && <p className="text-sm text-primary-foreground/85">Pakete ab <strong className="font-semibold text-primary-foreground">{formatMoney(from, "eur")}</strong></p>}
            </div>
            <p className="mt-3 text-sm text-primary-foreground/70">Die Buchung startet in Kürze.</p>
          </div>

          <div className="self-center rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 p-5 shadow-lift backdrop-blur-sm" aria-hidden="true">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-bold">smsFUX eSIM</span>
              <Signal className="size-5 text-highlight" />
            </div>
            <p className="mt-6 text-sm text-primary-foreground/75">Beispiel · Europa</p>
            <p className="font-display text-4xl font-extrabold">10 GB</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-primary-foreground/20">
              <div className="h-full w-2/3 rounded-full bg-highlight" />
            </div>
            <div className="mt-2 flex justify-between text-xs text-primary-foreground/75">
              <span>6,4 GB übrig</span><span>noch 21 Tage</span>
            </div>
            <div className="mt-6 flex items-center gap-3 rounded-xl bg-background p-3 text-foreground">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><QrCode className="size-5" /></span>
              <span className="text-sm"><span className="block font-semibold">Einrichten per QR-Code</span><span className="text-muted-foreground">Scannen, aktivieren, lossurfen.</span></span>
            </div>
          </div>
        </div>
      </section>

      <EsimWizard plans={data.plans} demo={data.demo} bookable={data.bookable} search={search} />

      <section className="mx-auto grid max-w-6xl gap-8 border-y border-border px-4 py-10 sm:px-6 md:grid-cols-3">
        {[
          { icon: Globe2, title: "Deutschland & Europa", text: "Tarife für Deutschland und länderübergreifende Europa-Pakete an einem Ort." },
          { icon: Smartphone, title: "Digital statt SIM-Karte", text: "eSIM auf einem kompatiblen, nicht gesperrten Smartphone installieren." },
          { icon: Wifi, title: "Unterwegs verbunden", text: "Karten, Messenger und deine Lieblings-Apps über mobile Daten nutzen." },
        ].map(({ icon: Icon, title: heading, text }) => (
          <div key={heading} className="reveal">
            <Icon className="mb-3 size-6 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">{heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="reveal font-display text-2xl font-bold">So funktioniert es</h2>
        <ol className="mt-7 grid gap-6 md:grid-cols-3">
          {[
            ["Gerät prüfen", "Prüfe vor dem Kauf, ob dein Smartphone eSIM unterstützt und nicht an einen Anbieter gebunden ist."],
            ["Paket wählen", "Wähle Reiseziel, Datenvolumen und Laufzeit und bezahle online bei smsFUX."],
            ["eSIM installieren", "Du erhältst von smsFUX einen QR-Code und richtest die eSIM in den Einstellungen deines Geräts ein."],
          ].map(([heading, text], index) => (
            <li key={heading} className="reveal flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-sm font-semibold text-primary">{index + 1}</span>
              <div><h3 className="font-semibold">{heading}</h3><p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl border-t border-border px-4 pt-8 sm:px-6">
        <h2 className="font-display text-lg font-semibold">eSIM ist nicht gleich SMS-Nummer</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">
          Die eSIMs sind für mobiles Internet gedacht. Sie sind ein separates Angebot und ersetzen
          nicht die virtuellen SMS-Empfangsnummern im smsFUX-Shop.
        </p>
      </section>
    </>
  );
}
