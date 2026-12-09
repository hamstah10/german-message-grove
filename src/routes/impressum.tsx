import { createFileRoute } from "@tanstack/react-router";

import { LegalPage, LegalSection, OperatorAddress, OperatorEmail } from "@/components/legal-page";
import { OPERATOR } from "@/lib/legal";
import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/impressum")({
  head: () => ({
    meta: [
      { title: "Impressum – smsFUX" },
      { name: "description", content: "Anbieter und Kontakt von smsFUX." },
      { property: "og:title", content: "Impressum – smsFUX" },
      { property: "og:description", content: "Anbieter und Kontakt von smsFUX." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/impressum").meta,
    ],
    links: pageSeo("/impressum").links,
  }),
  component: ImprintPage,
});

function ImprintPage() {
  return (
    <LegalPage title="Impressum">
      <LegalSection title="Angaben gemäß § 5 DDG">
        <OperatorAddress />
      </LegalSection>

      <LegalSection title="Kontakt">
        <p>
          E-Mail: <OperatorEmail />
        </p>
      </LegalSection>

      <LegalSection title="Verantwortlich für den Inhalt">
        <p>{OPERATOR.name}, Anschrift wie oben.</p>
      </LegalSection>

      <LegalSection title="Verbraucherstreitbeilegung">
        <p>
          Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer
          Verbraucherschlichtungsstelle teilzunehmen.
        </p>
      </LegalSection>

      <LegalSection title="Haftung für Inhalte und Links">
        <p>
          Die Inhalte dieser Seite werden mit Sorgfalt erstellt. Für die Richtigkeit,
          Vollständigkeit und Aktualität übernehmen wir keine Gewähr. Diese Seite enthält Links zu
          Seiten Dritter, etwa zu Zahlungsanbietern. Für deren Inhalte ist ausschließlich der
          jeweilige Betreiber verantwortlich.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
