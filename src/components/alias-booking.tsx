import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AtSign, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ALIAS_DURATIONS, type AliasOffer } from "@/lib/alias-email";
import { createAliasCheckoutFn } from "@/lib/alias-email.functions";
import { formatMoney } from "@/lib/sms-rules";
import { cn } from "@/lib/utils";

/** Booking on the Alias E-Mail page: pick a run time, pay with Rampex, get the private link. */
export function AliasBooking({ offers, bookable, selectedHours, requestHref }: {
  offers: AliasOffer[]; bookable: boolean; selectedHours: number | null; requestHref: string | null;
}) {
  const start = useServerFn(createAliasCheckoutFn);
  // Read on submit, so text typed before the page became interactive is never lost.
  const emailRef = useRef<HTMLInputElement>(null);
  const rulesRef = useRef<HTMLInputElement>(null);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [formError, setFormError] = useState<string | null>(null);
  const [payment, setPayment] = useState<{ paymentUrl: string; accessToken: string } | null>(null);
  const offer = offers.find((entry) => entry.durationHours === selectedHours) ?? offers[0];

  const checkout = useMutation({
    mutationFn: async (email: string) => {
      const result = await start({ data: { durationHours: offer?.durationHours ?? 0, email, acceptedRules: true } });
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: setPayment,
  });

  if (!bookable || !offer) {
    return (
      <div className="reveal rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
        <h2 className="text-2xl font-extrabold">Laufzeit wählen und anfragen</h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-ink-soft">Du entscheidest, wie lange die Adresse E-Mails empfängt. Danach erlischt sie von selbst.</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Verfügbare Laufzeiten">
          {ALIAS_DURATIONS.map((entry) => (
            <li key={entry.hours} className="rounded-xl border border-border bg-background px-3 py-4 text-center text-sm font-bold">{entry.label}</li>
          ))}
        </ul>
        {requestHref && (
          <a href={requestHref} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
            <AtSign className="size-4" aria-hidden="true" /> Adresse anfragen
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="reveal rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
      <h2 className="text-2xl font-extrabold">Alias E-Mail buchen</h2>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-soft">
        Wähle die Laufzeit. Sie beginnt, sobald deine Zahlung bestätigt ist – danach erlischt die Adresse von selbst.
      </p>
      {payment ? (
        <ol className="mt-6 max-w-2xl space-y-5 text-sm">
          <li>
            <p className="font-medium">1. Speichere deinen privaten Link</p>
            <p className="mt-1 text-ink-soft">Nur über diesen Link siehst du deine Adresse und liest deine E-Mails.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Link to="/a/$token" params={{ token: payment.accessToken }} target="_blank" className="font-semibold underline">Meinen privaten Link öffnen</Link>
              <CopyButton variant="outline" size="sm" label="Privaten Link kopieren" value={() => `${window.location.origin}/a/${payment.accessToken}`}>Link kopieren</CopyButton>
            </div>
          </li>
          <li>
            <p className="font-medium">2. Bezahle bei Rampex</p>
            <p className="mt-1 text-ink-soft">Die Zahlung öffnet sich in einem neuen Fenster. Sobald sie bestätigt ist, erscheint deine Adresse unter deinem privaten Link.</p>
            <Button asChild size="lg" className="mt-3 w-full sm:w-auto">
              <a href={payment.paymentUrl} target="_blank" rel="noopener noreferrer">Jetzt bei Rampex bezahlen <ExternalLink /></a>
            </Button>
          </li>
        </ol>
      ) : (
        <>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Laufzeit wählen">
            {offers.map((entry) => {
              const active = entry.durationHours === offer.durationHours;
              return (
                <li key={entry.durationHours}>
                  <Link
                    to="/alias-email" search={{ laufzeit: entry.durationHours }} hash="buchen" replace resetScroll={false}
                    aria-current={active ? "true" : undefined}
                    className={cn("block rounded-xl border px-3 py-4 text-center transition-colors", active ? "border-primary bg-accent" : "border-border bg-background hover:bg-secondary")}
                  >
                    <span className="block text-sm font-bold">{entry.label}</span>
                    <span className="mt-1 block text-sm text-ink-soft">{formatMoney(entry.priceCents, "eur")}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <form
            className="mt-7 max-w-xl space-y-5" noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const email = emailRef.current?.value.trim() ?? "";
              if (!rulesRef.current?.checked) { setFormError("Bitte bestätige zuerst die Nutzungsregeln."); return; }
              if (!z.string().email().max(255).safeParse(email).success) { setFormError("Bitte gib eine gültige E-Mail-Adresse ein."); return; }
              setFormError(null);
              checkout.mutate(email);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="alias-buyer-email">Deine E-Mail-Adresse</Label>
              <Input id="alias-buyer-email" type="email" required maxLength={255} autoComplete="email" ref={emailRef} placeholder="du@beispiel.de" />
              <p className="text-xs text-muted-foreground">Du brauchst kein Konto. Die Adresse ist für deine Zahlungsbestätigung.</p>
            </div>
            <div className="flex items-start gap-3 rounded-lg bg-secondary p-4">
              <input id="alias-rules" type="checkbox" ref={rulesRef} className="mt-1 size-4 shrink-0 accent-primary" />
              <Label htmlFor="alias-rules" className="text-sm font-normal leading-relaxed">
                Ich habe die <Link to="/regeln" target="_blank" className="font-semibold underline">Nutzungsregeln</Link> gelesen.
                Die Adresse empfängt nur und erlischt nach der Laufzeit.
              </Label>
            </div>
            {(formError ?? (checkout.isError ? checkout.error.message : null)) && (
              <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError ?? checkout.error?.message}</p>
            )}
            <Button type="submit" size="lg" disabled={!interactive || checkout.isPending}>
              {checkout.isPending && <Loader2 className="animate-spin" />}
              {offer.label} für {formatMoney(offer.priceCents, "eur")} über Rampex bezahlen
            </Button>
            <p className="text-xs text-muted-foreground">Preis inkl. Steuern. Rampex öffnet eine eigene Zahlungsseite; die Adresse wird erst nach bestätigter Zahlung eingerichtet.</p>
          </form>
        </>
      )}
    </div>
  );
}
