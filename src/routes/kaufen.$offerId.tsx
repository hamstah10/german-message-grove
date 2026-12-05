import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { CopyButton } from "@/components/copy-button";
import { Flag } from "@/components/flag";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { countryLabel } from "@/lib/format";
import { createOrderCheckout } from "@/lib/shop.functions";
import { offerQuery } from "@/lib/shop-queries";
import { durationLabel, formatMoney, numberTypeLabel } from "@/lib/sms-rules";
import { getStripe, getStripeEnvironment } from "@/lib/stripe";

export const Route = createFileRoute("/kaufen/$offerId")({
  loader: async ({ context, params }) => {
    if (!z.string().uuid().safeParse(params.offerId).success) throw notFound();
    const result = await context.queryClient.ensureQueryData(offerQuery(params.offerId));
    if (!result) throw notFound();
    return result;
  },
  head: ({ loaderData }) => {
    const title = loaderData
      ? `Nummer aus ${loaderData.offer.countryName} kaufen – smsFUX`
      : "Nummer kaufen – smsFUX";
    const description = loaderData
      ? `Virtuelle Nummer aus ${loaderData.offer.countryName} für ${durationLabel(loaderData.offer.duration)} online kaufen und SMS im Browser empfangen.`
      : "Virtuelle Nummer online kaufen und SMS im Browser empfangen.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: CheckoutPage,
  notFoundComponent: OfferGone,
  errorComponent: OfferError,
});

function OfferGone() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Dieses Angebot gibt es nicht mehr</h1>
      <p className="mt-2 text-muted-foreground">Vielleicht passt ein anderes Angebot für dich.</p>
      <Link
        to="/angebote"
        className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        SMS Nummern ansehen
      </Link>
    </div>
  );
}

function OfferError({ reset }: ErrorComponentProps) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Das Angebot konnte nicht geladen werden</h1>
      <Button className="mt-6" onClick={() => reset()}>
        Erneut versuchen
      </Button>
    </div>
  );
}

/** Rampex must keep working while card payments are not set up for this version. */
function cardEnvironment(): "sandbox" | "live" | null {
  try {
    return getStripeEnvironment();
  } catch {
    return null;
  }
}

function CheckoutPage() {
  const { offerId } = Route.useParams();
  const { data } = useSuspenseQuery(offerQuery(offerId));
  const startCheckout = useServerFn(createOrderCheckout);
  // The fields are read when the form is sent, so text typed before the page became
  // interactive is never lost.
  const emailRef = useRef<HTMLInputElement>(null);
  const rulesRef = useRef<HTMLInputElement>(null);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [formError, setFormError] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [rampex, setRampex] = useState<{ paymentUrl: string; accessToken: string } | null>(null);

  const checkout = useMutation({
    mutationFn: async (input: { email: string; method: "card" | "rampex" }) => {
      const result = await startCheckout({
        data: {
          offerId,
          email: input.email,
          method: input.method,
          acceptedRules: true,
          // Only card payments have a test environment; the server ignores it for Rampex.
          environment:
            input.method === "rampex" ? (cardEnvironment() ?? "live") : getStripeEnvironment(),
        },
      });
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: (result, input) => {
      window.__lovableEvents?.track?.("project.sms_number_payment_started", {
        payment_method: input.method,
        country_code: data?.offer.countryCode ?? "unknown",
        number_type: data?.offer.numberType ?? "unknown",
        duration: data?.offer.duration ?? "unknown",
      });
      if ("clientSecret" in result) setClientSecret(result.clientSecret);
      else setRampex(result);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The pressed button says how the buyer wants to pay.
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const pressed = submitter instanceof HTMLButtonElement ? submitter.value : null;
    const method = pressed === "rampex" || !data?.cardEnabled ? "rampex" : "card";
    const email = emailRef.current?.value.trim() ?? "";
    // No payment without accepted usage rules.
    if (!rulesRef.current?.checked) {
      setFormError("Bitte bestätige zuerst die Nutzungsregeln.");
      return;
    }
    if (!z.string().email().max(255).safeParse(email).success) {
      setFormError("Bitte gib eine gültige E-Mail-Adresse ein.");
      return;
    }
    setFormError(null);
    checkout.mutate({ email, method });
  }

  if (!data) return <OfferGone />;
  const { offer, availability, cardEnabled, rampexEnabled } = data;
  const noPaymentMethod = !cardEnabled && !rampexEnabled;
  const unavailable = availability === "unavailable";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link
        to="/angebote"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Alle SMS Nummern
      </Link>

      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <aside className="h-fit rounded-xl border border-border bg-card p-6 shadow-card">
          <p className="text-sm text-muted-foreground">Deine Auswahl</p>
          <h1 className="mt-1 flex items-center gap-3 text-3xl font-bold">
            <Flag code={offer.countryCode} className="h-7 w-[2.35rem]" />
            <span className="min-w-0">{countryLabel(offer.countryCode, offer.countryName)}</span>
          </h1>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Nummerntyp</dt>
              <dd className="font-medium">{numberTypeLabel(offer.numberType)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Laufzeit</dt>
              <dd className="font-medium">{durationLabel(offer.duration)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Verfügbarkeit</dt>
              <dd>
                {availability === "available" && <StatusBadge tone="good">Verfügbar</StatusBadge>}
                {availability === "unavailable" && (
                  <StatusBadge tone="bad">Gerade nicht verfügbar</StatusBadge>
                )}
                {availability === "unknown" && (
                  <StatusBadge tone="wait">Wird beim Kauf geprüft</StatusBadge>
                )}
              </dd>
            </div>
          </dl>
          <div className="mt-5 flex items-baseline justify-between border-t border-border pt-4">
            <span className="text-sm text-muted-foreground">Preis inkl. Steuern</span>
            <span className="font-display text-3xl font-semibold">
              {formatMoney(offer.priceCents, offer.currency)}
            </span>
          </div>
        </aside>

        <section className="rounded-xl border border-border bg-card p-6 shadow-card">
          {rampex ? (
            <div>
              <h2 className="text-xl font-semibold">Zahlung über Rampex</h2>
              <ol className="mt-4 space-y-5 text-sm">
                <li>
                  <p className="font-medium">1. Speichere deinen privaten Link</p>
                  <p className="mt-1 text-ink-soft">
                    Nur über diesen Link kommst du zu deiner Nummer und deinen SMS.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Link
                      to="/n/$token"
                      params={{ token: rampex.accessToken }}
                      target="_blank"
                      className="font-semibold underline"
                    >
                      Meinen privaten Link öffnen
                    </Link>
                    <CopyButton
                      variant="outline"
                      size="sm"
                      label="Privaten Link kopieren"
                      value={() => `${window.location.origin}/n/${rampex.accessToken}`}
                    >
                      Link kopieren
                    </CopyButton>
                  </div>
                </li>
                <li>
                  <p className="font-medium">2. Bezahle bei Rampex</p>
                  <p className="mt-1 text-ink-soft">
                    Die Zahlung öffnet sich in einem neuen Fenster. Sobald sie bestätigt ist,
                    erscheint deine Nummer unter deinem privaten Link.
                  </p>
                  <Button asChild size="lg" className="mt-3 w-full">
                    <a href={rampex.paymentUrl} target="_blank" rel="noopener noreferrer">
                      Jetzt bei Rampex bezahlen <ExternalLink />
                    </a>
                  </Button>
                </li>
              </ol>
            </div>
          ) : clientSecret ? (
            <div>
              <h2 className="text-xl font-semibold">Zahlung</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Nach der Zahlung kommst du direkt zu deinem privaten Link.
              </p>
              <div id="checkout" className="mt-4">
                <EmbeddedCheckoutProvider stripe={getStripe()} options={{ clientSecret }}>
                  <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
              </div>
            </div>
          ) : (
            <form className="space-y-5" noValidate onSubmit={handleSubmit}>
              <div>
                <h2 className="text-xl font-semibold">Deine Angaben</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  Du brauchst kein Konto. Die E-Mail-Adresse ist für deine Zahlungsbestätigung.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">E-Mail-Adresse</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  maxLength={255}
                  autoComplete="email"
                  ref={emailRef}
                  placeholder="du@beispiel.de"
                />
              </div>
              <div className="flex items-start gap-3 rounded-lg bg-secondary p-4">
                <input
                  id="rules"
                  type="checkbox"
                  ref={rulesRef}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <Label htmlFor="rules" className="text-sm font-normal leading-relaxed">
                  Ich habe die{" "}
                  <Link to="/regeln" target="_blank" className="font-semibold underline">
                    Nutzungsregeln
                  </Link>{" "}
                  gelesen und nutze die Nummer nicht für Betrug, Spam, Banken, Zahlungsdienste,
                  Krypto, Behörden oder Identitätsprüfungen.
                </Label>
              </div>
              {(formError ?? (checkout.isError ? checkout.error.message : null)) && (
                <p
                  role="alert"
                  className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {formError ?? checkout.error?.message}
                </p>
              )}
              <div className="space-y-3">
                {cardEnabled && (
                  <Button
                    type="submit"
                    name="method"
                    value="card"
                    size="lg"
                    className="w-full"
                    disabled={!interactive || unavailable || checkout.isPending}
                  >
                    {checkout.isPending && checkout.variables.method === "card" && (
                      <Loader2 className="animate-spin" />
                    )}
                    {rampexEnabled ? "Mit Karte bezahlen" : "Weiter zur Zahlung"}
                  </Button>
                )}
                {noPaymentMethod && (
                  <p role="status" className="rounded-md bg-secondary p-3 text-sm">
                    Die Bezahlung ist gerade nicht möglich. Bitte versuche es später noch einmal.
                  </p>
                )}
                {rampexEnabled && (
                  <>
                    <Button
                      type="submit"
                      name="method"
                      value="rampex"
                      size="lg"
                      variant={cardEnabled ? "outline" : "default"}
                      className="w-full"
                      disabled={!interactive || unavailable || checkout.isPending}
                    >
                      {checkout.isPending && checkout.variables.method === "rampex" && (
                        <Loader2 className="animate-spin" />
                      )}
                      Über Rampex bezahlen
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      Rampex öffnet eine eigene Zahlungsseite mit weiteren Zahlungsarten.
                      {cardEnvironment() === "sandbox" &&
                        " Achtung: Rampex kennt keinen Testmodus – diese Zahlung ist immer echt."}
                    </p>
                  </>
                )}
              </div>
              {unavailable && (
                <p className="text-sm text-muted-foreground">
                  Für dieses Angebot ist gerade keine Nummer frei. Bitte wähle ein anderes Angebot.
                </p>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
