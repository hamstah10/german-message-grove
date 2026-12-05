import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDown, Globe2, Smartphone, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EsimComparison } from "@/components/esim-comparison";
import { esimCatalogueQuery } from "@/lib/shop-queries";

const title = "Reise-eSIM für Deutschland und Europa – smsFUX";
const description = "smsFUX eSIM: mobiles Internet für Deutschland und Europa. Datenpakete nach Volumen und Laufzeit vergleichen.";

export const Route = createFileRoute("/esim")({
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
  return (
    <>
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary">
            <Globe2 className="size-4" aria-hidden="true" /> smsFUX eSIM
          </p>
          <h1 className="font-display text-4xl font-bold sm:text-5xl">Reise-eSIMs von smsFUX</h1>
          <p className="mb-8 mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
            Mobiles Internet für Deutschland und Europa. Wähle dein Datenpaket direkt bei smsFUX
            – ohne eine physische SIM-Karte zu wechseln.
          </p>
          <Button asChild size="lg" className="h-12 w-full sm:w-auto">
            <a href="#tarife">Tarife ansehen <ArrowDown aria-hidden="true" /></a>
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">Die Buchung startet in Kürze.</p>
        </div>
      </section>

      <EsimComparison plans={data.plans} demo={data.demo} />

      <section className="mx-auto grid max-w-6xl gap-8 border-y border-border px-4 py-10 sm:px-6 md:grid-cols-3">
        {[
          { icon: Globe2, title: "Deutschland & Europa", text: "Tarife für Deutschland und länderübergreifende Europa-Pakete an einem Ort." },
          { icon: Smartphone, title: "Digital statt SIM-Karte", text: "eSIM auf einem kompatiblen, nicht gesperrten Smartphone installieren." },
          { icon: Wifi, title: "Unterwegs verbunden", text: "Karten, Messenger und deine Lieblings-Apps über mobile Daten nutzen." },
        ].map(({ icon: Icon, title: heading, text }) => (
          <div key={heading}>
            <Icon className="mb-3 size-6 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">{heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="font-display text-2xl font-bold">So funktioniert es</h2>
        <ol className="mt-7 grid gap-6 md:grid-cols-3">
          {[
            ["Gerät prüfen", "Prüfe vor dem Kauf, ob dein Smartphone eSIM unterstützt und nicht an einen Anbieter gebunden ist."],
            ["Paket wählen", "Wähle Reiseziel, Datenvolumen und Laufzeit und bezahle online bei smsFUX."],
            ["eSIM installieren", "Du erhältst von smsFUX einen QR-Code und richtest die eSIM in den Einstellungen deines Geräts ein."],
          ].map(([heading, text], index) => (
            <li key={heading} className="flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-sm font-semibold text-primary">{index + 1}</span>
              <div><h3 className="font-semibold">{heading}</h3><p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl border-t border-border px-4 pt-8 sm:px-6">
        <h2 className="font-display text-lg font-semibold">eSIM ist nicht gleich SMS-Nummer</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">
          Die Reise-eSIMs sind für mobiles Internet gedacht. Sie sind ein separates Angebot und ersetzen
          nicht die virtuellen SMS-Empfangsnummern im smsFUX-Shop.
        </p>
      </section>
    </>
  );
}
