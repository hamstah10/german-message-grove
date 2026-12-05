import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Compass, Inbox, ShieldCheck } from "lucide-react";
import { ProductAdvisor } from "@/components/product-advisor";
import { BrandMark } from "@/components/brand-mark";

const title = "SMS-OTP und eSIM Berater – smsFUX";
const description = "Finde deine private SMS Nummer für OTP und SMS-Bestätigungscodes, zum Beispiel für WhatsApp, Telegram und Google, oder dein passendes eSIM-Datenpaket.";

export const Route = createFileRoute("/berater")({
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
  component: AdvisorPage,
});

function AdvisorPage() {
  return (
    <>
      {/* Same stage as the product pages, deliberately lower: the wizard should start high on the page. */}
      <section className="relative overflow-hidden hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div className="pointer-events-none absolute -right-24 -top-40 size-80 rounded-full bg-highlight/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-44 -left-24 size-80 rounded-full bg-primary-foreground/10 blur-3xl" aria-hidden="true" />
        <header className="stagger relative mx-auto max-w-6xl px-4 py-9 sm:px-6 md:py-11">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
            <Compass className="size-3.5" aria-hidden="true" /> SMS Nummer & eSIM
          </p>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">
            smsFUX Berater. <span className="text-highlight">Schritt für Schritt zum passenden Angebot.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-primary-foreground/85">Private SMS-Bestätigungscodes für deine Anmeldung oder mobiles Internet für deine Reise.</p>
        </header>
      </section>

      <div className="mx-auto grid max-w-6xl items-start gap-5 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          <ProductAdvisor />
        </div>
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-20" aria-label="Informationen zu SMS-Verifizierung">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="size-5 text-primary" aria-hidden="true" /> Deine Nummer. Dein Posteingang.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">SMS-Codes für WhatsApp, Telegram, Google, Instagram und weitere Dienste können auf einer privaten Mietnummer empfangen werden. Ob ein Dienst eine bestimmte Nummer akzeptiert, entscheidet der Dienst selbst.</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Beispiel eines SMS-Codes">
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 font-bold"><BrandMark className="size-7" /> smsFUX</span><span className="text-xs text-muted-foreground">Beispiel</span></div>
            <p className="mt-5 flex items-center gap-2 text-sm font-semibold"><Inbox className="size-4 text-primary" aria-hidden="true" /> Privater SMS-Posteingang</p>
            <p className="mt-4 text-xs text-muted-foreground">SMS-Bestätigung</p>
            <p className="mt-1 text-sm">Dein einmaliger Code lautet</p>
            <p className="mt-3 font-mono text-3xl font-bold text-primary">482 913</p>
            <Link to="/angebote" className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
              SMS Nummer auswählen <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="font-bold">Gut zu wissen</h2>
            <ul className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li>SMS Nummer: eingehende SMS und OTP-Codes, kein Versand und keine Anrufe.</li>
              <li>Die Nummer ist nur während ihrer Mietdauer für dich verfügbar. Plane spätere Anmeldungen und Kontowiederherstellung mit ein.</li>
              <li>Kein Kauf einzelner Service-Verify-Codes: Du wählst hier eine private Mietnummer.</li>
              <li>eSIM: mobiles Internet, keine SMS-Empfangsnummer. Aktuell noch als Tarifvorschau.</li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}