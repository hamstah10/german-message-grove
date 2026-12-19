import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, ExternalLink, Globe, Loader2, LockKeyhole, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { CopyButton } from "@/components/copy-button";
import { Flag } from "@/components/flag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { countryLabel } from "@/lib/format";
import { createProxyCheckoutFn } from "@/lib/proxy.functions";
import { proxyTotalCents, type ProxyOffer } from "@/lib/proxy-shop";
import { formatMoney } from "@/lib/sms-rules";
import { cn } from "@/lib/utils";

function countryName(offer: ProxyOffer): string {
  return offer.countryCode
    ? countryLabel(offer.countryCode, offer.countryCode.toUpperCase())
    : "Weltweit";
}

/** Plan list and checkout for proxies. The chosen plan lives in the URL (`tarif`), the form is read on submit. */
export function ProxyBooking({
  offers,
  bookable,
  selected,
}: {
  offers: ProxyOffer[];
  bookable: boolean;
  selected: number | null;
}) {
  const start = useServerFn(createProxyCheckoutFn);
  const emailRef = useRef<HTMLInputElement>(null);
  const rulesRef = useRef<HTMLInputElement>(null);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const types = [...new Set(offers.map((offer) => offer.typeName))];
  const [type, setType] = useState<string>("all");
  const offer = offers.find((entry) => entry.productId === selected) ?? null;
  const [quantity, setQuantity] = useState(offer?.minQuantity ?? 1);
  useEffect(() => setQuantity(offer?.minQuantity ?? 1), [offer?.productId, offer?.minQuantity]);
  const [formError, setFormError] = useState<string | null>(null);
  const [payment, setPayment] = useState<{ paymentUrl: string; accessToken: string } | null>(null);

  const checkout = useMutation({
    mutationFn: async (email: string) => {
      const result = await start({
        data: { productId: offer?.productId ?? 0, quantity, email, acceptedRules: true },
      });
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: setPayment,
  });

  if (!bookable || offers.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
        <h2 className="text-2xl font-extrabold">Proxys buchen</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Gerade sind keine Proxys online buchbar. Schau bald wieder vorbei.
        </p>
      </div>
    );
  }

  const shown = offers
    .filter((entry) => type === "all" || entry.typeName === type)
    .sort(
      (a, b) =>
        a.typeName.localeCompare(b.typeName) ||
        countryName(a).localeCompare(countryName(b), "de") ||
        a.priceCents - b.priceCents,
    );
  const total = offer ? proxyTotalCents(offer, quantity) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
        <h2 className="text-2xl font-extrabold">1. Tarif wählen</h2>
        {types.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Proxy-Art">
            {["all", ...types].map((entry) => (
              <Button
                key={entry}
                type="button"
                size="sm"
                variant={type === entry ? "default" : "outline"}
                onClick={() => setType(entry)}
              >
                {entry === "all" ? "Alle" : entry}
              </Button>
            ))}
          </div>
        )}
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {shown.map((entry) => {
            const active = entry.productId === offer?.productId;
            return (
              <li key={entry.productId}>
                <Link
                  to="/proxy"
                  search={{ tarif: entry.productId }}
                  hash="buchen"
                  replace
                  resetScroll={false}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    setPayment(null);
                    setFormError(null);
                    checkout.reset();
                  }}
                  className={cn(
                    "flex h-full flex-col rounded-xl border-2 p-4 transition-colors",
                    active
                      ? "border-primary bg-accent"
                      : "border-border bg-background hover:border-primary/40 hover:bg-secondary",
                  )}
                >
                  <span className="flex items-center gap-2 font-bold">
                    {entry.countryCode ? (
                      <Flag code={entry.countryCode} />
                    ) : (
                      <Globe className="size-4 text-primary" aria-hidden="true" />
                    )}
                    {countryName(entry)}
                  </span>
                  <span className="mt-1 text-sm text-ink-soft">
                    {entry.typeName}
                    {entry.trafficGb ? ` · ${entry.trafficGb} GB` : ""}
                    {entry.periodDays ? ` · ${entry.periodDays} Tage` : ""}
                  </span>
                  {entry.carrier && (
                    <span className="text-xs text-muted-foreground">{entry.carrier}</span>
                  )}
                  <span className="mt-2 font-semibold text-primary">
                    {formatMoney(entry.priceCents, "eur")} {entry.perIp ? "pro Proxy" : "pro Paket"}
                    {entry.minQuantity > 1 && (
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        ab {entry.minQuantity} Stück
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="h-fit rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6 lg:sticky lg:top-20">
        <h2 className="text-2xl font-extrabold">2. Bestellen</h2>
        {!offer && <p className="mt-3 text-sm text-ink-soft">Wähle links einen Tarif.</p>}
        {offer && payment && (
          <div className="mt-4 space-y-4 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <Check className="size-5 text-primary" aria-hidden="true" /> Bestellung vorbereitet
            </p>
            <div className="rounded-xl border border-primary/30 bg-accent/60 p-4">
              <p className="font-bold">1. Privaten Link sichern</p>
              <p className="mt-1 text-ink-soft">
                Nur über diesen Link siehst du später deine Proxy-Zugänge.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  to="/p/$token"
                  params={{ token: payment.accessToken }}
                  target="_blank"
                  className="font-semibold underline"
                >
                  Link öffnen
                </Link>
                <CopyButton
                  variant="outline"
                  size="sm"
                  label="Privaten Link kopieren"
                  value={() => `${window.location.origin}/p/${payment.accessToken}`}
                >
                  Link kopieren
                </CopyButton>
              </div>
            </div>
            <div>
              <p className="font-bold">2. Bezahlen</p>
              <Button asChild size="lg" className="mt-2 w-full">
                <a href={payment.paymentUrl} target="_blank" rel="noopener noreferrer">
                  Jetzt {formatMoney(total, "eur")} bezahlen <ExternalLink aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
        )}
        {offer && !payment && (
          <form
            noValidate
            className="mt-4 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const email = emailRef.current?.value.trim() ?? "";
              if (!z.string().email().max(255).safeParse(email).success) {
                setFormError("Bitte gib eine gültige E-Mail-Adresse ein.");
                emailRef.current?.focus();
                return;
              }
              if (!rulesRef.current?.checked) {
                setFormError("Bitte bestätige zuerst die Nutzungsregeln.");
                rulesRef.current?.focus();
                return;
              }
              setFormError(null);
              checkout.mutate(email);
            }}
          >
            <p className="text-sm">
              <span className="font-semibold">{countryName(offer)}</span> · {offer.typeName}
              {offer.trafficGb ? ` · ${offer.trafficGb} GB` : ""}
              {offer.periodDays ? ` · ${offer.periodDays} Tage` : ""}
            </p>
            {offer.perIp && (
              <div className="space-y-2">
                <Label htmlFor="proxy-quantity">Anzahl Proxys</Label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Weniger"
                    disabled={quantity <= offer.minQuantity}
                    onClick={() => setQuantity((value) => Math.max(offer.minQuantity, value - 1))}
                  >
                    <Minus />
                  </Button>
                  <Input
                    id="proxy-quantity"
                    inputMode="numeric"
                    className="w-20 text-center"
                    value={quantity}
                    onChange={(event) => {
                      const next = Number.parseInt(event.target.value, 10);
                      if (Number.isFinite(next))
                        setQuantity(Math.min(offer.maxQuantity, Math.max(offer.minQuantity, next)));
                    }}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Mehr"
                    disabled={quantity >= offer.maxQuantity}
                    onClick={() => setQuantity((value) => Math.min(offer.maxQuantity, value + 1))}
                  >
                    <Plus />
                  </Button>
                </div>
                {offer.minQuantity > 1 && (
                  <p className="text-xs text-muted-foreground">
                    Mindestens {offer.minQuantity} Stück.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="proxy-email">Deine E-Mail-Adresse</Label>
              <Input
                id="proxy-email"
                type="email"
                required
                maxLength={255}
                autoComplete="email"
                ref={emailRef}
                placeholder="du@beispiel.de"
              />
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-secondary p-3">
              <input
                id="proxy-rules"
                type="checkbox"
                ref={rulesRef}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <Label htmlFor="proxy-rules" className="text-sm font-normal leading-relaxed">
                Ich habe die{" "}
                <Link to="/regeln" target="_blank" className="font-semibold underline">
                  Nutzungsregeln
                </Link>{" "}
                gelesen und nutze die Proxys nur rechtmäßig.
              </Label>
            </div>
            <div className="flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-sm font-semibold">Gesamt</span>
              <span className="font-display text-3xl font-extrabold text-primary">
                {formatMoney(total, "eur")}
              </span>
            </div>
            {(formError ?? (checkout.isError ? checkout.error.message : null)) && (
              <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {formError ?? checkout.error?.message}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={!interactive || checkout.isPending}
            >
              {checkout.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <LockKeyhole aria-hidden="true" />
              )}
              {checkout.isPending ? "Zahlung wird vorbereitet …" : "Weiter zur Zahlung"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Kein Abo. Die Proxys werden erst nach bestätigter Zahlung eingerichtet.
            </p>
          </form>
        )}
      </aside>
    </div>
  );
}
