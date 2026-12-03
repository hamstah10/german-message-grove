import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, ShoppingCart } from "lucide-react";
import { useState } from "react";

import { Flag } from "@/components/flag";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { buyOwnerNumberFn, getProviderPricing } from "@/lib/admin.functions";
import { countryLabel, formatProviderEur, formatUsd } from "@/lib/format";
import {
  DURATIONS,
  durationLabel,
  NUMBER_TYPES,
  numberTypeLabel,
  type Duration,
  type NumberType,
} from "@/lib/sms-rules";
import { useAdminAction } from "./use-admin-action";

const durations: readonly string[] = DURATIONS;
const numberTypes: readonly string[] = NUMBER_TYPES;

export function BuyTab({ balanceUsd, rate }: { balanceUsd: number | null; rate: number | null }) {
  const navigate = useNavigate();
  const loadPricing = useServerFn(getProviderPricing);
  const pricingQuery = useQuery({
    queryKey: ["admin", "pricing"],
    queryFn: () => loadPricing(),
    staleTime: 60_000,
  });
  const pricing = pricingQuery.data?.ok ? pricingQuery.data.pricing : [];

  const [countryCode, setCountryCode] = useState("");
  const [packageKey, setPackageKey] = useState("");
  // One id per opened confirmation: repeating the same click can never charge twice.
  const [actionId, setActionId] = useState<string | null>(null);

  const country = pricing.find((entry) => entry.country_code === countryCode);
  const packages = (country?.packages ?? []).filter(
    (entry) => durations.includes(entry.duration) && numberTypes.includes(entry.number_type),
  );
  const selected = packages.find(
    (entry) => `${entry.number_type}|${entry.duration}` === packageKey,
  );
  const tooExpensive = selected != null && balanceUsd != null && selected.price > balanceUsd;

  const buy = useAdminAction(useServerFn(buyOwnerNumberFn), {
    success: "Nummer gekauft",
    onDone: () => void navigate({ to: "/admin", search: { bereich: "nummern" } }),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Nummer kaufen</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kauft eine Nummer direkt für dich, ohne Bestellung im Shop. Bezahlt wird sofort aus deinem
          Guthaben bei Temp Number.
        </p>
      </div>

      {pricingQuery.isLoading && (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {pricingQuery.data && !pricingQuery.data.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          {pricingQuery.data.error}
        </p>
      )}

      {pricing.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="space-y-5">
            <section className="rounded-xl border border-border bg-card p-5 shadow-card">
              <h2 className="font-sans text-base font-semibold">1. Land</h2>
              <div
                role="group"
                aria-label="Land wählen"
                className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
              >
                {pricing.map((entry) => {
                  const active = entry.country_code === countryCode;
                  const from = Math.min(...entry.packages.map((pack) => pack.price));
                  return (
                    <button
                      key={entry.country_code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setCountryCode(entry.country_code);
                        setPackageKey("");
                      }}
                      className={
                        active
                          ? "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg border-2 border-primary bg-accent p-3 text-left"
                          : "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg border-2 border-border bg-card p-3 text-left hover:border-primary/40"
                      }
                    >
                      <Flag code={entry.country_code} className="h-5 w-7" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {countryLabel(entry.country_code, entry.country_name)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          ab {formatProviderEur(from, rate)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-card">
              <h2 className="font-sans text-base font-semibold">2. Tarif</h2>
              {!country ? (
                <p className="mt-2 text-sm text-muted-foreground">Wähle zuerst ein Land.</p>
              ) : (
                <div
                  role="group"
                  aria-label="Tarif wählen"
                  className="mt-3 grid gap-2 sm:grid-cols-2"
                >
                  {packages.map((entry) => {
                    const key = `${entry.number_type}|${entry.duration}`;
                    const active = key === packageKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPackageKey(key)}
                        className={
                          active
                            ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border-2 border-primary bg-accent p-3 text-left"
                            : "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border-2 border-border bg-card p-3 text-left hover:border-primary/40"
                        }
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold">
                            {durationLabel(entry.duration)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {numberTypeLabel(entry.number_type)}
                          </span>
                        </span>
                        <span className="font-semibold">
                          {formatProviderEur(entry.price, rate)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <aside className="rounded-xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-4">
            <h2 className="font-sans text-base font-semibold">Dein Kauf</h2>
            {country && selected ? (
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Land</dt>
                  <dd className="text-right font-medium">
                    {countryLabel(country.country_code, country.country_name)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Typ</dt>
                  <dd className="text-right font-medium">
                    {numberTypeLabel(selected.number_type)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Laufzeit</dt>
                  <dd className="text-right font-medium">{durationLabel(selected.duration)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-border pt-2 text-base">
                  <dt className="font-semibold">Preis</dt>
                  <dd className="font-bold">{formatProviderEur(selected.price, rate)}</dd>
                </div>
                {balanceUsd != null && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Guthaben danach</dt>
                    <dd className={tooExpensive ? "font-medium text-destructive" : "font-medium"}>
                      {formatProviderEur(balanceUsd - selected.price, rate)}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Wähle ein Land und einen Tarif.</p>
            )}
            {tooExpensive && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                Dein Guthaben reicht dafür nicht. Lade es zuerst bei Temp Number auf.
              </p>
            )}
            <Button
              className="mt-4 w-full"
              disabled={!selected || tooExpensive || buy.isPending}
              onClick={() => setActionId(crypto.randomUUID())}
            >
              {buy.isPending ? <Loader2 className="animate-spin" /> : <ShoppingCart />}
              Nummer kaufen
            </Button>
          </aside>
        </div>
      )}

      <AlertDialog open={actionId != null} onOpenChange={(open) => !open && setActionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nummer jetzt kaufen?</AlertDialogTitle>
            <AlertDialogDescription>
              {country && selected
                ? `${countryLabel(country.country_code, country.country_name)}, ${numberTypeLabel(selected.number_type)}, ${durationLabel(selected.duration)}: ${rate == null ? formatUsd(selected.price) : `${formatProviderEur(selected.price, rate)} (${formatUsd(selected.price)})`} werden sofort von deinem echten Guthaben bei Temp Number abgebucht.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!country || !selected || !actionId) return;
                buy.mutate({
                  data: {
                    countryCode: country.country_code,
                    numberType: selected.number_type as NumberType,
                    duration: selected.duration as Duration,
                    expectedPriceUsd: selected.price,
                    actionId,
                  },
                });
              }}
            >
              Kostenpflichtig kaufen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
