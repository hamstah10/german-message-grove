import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, AtSign, Check, Clock, ExternalLink, Loader2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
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

const STEPS = ["Laufzeit", "Deine Daten", "Prüfen & zahlen"];

function Progress({ step, complete }: { step: number; complete: boolean }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Buchungsfortschritt">
      {STEPS.map((label, index) => {
        const number = index + 1;
        const done = complete || number < step;
        const active = !complete && number === step;
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                done || active ? "border-background bg-background text-primary" : "border-primary-foreground/40 text-primary-foreground/70",
              )}>
                {done ? <Check className="size-4" aria-hidden="true" /> : number}
              </span>
              <span className={cn("hidden text-xs font-semibold sm:block", active || done ? "" : "text-primary-foreground/65")}>{label}</span>
              {number < STEPS.length && <span className="ml-auto hidden h-px flex-1 bg-primary-foreground/25 md:block" aria-hidden="true" />}
            </div>
            <span className={cn("mt-2 block text-center text-[11px] font-semibold sm:hidden", active || done ? "" : "text-primary-foreground/65")}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function StepHeading({ icon: Icon, eyebrow, title, text }: {
  icon: typeof Clock; eyebrow: string; title: string; text: string;
}) {
  return (
    <div>
      <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary"><Icon className="size-5" aria-hidden="true" /></span>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>
      <h3 className="mt-1 text-2xl font-extrabold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{text}</p>
    </div>
  );
}

/** Three-step booking: run time, buyer details, review and Rampex payment. */
export function AliasBooking({ offers, bookable, selectedHours, requestHref }: {
  offers: AliasOffer[]; bookable: boolean; selectedHours: number | null; requestHref: string | null;
}) {
  const start = useServerFn(createAliasCheckoutFn);
  // Read on submit, so text typed before the page became interactive is never lost.
  const emailRef = useRef<HTMLInputElement>(null);
  const rulesRef = useRef<HTMLInputElement>(null);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [step, setStep] = useState(() => offers.some((entry) => entry.durationHours === selectedHours) ? 2 : 1);
  const [reviewEmail, setReviewEmail] = useState("");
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

  const validateDetails = () => {
    const email = emailRef.current?.value.trim() ?? "";
    if (!z.string().email().max(255).safeParse(email).success) {
      setFormError("Bitte gib eine gültige E-Mail-Adresse ein.");
      emailRef.current?.focus();
      return null;
    }
    if (!rulesRef.current?.checked) {
      setFormError("Bitte bestätige zuerst die Nutzungsregeln.");
      rulesRef.current?.focus();
      return null;
    }
    setFormError(null);
    return email;
  };

  if (!bookable || !offer) {
    return (
      <div className="reveal overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="bg-linear-to-br from-hero-from to-hero-to p-6 text-primary-foreground sm:p-8">
          <h2 className="text-2xl font-extrabold">Alias E-Mail buchen</h2>
          <p className="mt-2 text-sm text-primary-foreground/80">Der Buchungsassistent führt dich in drei Schritten zu deiner Adresse.</p>
          <div className="mt-6"><Progress step={1} complete={false} /></div>
        </div>
        <div className="p-6 sm:p-8">
          <StepHeading icon={Clock} eyebrow="Schritt 1 von 3" title="Wie lange brauchst du die Adresse?" text="Die Onlinebuchung ist gerade nicht verfügbar. Du kannst die gewünschte Laufzeit stattdessen direkt anfragen." />
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Laufzeiten">
            {ALIAS_DURATIONS.map((entry) => (
              <li key={entry.hours} className="rounded-xl border border-border bg-background px-3 py-4 text-center text-sm font-bold">{entry.label}</li>
            ))}
          </ul>
          {requestHref && (
            <Button asChild size="lg" className="mt-7 w-full sm:w-auto">
              <a href={requestHref}><AtSign aria-hidden="true" /> Gewünschte Laufzeit anfragen</a>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="reveal overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="bg-linear-to-br from-hero-from to-hero-to p-6 text-primary-foreground sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold">Alias E-Mail buchen</h2>
            <p className="mt-2 text-sm text-primary-foreground/80">In drei Schritten zu deiner E-Mail-Adresse auf Zeit.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-3 py-1.5 text-xs font-semibold">
            <LockKeyhole className="size-3.5" aria-hidden="true" /> Ohne Kundenkonto
          </span>
        </div>
        <div className="mt-6"><Progress step={step} complete={Boolean(payment)} /></div>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (step !== 3 || payment) return;
          const email = validateDetails();
          if (email) checkout.mutate(email);
        }}
      >
        <div className="grid lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 p-6 sm:p-8">
            <fieldset className={step === 1 && !payment ? undefined : "hidden"}>
              <legend className="sr-only">Schritt 1: Laufzeit wählen</legend>
              <StepHeading icon={Clock} eyebrow="Schritt 1 von 3" title="Wie lange brauchst du die Adresse?" text="Die Laufzeit beginnt erst, wenn deine Zahlung bestätigt ist. Danach erlischt die Adresse automatisch." />
              <ul className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Laufzeit wählen">
                {offers.map((entry) => {
                  const active = entry.durationHours === offer.durationHours;
                  return (
                    <li key={entry.durationHours}>
                      <Link
                        to="/alias-email" search={{ laufzeit: entry.durationHours }} hash="buchen" replace resetScroll={false}
                        aria-current={active ? "true" : undefined}
                        onClick={() => { setFormError(null); setStep(2); }}
                        className={cn(
                          "flex h-full min-h-28 flex-col items-center justify-center rounded-xl border-2 px-3 py-4 text-center transition-colors",
                          active ? "border-primary bg-accent" : "border-border bg-background hover:border-primary/40 hover:bg-secondary",
                        )}
                      >
                        <Clock className="mb-2 size-5 text-primary" aria-hidden="true" />
                        <span className="block text-sm font-bold">{entry.label}</span>
                        <span className="mt-1 block text-sm font-semibold text-primary">{formatMoney(entry.priceCents, "eur")}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground"><ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" /> Wähle eine Laufzeit, um fortzufahren.</p>
            </fieldset>

            <fieldset className={step === 2 && !payment ? undefined : "hidden"}>
              <legend className="sr-only">Schritt 2: Deine Daten</legend>
              <StepHeading icon={Mail} eyebrow="Schritt 2 von 3" title="Wohin gehört deine Bestellung?" text="Wir brauchen deine E-Mail-Adresse für die Zahlungsbestätigung. Ein Kundenkonto ist nicht nötig." />
              <div className="mt-7 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="alias-buyer-email">Deine E-Mail-Adresse</Label>
                  <Input id="alias-buyer-email" type="email" required maxLength={255} autoComplete="email" ref={emailRef} placeholder="du@beispiel.de" className="h-12" />
                </div>
                <div className="flex items-start gap-3 rounded-xl bg-secondary p-4">
                  <input id="alias-rules" type="checkbox" ref={rulesRef} className="mt-1 size-4 shrink-0 accent-primary" />
                  <Label htmlFor="alias-rules" className="text-sm font-normal leading-relaxed">
                    Ich habe die <Link to="/regeln" target="_blank" className="font-semibold underline">Nutzungsregeln</Link> gelesen.
                    Die Adresse empfängt nur und erlischt nach der Laufzeit.
                  </Label>
                </div>
                {formError && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
                <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
                  <Button type="button" variant="outline" onClick={() => { setFormError(null); setStep(1); }}><ArrowLeft aria-hidden="true" /> Zurück</Button>
                  <Button type="button" size="lg" disabled={!interactive} onClick={() => {
                    const email = validateDetails();
                    if (email) { setReviewEmail(email); setStep(3); }
                  }}>Bestellung prüfen <ArrowRight aria-hidden="true" /></Button>
                </div>
              </div>
            </fieldset>

            <fieldset className={step === 3 || payment ? undefined : "hidden"}>
              <legend className="sr-only">Schritt 3: Bestellung prüfen und bezahlen</legend>
              {payment ? (
                <div>
                  <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-6" aria-hidden="true" /></span>
                  <p className="mt-5 text-xs font-bold uppercase tracking-[0.14em] text-primary">Bestellung vorbereitet</p>
                  <h3 className="mt-1 text-2xl font-extrabold">Jetzt Link speichern und bezahlen</h3>
                  <ol className="mt-6 space-y-5 text-sm">
                    <li className="rounded-xl border border-primary/30 bg-accent/60 p-4">
                      <p className="font-bold">1. Deinen privaten Link sichern</p>
                      <p className="mt-1 leading-relaxed text-ink-soft">Nur über diesen Link siehst du später deine Alias-Adresse und ihre E-Mails.</p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <Link to="/a/$token" params={{ token: payment.accessToken }} target="_blank" className="font-semibold underline">Privaten Link öffnen</Link>
                        <CopyButton variant="outline" size="sm" label="Privaten Link kopieren" value={() => `${window.location.origin}/a/${payment.accessToken}`}>Link kopieren</CopyButton>
                      </div>
                    </li>
                    <li>
                      <p className="font-bold">2. Bei Rampex bezahlen</p>
                      <p className="mt-1 leading-relaxed text-ink-soft">Nach der bestätigten Zahlung erscheint deine Adresse automatisch unter dem privaten Link.</p>
                      <Button asChild size="lg" className="mt-3 w-full">
                        <a href={payment.paymentUrl} target="_blank" rel="noopener noreferrer">Jetzt {formatMoney(offer.priceCents, "eur")} bezahlen <ExternalLink aria-hidden="true" /></a>
                      </Button>
                    </li>
                  </ol>
                </div>
              ) : (
                <div>
                  <StepHeading icon={ShieldCheck} eyebrow="Schritt 3 von 3" title="Alles richtig?" text="Prüfe deine Auswahl. Erst danach leiten wir dich zur sicheren Zahlung bei Rampex weiter." />
                  <dl className="mt-7 space-y-4 rounded-xl border border-border bg-secondary/50 p-5 text-sm">
                    <div className="flex items-start justify-between gap-4"><dt className="text-muted-foreground">Produkt</dt><dd className="text-right font-semibold">Alias E-Mail · nur Empfang</dd></div>
                    <div className="flex items-start justify-between gap-4"><dt className="text-muted-foreground">Laufzeit</dt><dd className="font-semibold">{offer.label}</dd></div>
                    <div className="flex items-start justify-between gap-4"><dt className="text-muted-foreground">E-Mail</dt><dd className="max-w-[65%] break-all text-right font-semibold">{reviewEmail}</dd></div>
                    <div className="flex items-baseline justify-between gap-4 border-t border-border pt-4"><dt className="font-semibold">Gesamtpreis</dt><dd className="font-display text-3xl font-extrabold text-primary">{formatMoney(offer.priceCents, "eur")}</dd></div>
                  </dl>
                  {(formError ?? (checkout.isError ? checkout.error.message : null)) && (
                    <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError ?? checkout.error?.message}</p>
                  )}
                  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                    <Button type="button" variant="outline" disabled={checkout.isPending} onClick={() => { setFormError(null); checkout.reset(); setStep(2); }}><ArrowLeft aria-hidden="true" /> Daten ändern</Button>
                    <Button type="submit" size="lg" disabled={!interactive || checkout.isPending}>
                      {checkout.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <LockKeyhole aria-hidden="true" />}
                      {checkout.isPending ? "Zahlung wird vorbereitet …" : "Weiter zu Rampex"}
                    </Button>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Preis inkl. Steuern. Die Alias-Adresse wird erst nach bestätigter Zahlung eingerichtet.</p>
                </div>
              )}
            </fieldset>
          </div>

          <aside className="border-t border-border bg-secondary/45 p-6 lg:border-l lg:border-t-0" aria-labelledby="alias-summary-title">
            <h3 id="alias-summary-title" className="text-lg font-bold">Deine Auswahl</h3>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Produkt</dt><dd className="text-right font-medium">Alias E-Mail</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Empfang</dt><dd className="font-medium">Nur eingehend</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Laufzeit</dt><dd className="font-medium">{offer.label}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Zugang</dt><dd className="text-right font-medium">Privater Link</dd></div>
            </dl>
            <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-border pt-4">
              <span className="text-sm font-semibold">Preis</span>
              <span className="font-display text-3xl font-extrabold tabular-nums text-primary">{formatMoney(offer.priceCents, "eur")}</span>
            </div>
            <ul className="mt-6 space-y-3 text-xs leading-relaxed text-ink-soft">
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /> Kein Abo und keine automatische Verlängerung</li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /> Adresse und Posteingang über deinen privaten Link</li>
              <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /> Laufzeit startet nach bestätigter Zahlung</li>
            </ul>
          </aside>
        </div>
      </form>
    </div>
  );
}
