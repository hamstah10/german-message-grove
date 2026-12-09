import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { ProductAdvisor } from "@/components/product-advisor";
import { SmsCodeExample } from "@/components/sms-code-example";
import { pageSeo } from "@/lib/seo";

const title = "SMS Nummer selbst auswählen – smsFUX Berater";
const description = "Wähle Schritt für Schritt Dienst, Land, Nummerntyp und Laufzeit deiner privaten SMS Nummer für OTP und Bestätigungscodes.";

export const Route = createFileRoute("/berater_/sms-nummer")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      ...pageSeo("/berater/sms-nummer").meta,
    ],
    links: pageSeo("/berater/sms-nummer").links,
  }),
  component: SmsNumberPage,
});

function SmsNumberPage() {
  return (
    <>
      <section className="relative overflow-hidden hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div className="pointer-events-none absolute -right-24 -top-40 size-80 rounded-full bg-highlight/25 blur-3xl" aria-hidden="true" />
        <header className="stagger relative mx-auto max-w-2xl px-4 py-8 sm:px-6 md:py-10">
          <Link to="/berater" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-foreground/85 hover:text-primary-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" /> Zum Berater
          </Link>
          <h1 className="mt-2 flex items-center gap-3 text-3xl font-extrabold leading-tight sm:text-4xl">
            <MessageSquareText className="size-7 shrink-0 text-highlight" aria-hidden="true" /> Deine SMS Nummer
          </h1>
          <p className="mt-3 text-base leading-relaxed text-primary-foreground/85">Wähle Dienst, Land, Nummerntyp und Laufzeit – Schritt für Schritt.</p>
        </header>
      </section>

      {/* One narrow column at every width: the page is meant for a phone. */}
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          <ProductAdvisor only="sms" />
        </div>
        <SmsCodeExample>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">So erscheint ein eingehender Code später in deinem privaten Posteingang. Kein SMS-Versand und keine Anrufe.</p>
        </SmsCodeExample>
      </div>
    </>
  );
}
