import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, Globe2, Smartphone, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { YESIM_PARTNER_URL } from "@/lib/yesim";
import installImage from "@/assets/yesim-install.webp.asset.json";
import { YesimComparison } from "@/components/yesim-comparison";
import catalogue from "@/data/yesim-regional-catalogue.json";

const description = "Yesim-eSIMs für Deutschland und Europa nach Datenvolumen und Laufzeit vergleichen: passende Datenpakete bei smsFUX entdecken.";

export const Route = createFileRoute("/esim")({
  head: () => ({
    meta: [
      { title: "Reise-eSIM mit Yesim – smsFUX" },
      { name: "description", content: description },
      { property: "og:title", content: "Reise-eSIM mit Yesim – smsFUX" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EsimPage,
});

function BookingAction() {
  return (
    <div className="space-y-3">
      {YESIM_PARTNER_URL ? (
        <Button asChild size="lg" className="h-12 w-full sm:w-auto">
          <a href={YESIM_PARTNER_URL} target="_blank" rel="sponsored noopener noreferrer">
            eSIM bei Yesim buchen <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
      ) : (
        <>
          <Button disabled size="lg" className="h-12 w-full sm:w-auto">
            eSIM bei Yesim buchen <ArrowUpRight aria-hidden="true" />
          </Button>
          <p className="text-sm text-muted-foreground">Buchung demnächst verfügbar.</p>
        </>
      )}
      <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
        Partnerlink / Werbung: Bei einer Buchung über unseren Link kann smsFUX eine Provision erhalten.
        Kauf, Bezahlung und Bereitstellung erfolgen direkt bei Yesim.
      </p>
    </div>
  );
}

function EsimPage() {
  return (
    <>
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary">
            <Globe2 className="size-4" aria-hidden="true" /> smsFUX × Yesim
          </p>
          <h1 className="font-display text-4xl font-bold sm:text-5xl">Reise-eSIMs von Yesim</h1>
          <p className="mb-8 mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
            Mobiles Internet für Deutschland und Europa. Entdecke bei Yesim das passende Datenpaket
            – ohne eine physische SIM-Karte zu wechseln.
          </p>
          <BookingAction />
        </div>
      </section>

      <YesimComparison countries={catalogue.countries.filter((country) => country.plans.length > 0)} checkedAt={catalogue.checkedAt} />

      <section className="mx-auto grid max-w-6xl gap-8 border-b border-border px-4 py-10 sm:px-6 md:grid-cols-3">
        {[
          { icon: Globe2, title: "Deutschland & Europa", text: "Deutschland-Tarife und länderübergreifende Europa-Pakete vergleichen. Die enthaltenen Länder findest du bei Yesim." },
          { icon: Smartphone, title: "Digital statt SIM-Karte", text: "eSIM auf einem kompatiblen, nicht gesperrten Smartphone installieren." },
          { icon: Wifi, title: "Unterwegs verbunden", text: "Karten, Messenger und deine Lieblings-Apps über mobile Daten nutzen." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title}>
            <Icon className="mb-3 size-6 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1fr_280px]">
        <div>
          <h2 className="font-display text-2xl font-bold">Bereit für die nächste Reise?</h2>
          <ol className="my-7 space-y-5">
            {[
              ["Gerät prüfen", "Prüfe vor dem Kauf bei Yesim, ob dein Smartphone eSIM unterstützt."],
              ["Paket buchen", "Wähle Reiseziel, Datenvolumen und Laufzeit. Die aktuellen Preise und Bedingungen siehst du bei Yesim."],
              ["eSIM installieren", "Folge nach dem Kauf der Installationsanleitung von Yesim. Wann die Laufzeit beginnt, hängt vom gewählten Tarif ab."],
            ].map(([title, text], index) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-sm font-semibold text-primary">{index + 1}</span>
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p></div>
              </li>
            ))}
          </ol>
          <BookingAction />
        </div>
        <figure className="flex flex-col items-center gap-3">
          <img src={installImage.url} alt="Yesim-Darstellung einer digitalen eSIM mit QR-Code auf einem Smartphone" width="280" height="350" loading="lazy" className="h-[300px] w-[240px] object-contain" />
          <figcaption className="text-xs text-muted-foreground">eSIM-Installation · Abbildung von Yesim</figcaption>
        </figure>
      </section>
      <section className="mx-auto max-w-6xl border-t border-border px-4 pt-8 sm:px-6">
        <h2 className="font-display text-lg font-semibold">eSIM ist nicht gleich SMS-Nummer</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">
          Die hier empfohlenen Reise-eSIMs sind für mobiles Internet gedacht. Sie sind ein separates Angebot
          und ersetzen nicht die virtuellen SMS-Empfangsnummern im smsFUX-Shop. Prüfe die Leistungen
          deines gewählten Tarifs vor der Buchung bei Yesim.
        </p>
      </section>
    </>
  );
}