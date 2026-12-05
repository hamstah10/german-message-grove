import { createFileRoute } from "@tanstack/react-router";
import { Compass, Inbox, ShieldCheck } from "lucide-react";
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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="stagger border-b border-border pb-8">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Compass className="size-4" aria-hidden="true" /> SMS Nummer & eSIM</p>
        <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">smsFUX Berater</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-soft">Private SMS-Bestätigungscodes für deine Anmeldung oder mobiles Internet für deine Reise.</p>
      </header>

      <div className="grid items-start gap-10 pt-8 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:gap-12">
        <ProductAdvisor />
        <aside className="min-w-0 space-y-7 border-t border-border pt-7 lg:sticky lg:top-24 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0" aria-label="Informationen zu SMS-Verifizierung">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="size-5 text-primary" aria-hidden="true" /> Deine Nummer. Dein Posteingang.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">SMS-Codes für WhatsApp, Telegram, Google, Instagram und weitere Dienste können auf einer privaten Mietnummer empfangen werden. Ob ein Dienst eine bestimmte Nummer akzeptiert, entscheidet der Dienst selbst.</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Beispiel eines SMS-Codes">
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 font-bold"><BrandMark className="size-7" /> smsFUX</span><span className="text-xs text-muted-foreground">Beispiel</span></div>
            <p className="mt-5 flex items-center gap-2 text-sm font-semibold"><Inbox className="size-4 text-primary" aria-hidden="true" /> Privater SMS-Posteingang</p>
            <p className="mt-4 text-xs text-muted-foreground">SMS-Bestätigung</p>
            <p className="mt-1 text-sm">Dein einmaliger Code lautet</p>
            <p className="mt-3 font-mono text-3xl font-bold text-primary">482 913</p>
          </div>
          <div className="border-t border-border pt-6">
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
    </div>
  );
}