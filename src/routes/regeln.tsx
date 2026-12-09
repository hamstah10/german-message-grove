import { createFileRoute, Link } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/regeln")({
  head: () => ({
    meta: [
      { title: "Nutzungsregeln – smsFUX" },
      {
        name: "description",
        content:
          "Wofür die virtuellen Nummern von smsFUX genutzt werden dürfen, was verboten ist und wie Laufzeit und privater Link funktionieren.",
      },
      { property: "og:title", content: "Nutzungsregeln – smsFUX" },
      {
        property: "og:description",
        content: "Erlaubte Nutzung, Verbote, Laufzeit und privater Link bei smsFUX.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/regeln").meta,
    ],
    links: pageSeo("/regeln").links,
  }),
  component: RulesPage,
});

const ALLOWED = [
  "Bestätigungscodes für eigene Konten bei gewöhnlichen Online-Diensten empfangen.",
  "Entwicklung, Tests und Qualitätssicherung eigener Anwendungen.",
  "Eine zweite Nummer für begrenzte Zeit nutzen, um die private Nummer zu schützen.",
];

const FORBIDDEN = [
  "Betrug, Spam, Täuschung oder das Vortäuschen einer fremden Identität.",
  "Konten bei Banken, Zahlungsdiensten, Kryptobörsen oder Behörden.",
  "Dienste, die deine rechtliche Identität prüfen (KYC/AML) – nutze dafür deine eigene Mobilnummer.",
  "Das Umgehen von Sperren oder Verifizierungen fremder Dienste entgegen deren Bedingungen.",
];

const FACTS = [
  {
    title: "Laufzeit",
    text: "Die Nummer gilt für die gekaufte Laufzeit. Nach dem Ablauf empfängt sie keine SMS mehr und der private Link zeigt keine neuen Nachrichten.",
  },
  {
    title: "Nur Empfang",
    text: "Über die Nummer können ausschließlich SMS empfangen werden. SMS-Versand und Anrufe sind nicht möglich.",
  },
  {
    title: "Privater Link",
    text: "Nach der Zahlung erhältst du einen geheimen Link zu deiner Nummer. Wer den Link kennt, kann die SMS lesen – speichere ihn und gib ihn nicht weiter. Bei Verlust kann der Betreiber einen neuen ausstellen.",
  },
  {
    title: "Keine Zustellgarantie",
    text: "Manche Dienste lehnen virtuelle Nummern ab. Ob ein bestimmter Dienst eine SMS zustellt, kann nicht zugesichert werden.",
  },
];

function RulesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-semibold">Nutzungsregeln</h1>
      <p className="mt-3 text-lg text-ink-soft">
        Mit dem Kauf einer Nummer bestätigst du diese Regeln. Bei Missbrauch wird der Zugang sofort
        und ohne Erstattung gesperrt.
      </p>

      <section className="mt-10 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-signal/40 bg-signal-soft p-5">
          <h2 className="text-xl font-semibold">Erlaubt</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {ALLOWED.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-5">
          <h2 className="text-xl font-semibold">Nicht erlaubt</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {FORBIDDEN.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-10 space-y-5">
        {FACTS.map((fact) => (
          <div key={fact.title} className="border-l-2 border-primary pl-4">
            <h2 className="text-lg font-semibold">{fact.title}</h2>
            <p className="mt-1 text-ink-soft">{fact.text}</p>
          </div>
        ))}
      </section>

      <Link
        to="/angebote"
        className="mt-10 inline-flex rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
      >
        SMS Nummern ansehen
      </Link>
    </div>
  );
}
