import { createFileRoute } from "@tanstack/react-router";

import { LegalPage, LegalSection, OperatorAddress, OperatorEmail } from "@/components/legal-page";
import { CARD_PAYMENTS_ENABLED } from "@/lib/sms-rules";
import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/datenschutz")({
  head: () => ({
    meta: [
      { title: "Datenschutz – smsFUX" },
      {
        name: "description",
        content:
          "Welche Daten smsFUX beim Besuch und beim Kauf einer Nummer verarbeitet und an wen sie gehen.",
      },
      { property: "og:title", content: "Datenschutz – smsFUX" },
      {
        property: "og:description",
        content: "Welche Daten smsFUX beim Besuch und beim Kauf einer Nummer verarbeitet.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/datenschutz").meta,
    ],
    links: pageSeo("/datenschutz").links,
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage
      title="Datenschutzerklärung"
      intro="Hier steht, welche Daten beim Besuch dieser Seite und beim Kauf einer Nummer verarbeitet werden."
    >
      <LegalSection title="Verantwortlicher">
        <OperatorAddress />
        <p>
          E-Mail: <OperatorEmail />
        </p>
      </LegalSection>

      <LegalSection title="Bestellung einer Nummer">
        <p>
          Für eine Bestellung speichern wir deine E-Mail-Adresse, das gewählte Angebot, den Preis,
          den Zahlungsstatus und die dir zugeteilte Telefonnummer. Wir brauchen diese Daten, um den
          Vertrag zu erfüllen (Art. 6 Abs. 1 lit. b DSGVO) und um gesetzliche Aufbewahrungspflichten
          einzuhalten (Art. 6 Abs. 1 lit. c DSGVO). Ein Kundenkonto gibt es nicht.
        </p>
        <p>
          Den Zugang zu deiner Nummer erhältst du über einen privaten Link. Wir speichern davon nur
          einen nicht umkehrbaren Prüfwert, nicht den Link selbst.
        </p>
      </LegalSection>

      <LegalSection title="Eingehende SMS">
        <p>
          SMS an deine Nummer werden beim Nummernanbieter Temp Number empfangen und von dort nur
          abgerufen, wenn deine private Seite oder die Verwaltung des Betreibers sie anzeigt. Wir
          legen keine eigene Kopie der Nachrichten an. Der Betreiber kann die SMS der von ihm
          verwalteten Nummern einsehen. Temp Number erhält von uns keine Angaben zu deiner Person.
        </p>
      </LegalSection>

      <LegalSection title="Zahlung">
        <ul>
          {CARD_PAYMENTS_ENABLED && (
            <li>
              <strong>Kartenzahlung:</strong> Die Zahlung läuft über Stripe. Deine Kartendaten gibst
              du in einem Formular von Stripe ein, wir sehen sie nicht. Stripe erhält deine
              E-Mail-Adresse, den Betrag und die Bestellnummer. Es gilt die{" "}
              <a href="https://stripe.com/de/privacy" target="_blank" rel="noreferrer">
                Datenschutzerklärung von Stripe
              </a>
              .
            </li>
          )}
          <li>
            <strong>Rampex:</strong> Wählst du Rampex, wirst du auf die Zahlungsseite von Rampex
            weitergeleitet. Rampex erhält den Betrag und die Bestellnummer und verarbeitet die
            Angaben, die du dort machst, in eigener Verantwortung. Es gilt die Datenschutzerklärung
            auf{" "}
            <a href="https://rampex.io" target="_blank" rel="noreferrer">
              rampex.io
            </a>
            .
          </li>
        </ul>
        <p>
          Beide Anbieter melden uns nur, ob und in welcher Höhe gezahlt wurde. Anbieter außerhalb
          der EU können Daten auch dort verarbeiten.
        </p>
      </LegalSection>

      <LegalSection title="Hosting und Datenbank">
        <p>
          Diese Seite und ihre Datenbank werden über Lovable betrieben. Beim Aufruf verarbeitet der
          Hosting-Anbieter technisch notwendige Verbindungsdaten wie deine IP-Adresse, um die Seite
          auszuliefern (Art. 6 Abs. 1 lit. f DSGVO).
        </p>
        <p>
          Unser Hosting-Anbieter setzt ein technisch notwendiges Cookie. Es stellt sicher, dass jede
          Seite, die du lädst, aus derselben Version der Website stammt. Es enthält keine
          Informationen über dich und läuft innerhalb von 7 Tagen ab.
        </p>
      </LegalSection>

      <LegalSection title="Besuchsstatistik">
        <p>
          Wir nutzen die Besuchsstatistik von Lovable. Sie verwendet keine Cookies, speichert nichts
          auf deinem Gerät, bewahrt keine IP-Adressen auf und identifiziert keine Besucher. Lovable
          erhebt diese Daten für uns.{" "}
          <a href="https://lovable.dev/privacy" target="_blank" rel="noreferrer">
            Die Datenschutzerklärung von Lovable
          </a>{" "}
          erklärt, wie Lovable damit umgeht.
        </p>
        <p>Erfasst werden:</p>
        <ul>
          <li>die besuchten Seiten und von wo du gekommen bist,</li>
          <li>Land, Browser, Betriebssystem und Gerätetyp,</li>
          <li>wie lange du bleibst und wie schnell Seiten laden,</li>
          <li>Fehler auf der Seite,</li>
          <li>Klicks auf Schaltflächen und Links.</li>
        </ul>
        <p>
          Klicks erfassen wir bei allen Besuchern, außer dein Browser sendet ein
          Global-Privacy-Control-Signal. Einfache Besuchsstatistiken zählen wir bei allen Besuchern:
          besuchte Seiten, Verweildauer, Ladegeschwindigkeit und Fehler. Das geschieht ohne Cookies
          und ohne dich zu identifizieren.
        </p>
        <p>Detaillierte Daten werden 90 Tage aufbewahrt, Tageszusammenfassungen ein Jahr.</p>
      </LegalSection>

      <LegalSection title="Schriftarten">
        <p>
          Die Schriften dieser Seite werden von Google Fonts geladen. Dabei erfährt Google (Google
          Ireland Limited) deine IP-Adresse und welche Seite die Schrift anfordert. Es gilt die{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
            Datenschutzerklärung von Google
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Betreiber-Anmeldung">
        <p>
          Nur der Betreiber meldet sich an. Dabei wird die Anmeldung im Browser gespeichert, damit
          er angemeldet bleibt. Für Käufer und Besucher wird dafür nichts gespeichert.
        </p>
      </LegalSection>

      <LegalSection title="Speicherdauer">
        <p>
          Bestelldaten bewahren wir so lange auf, wie es für die Abwicklung und nach den
          gesetzlichen Aufbewahrungsfristen nötig ist, und löschen sie danach.
        </p>
      </LegalSection>

      <LegalSection title="Deine Rechte">
        <p>
          Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung,
          Datenübertragbarkeit und Widerspruch. Schreib dazu an die oben genannte Adresse. Außerdem
          kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
