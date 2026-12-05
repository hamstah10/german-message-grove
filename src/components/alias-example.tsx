import { AtSign, MailCheck } from "lucide-react";

/** Illustration only: the address is invented and marked as an example. */
export function AliasExample() {
  return (
    <div className="reveal lift mx-auto w-full max-w-md rounded-2xl bg-linear-to-br from-hero-from to-hero-to p-5 text-primary-foreground shadow-lift sm:p-6" aria-label="Beispielansicht Alias E-Mail">
      <div className="flex items-center justify-between border-b border-primary-foreground/20 pb-4">
        <span className="flex items-center gap-2 font-display text-lg font-bold">
          <AtSign className="size-5" aria-hidden="true" /> Alias E-Mail
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-foreground/85">
          <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" /> Beispiel
        </span>
      </div>
      <div className="mt-5 rounded-xl bg-background p-4 text-foreground shadow-card">
        <p className="text-xs text-muted-foreground">Deine Adresse auf Zeit</p>
        <p className="mt-1 break-all font-mono text-sm font-semibold">anmeldung-7k2m@beispiel.de</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-secondary p-3">
            <dt className="text-xs text-muted-foreground">Laufzeit</dt>
            <dd className="mt-1 font-semibold">noch 6 Tage</dd>
          </div>
          <div className="rounded-lg bg-secondary p-3">
            <dt className="text-xs text-muted-foreground">Versand</dt>
            <dd className="mt-1 font-semibold">nicht möglich</dd>
          </div>
        </dl>
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <MailCheck className="size-4 shrink-0 text-primary" aria-hidden="true" /> Empfängt E-Mails bis zum Ablauf
        </p>
      </div>
    </div>
  );
}
