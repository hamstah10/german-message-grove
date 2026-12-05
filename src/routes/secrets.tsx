import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Check, Globe2, Link2, LockKeyhole, Palette, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OPERATOR } from "@/lib/legal";

const title = "smsFUX Secrets – One-Time-Secret mit eigener Domain";
const description = "Vertrauliche Informationen einmalig per Link teilen. smsFUX Secrets gibt es auch als Whitelabel-Lösung im Abo mit eigener Domain.";
const secretsUrl = "https://secret.safealias.xyz/";

export const Route = createFileRoute("/secrets")({
  head: () => ({ meta: [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: SecretsPage,
});

function SecretsPage() {
  const inquiry = OPERATOR.email ? `mailto:${OPERATOR.email}?subject=${encodeURIComponent("smsFUX Secrets – Whitelabel-Abo anfragen")}&body=${encodeURIComponent("Hallo smsFUX,\n\nich interessiere mich für Secrets im Abo mit eigener Domain.\n\nGewünschte Domain: \n")}` : null;
  return (
    <>
      <section className="hero-stage overflow-hidden bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div className="stagger mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide"><LockKeyhole className="size-4" aria-hidden="true" /> One-Time-Secret · Whitelabel</p>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight sm:text-5xl">smsFUX Secrets</h1>
          <p className="mt-3 text-2xl font-bold text-highlight">Einmal teilen. Nicht dauerhaft hinterlassen.</p>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-primary-foreground/85">Passwörter, Zugangsdaten und vertrauliche Nachrichten per Einmal-Link teilen. Nach dem Lesen ist der Inhalt nicht mehr abrufbar.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild variant="secondary" size="lg" className="h-auto whitespace-normal bg-background py-3 text-primary hover:bg-background/90"><a href={secretsUrl} target="_blank" rel="noopener noreferrer">Secrets öffnen <ArrowRight aria-hidden="true" /></a></Button>
            {inquiry && <Button asChild variant="outline" size="lg" className="h-auto whitespace-normal border-primary-foreground/40 bg-transparent py-3 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"><a href={inquiry}>Whitelabel-Abo anfragen <Globe2 aria-hidden="true" /></a></Button>}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-16 md:grid-cols-2 md:items-center">
        <div className="reveal">
          <p className="text-xs font-bold uppercase tracking-wide text-primary">Vertraulich teilen</p>
          <h2 className="mt-3 text-3xl font-extrabold">Ein Link statt einer bleibenden Nachricht.</h2>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">Ein Geheimnis gehört nicht dauerhaft in einen Chatverlauf oder ein E-Mail-Postfach. Mit einem Einmal-Link bleibt es nur bis zum Abruf verfügbar.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {["Für Passwörter und vertrauliche Informationen", "Teilen über einen Link", "Nach dem Lesen nicht erneut abrufbar"].map((point) => <li key={point} className="flex items-start gap-3"><Check className="mt-0.5 size-4 shrink-0 text-signal-strong" aria-hidden="true" />{point}</li>)}
          </ul>
        </div>
        <div className="reveal rounded-lg border border-border bg-card p-6 shadow-card sm:p-8" aria-label="Beispiel eines einmaligen Geheimnisses">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-4"><p className="flex items-center gap-2 font-bold"><LockKeyhole className="size-5 text-primary" aria-hidden="true" />smsFUX Secrets</p><span className="text-xs text-muted-foreground">Beispiel</span></div>
          <p className="mt-6 text-sm font-semibold">Vertraulicher Inhalt</p>
          <p className="mt-3 rounded-lg bg-secondary p-5 font-mono text-2xl tracking-widest" aria-label="Verborgener Inhalt">•••• •••• ••••</p>
          <p className="mt-5 flex items-start gap-2 text-sm text-ink-soft"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />Einmal öffnen. Danach ist der Inhalt nicht mehr verfügbar.</p>
          <Button asChild className="mt-6 w-full"><a href={secretsUrl} target="_blank" rel="noopener noreferrer">Zum Secrets-Dienst <ArrowRight aria-hidden="true" /></a></Button>
        </div>
      </section>

      <section className="border-y border-border bg-secondary/50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 className="reveal text-3xl font-extrabold">So funktioniert One-Time-Secret</h2>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              { icon: LockKeyhole, title: "Geheimnis hinterlegen", text: "Öffne smsFUX Secrets und hinterlege den vertraulichen Inhalt dort." },
              { icon: Link2, title: "Link weitergeben", text: "Teile den erzeugten Link mit der Person, für die die Information bestimmt ist." },
              { icon: ShieldCheck, title: "Einmal lesen", text: "Die empfangende Person öffnet den Inhalt. Danach ist er nicht erneut abrufbar." },
            ].map(({ icon: Icon, title: heading, text }, index) => <li key={heading} className="reveal lift rounded-lg border border-border bg-card p-6 shadow-card"><div className="flex items-center justify-between"><Icon className="size-6 text-primary" aria-hidden="true" /><span className="font-mono text-sm text-muted-foreground">0{index + 1}</span></div><h3 className="mt-5 font-bold">{heading}</h3><p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p></li>)}
          </ol>
          <p className="mt-6 text-sm text-muted-foreground">Gib den Link nur an die richtige Person weiter – wer ihn besitzt, kann das Geheimnis zuerst öffnen.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="reveal max-w-2xl"><p className="text-xs font-bold uppercase tracking-wide text-primary">Whitelabel im Abonnement</p><h2 className="mt-3 text-3xl font-extrabold">Deine Marke. Deine Domain.</h2><p className="mt-4 text-lg leading-relaxed text-ink-soft">Biete One-Time-Secret unter deinem eigenen Auftritt an. Die Whitelabel-Lösung ist im Abo mit eigener Domain erhältlich.</p></div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div className="reveal flex items-start gap-4"><Globe2 className="mt-1 size-6 shrink-0 text-primary" aria-hidden="true" /><div><h3 className="font-bold">Eigene Domain</h3><p className="mt-2 text-sm leading-relaxed text-ink-soft">Dein eigener Zugang zum Teilen vertraulicher Informationen.</p></div></div>
          <div className="reveal flex items-start gap-4"><Palette className="mt-1 size-6 shrink-0 text-primary" aria-hidden="true" /><div><h3 className="font-bold">Whitelabel-Lösung</h3><p className="mt-2 text-sm leading-relaxed text-ink-soft">Ein Secrets-Angebot für deinen eigenen Markenauftritt.</p></div></div>
        </div>
        {inquiry && <Button asChild size="lg" className="mt-8 h-auto whitespace-normal py-3"><a href={inquiry}>Abo mit eigener Domain anfragen <ArrowRight aria-hidden="true" /></a></Button>}
      </section>
    </>
  );
}