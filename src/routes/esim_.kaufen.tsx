import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { CopyButton } from "@/components/copy-button";
import { Flag } from "@/components/flag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createEsimCheckout } from "@/lib/esim.functions";
import { ESIM_REGION_NAMES, isEsimPlanId, volumeLabel } from "@/lib/esim-rules";
import { esimCatalogueQuery } from "@/lib/shop-queries";
import { formatMoney } from "@/lib/sms-rules";

const title = "eSIM buchen – smsFUX";
const description = "eSIM-Datenpaket von smsFUX buchen: ohne Kundenkonto, QR-Code direkt nach der Zahlung.";

export const Route = createFileRoute("/esim_/kaufen")({
  validateSearch: (search: Record<string, unknown>): { tarif?: string } =>
    isEsimPlanId(search["tarif"]) ? { tarif: search["tarif"] } : {},
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(esimCatalogueQuery),
  component: EsimCheckoutPage,
  errorComponent: CheckoutError,
  notFoundComponent: () => <Notice title="Seite nicht gefunden" text="Diese Seite gibt es nicht." />,
});

function Notice({ title: heading, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">{heading}</h1>
      <p className="mt-2 text-muted-foreground">{text}</p>
      <Link to="/esim" className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
        eSIM-Tarife ansehen
      </Link>
    </div>
  );
}

function CheckoutError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Der Tarif konnte nicht geladen werden</h1>
      <Button className="mt-6" onClick={() => { void router.invalidate(); reset(); }}>Erneut versuchen</Button>
    </div>
  );
}

function EsimCheckoutPage() {
  const { tarif } = Route.useSearch();
  const { data } = useSuspenseQuery(esimCatalogueQuery);
  const start = useServerFn(createEsimCheckout);
  // Read on submit, so text typed before the page became interactive is never lost.
  const emailRef = useRef<HTMLInputElement>(null);
  const rulesRef = useRef<HTMLInputElement>(null);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [formError, setFormError] = useState<string | null>(null);
  const [payment, setPayment] = useState<{ paymentUrl: string; accessToken: string } | null>(null);
  const plan = data.plans.find((entry) => entry.id === tarif);

  const checkout = useMutation({
    mutationFn: async (email: string) => {
      const result = await start({ data: { planId: plan?.id ?? "", email, acceptedRules: true } });
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: setPayment,
  });

  if (!plan) return <Notice title="Diesen Tarif gibt es nicht mehr" text="Bitte wähle deinen Tarif noch einmal aus." />;
  if (!data.bookable) return <Notice title="Die eSIM-Buchung ist noch nicht freigeschaltet" text="Du kannst dir die Tarife schon ansehen. Die Buchung startet in Kürze." />;

  const days = `${plan.days} ${plan.days === 1 ? "Tag" : "Tage"}`;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link to="/esim" search={{ ziel: plan.region, art: plan.gb === null ? "flat" : "paket", tarif: plan.id }} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-foreground">
        <ArrowLeft className="size-4" /> Zurück zur Tarifauswahl
      </Link>

      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <aside className="h-fit rounded-xl border border-border bg-card p-6 shadow-card">
          <p className="text-sm text-muted-foreground">Deine Auswahl</p>
          <h1 className="mt-1 flex items-center gap-3 text-3xl font-bold">
            <Flag code={plan.region} className="h-7 w-[2.35rem]" />
            <span className="min-w-0">eSIM {ESIM_REGION_NAMES[plan.region]}</span>
          </h1>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Datenvolumen</dt><dd className="font-medium">{volumeLabel(plan.gb)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Laufzeit</dt><dd className="font-medium">{days}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Lieferung</dt><dd className="font-medium">QR-Code per privatem Link</dd></div>
          </dl>
          <div className="mt-5 flex items-baseline justify-between border-t border-border pt-4">
            <span className="text-sm text-muted-foreground">Preis inkl. Steuern</span>
            <span className="font-display text-3xl font-semibold">{formatMoney(plan.priceCents, "eur")}</span>
          </div>
        </aside>

        <section className="rounded-xl border border-border bg-card p-6 shadow-card">
          {payment ? (
            <div>
              <h2 className="text-xl font-semibold">Zahlung über Rampex</h2>
              <ol className="mt-4 space-y-5 text-sm">
                <li>
                  <p className="font-medium">1. Speichere deinen privaten Link</p>
                  <p className="mt-1 text-ink-soft">Nur über diesen Link kommst du zu deiner eSIM und ihrem QR-Code.</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Link to="/e/$token" params={{ token: payment.accessToken }} target="_blank" className="font-semibold underline">
                      Meinen privaten Link öffnen
                    </Link>
                    <CopyButton variant="outline" size="sm" label="Privaten Link kopieren" value={() => `${window.location.origin}/e/${payment.accessToken}`}>
                      Link kopieren
                    </CopyButton>
                  </div>
                </li>
                <li>
                  <p className="font-medium">2. Bezahle bei Rampex</p>
                  <p className="mt-1 text-ink-soft">
                    Die Zahlung öffnet sich in einem neuen Fenster. Sobald sie bestätigt ist, erscheint deine eSIM unter deinem privaten Link.
                  </p>
                  <Button asChild size="lg" className="mt-3 w-full">
                    <a href={payment.paymentUrl} target="_blank" rel="noopener noreferrer">Jetzt bei Rampex bezahlen <ExternalLink /></a>
                  </Button>
                </li>
              </ol>
            </div>
          ) : (
            <form
              className="space-y-5"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const email = emailRef.current?.value.trim() ?? "";
                if (!rulesRef.current?.checked) { setFormError("Bitte bestätige zuerst die Nutzungsregeln."); return; }
                if (!z.string().email().max(255).safeParse(email).success) { setFormError("Bitte gib eine gültige E-Mail-Adresse ein."); return; }
                setFormError(null);
                checkout.mutate(email);
              }}
            >
              <div>
                <h2 className="text-xl font-semibold">Deine Angaben</h2>
                <p className="mt-1 text-sm text-ink-soft">Du brauchst kein Konto. Die E-Mail-Adresse ist für deine Zahlungsbestätigung.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">E-Mail-Adresse</Label>
                <Input id="email" type="email" required maxLength={255} autoComplete="email" ref={emailRef} placeholder="du@beispiel.de" />
              </div>
              <div className="flex items-start gap-3 rounded-lg bg-secondary p-4">
                <input id="rules" type="checkbox" ref={rulesRef} className="mt-1 size-4 shrink-0 accent-primary" />
                <Label htmlFor="rules" className="text-sm font-normal leading-relaxed">
                  Ich habe die{" "}
                  <Link to="/regeln" target="_blank" className="font-semibold underline">Nutzungsregeln</Link>{" "}
                  gelesen. Mein Gerät unterstützt eSIM und ist nicht an einen Anbieter gebunden.
                </Label>
              </div>
              {(formError ?? (checkout.isError ? checkout.error.message : null)) && (
                <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError ?? checkout.error?.message}</p>
              )}
              <Button type="submit" size="lg" className="w-full" disabled={!interactive || checkout.isPending}>
                {checkout.isPending && <Loader2 className="animate-spin" />}
                Über Rampex bezahlen
              </Button>
              <p className="text-xs text-muted-foreground">Rampex öffnet eine eigene Zahlungsseite. Die eSIM wird erst nach bestätigter Zahlung ausgegeben.</p>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
