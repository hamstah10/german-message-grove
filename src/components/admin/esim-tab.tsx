import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { useState } from "react";

import { Flag } from "@/components/flag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminEsimPlan } from "@/lib/esim-admin.server";
import { getAdminEsim, setEsimPlanHiddenFn, setEsimPlanPriceFn } from "@/lib/esim.functions";
import { ESIM_MARKUP_PERCENT, ESIM_REGION_NAMES, ESIM_REGIONS, volumeLabel, type EsimRegion } from "@/lib/esim-rules";
import { formatMoney, offerMargin, parsePriceToCents } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

/** The owner's eSIM area: connection state, every tariff with cost, sale price, margin and shop visibility. */
export function EsimTab() {
  const queryClient = useQueryClient();
  const load = useServerFn(getAdminEsim);
  const query = useQuery({ queryKey: ["admin", "esim"], queryFn: () => load() });
  const [region, setRegion] = useState<EsimRegion>("de");

  // The shop page keeps its own copy of the catalogue; drop it so a change shows there at once.
  const onDone = () => void queryClient.invalidateQueries({ queryKey: ["esim-catalogue"] });
  const setPrice = useAdminAction(useServerFn(setEsimPlanPriceFn), { success: "Preis gespeichert", onDone });
  const setHidden = useAdminAction(useServerFn(setEsimPlanHiddenFn), { success: "Tarif geändert", onDone });

  const data = query.data;
  const plans = data?.plans ?? [];
  const shown = plans
    .filter((plan) => plan.region === region)
    .sort((a, b) => (a.gb === null ? 1 : 0) - (b.gb === null ? 1 : 0) || (a.gb ?? 0) - (b.gb ?? 0) || a.days - b.days);
  const visible = plans.filter((plan) => !plan.hidden);
  const ownPrices = plans.filter((plan) => plan.ownPriceCents != null).length;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">eSIM</h1>

      {query.isLoading && (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {(query.isError || data?.unavailable) && (
        <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die eSIM-Tarife konnten nicht geladen werden. Bitte aktualisiere die Seite.
        </p>
      )}

      {data && !data.unavailable && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Anbindung"
              value={data.demo ? "Beispieldaten" : "Live"}
              hint={data.demo ? "Zugangsschlüssel fehlt noch" : "Tarife kommen vom Partner"}
              tone={data.demo ? "warn" : "ok"}
            />
            <Stat label="Tarife" value={String(plans.length)} hint="Deutschland und Europa" />
            <Stat label="Im Shop sichtbar" value={String(visible.length)} hint={`${plans.length - visible.length} ausgeblendet`} />
            <Stat label="Eigene Preise" value={String(ownPrices)} hint={`sonst Einkauf + ${ESIM_MARKUP_PERCENT} %`} />
          </div>

          {data.demo && (
            <p className="rounded-lg border border-highlight/40 bg-highlight/10 p-4 text-sm">
              Solange der Zugangsschlüssel deines eSIM-Partners fehlt, siehst du Beispieltarife. Preise und
              Sichtbarkeit, die du jetzt einstellst, gelten nur für diese Beispiele und werden nicht auf die
              echten Tarife übertragen. Buchungen sind im Shop noch nicht möglich.
            </p>
          )}

          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Tarife</h2>
              <div className="inline-flex gap-1 rounded-lg bg-secondary p-1" role="group" aria-label="Reiseziel">
                {ESIM_REGIONS.map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    aria-pressed={entry === region}
                    onClick={() => setRegion(entry)}
                    className={
                      entry === region
                        ? "inline-flex items-center gap-2 rounded-md bg-card px-3 py-1.5 text-sm font-semibold text-primary shadow-xs"
                        : "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-ink-soft hover:text-foreground"
                    }
                  >
                    <Flag code={entry} /> {ESIM_REGION_NAMES[entry]}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              Ändere einen Verkaufspreis direkt in der Zeile und bestätige mit dem Haken. Ohne eigenen Preis gilt
              der Einkaufspreis plus {ESIM_MARKUP_PERCENT} %, aufgerundet auf volle Euro.
            </p>
            {shown.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Für dieses Reiseziel gibt es keine Tarife.</p>
            ) : (
              <div className="stack-table-wrap mt-3 overflow-x-auto">
                <Table className="stack-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Datenvolumen</TableHead>
                      <TableHead>Laufzeit</TableHead>
                      <TableHead>Einkauf</TableHead>
                      <TableHead>Verkauf in €</TableHead>
                      <TableHead>Marge</TableHead>
                      <TableHead>Im Shop</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((plan) => (
                      <PlanRow
                        key={`${plan.id}-${plan.ownPriceCents ?? "s"}`}
                        plan={plan}
                        saving={setPrice.isPending}
                        onPrice={(priceCents) => setPrice.mutate({ data: { planId: plan.id, priceCents } })}
                        onHidden={(hidden) => setHidden.mutate({ data: { planId: plan.id, hidden } })}
                      />
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2 className="text-xl font-semibold">Verkaufte eSIMs</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Noch keine. Sobald eSIMs im Shop buchbar sind, erscheinen hier die Bestellungen mit QR-Code und
              Datenverbrauch.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 flex items-center gap-2 text-2xl font-bold">
        {tone && <span className={`size-2 rounded-full ${tone === "ok" ? "bg-signal" : "bg-highlight"}`} aria-hidden="true" />}
        {value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function euros(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");
}

function PlanRow({
  plan,
  saving,
  onPrice,
  onHidden,
}: {
  plan: AdminEsimPlan;
  saving: boolean;
  onPrice: (priceCents: number | null) => void;
  onHidden: (hidden: boolean) => void;
}) {
  const current = plan.ownPriceCents ?? plan.standardPriceCents;
  const [price, setPrice] = useState(euros(current));
  const cents = parsePriceToCents(price);
  const changed = cents != null && cents !== current;
  const margin = offerMargin(plan.costCents / 100, cents ?? current);
  const name = `${ESIM_REGION_NAMES[plan.region]} ${volumeLabel(plan.gb)} ${plan.days} Tage`;

  return (
    <TableRow className={plan.hidden ? "opacity-60" : undefined}>
      <TableCell data-label="Datenvolumen" className="font-medium">{volumeLabel(plan.gb)}</TableCell>
      <TableCell data-label="Laufzeit">{plan.days === 1 ? "1 Tag" : `${plan.days} Tage`}</TableCell>
      <TableCell data-label="Einkauf">{formatMoney(plan.costCents, "eur")}</TableCell>
      <TableCell data-label="Verkauf in €">
        <form
          className="flex items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            // Typing the standard price back in removes the owner's own price.
            if (changed && cents != null) onPrice(cents === plan.standardPriceCents ? null : cents);
          }}
        >
          <Input
            aria-label={`Verkaufspreis ${name}`}
            inputMode="decimal"
            className="h-8 w-24"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            aria-invalid={cents == null}
          />
          <Button
            type="submit"
            size="icon"
            variant={changed ? "default" : "ghost"}
            className="size-8"
            aria-label={`Preis speichern ${name}`}
            disabled={!changed || saving}
          >
            <Check />
          </Button>
          {plan.ownPriceCents != null && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label={`Standardpreis ${formatMoney(plan.standardPriceCents, "eur")} für ${name}`}
              title={`Zurück zum Standardpreis ${formatMoney(plan.standardPriceCents, "eur")}`}
              disabled={saving}
              onClick={() => onPrice(null)}
            >
              <RotateCcw />
            </Button>
          )}
        </form>
      </TableCell>
      <TableCell data-label="Marge" className="whitespace-nowrap">
        <span className={margin.marginCents < 0 ? "font-medium text-destructive" : "font-medium"}>
          {formatMoney(margin.marginCents, "eur")}
        </span>{" "}
        <span className="text-xs text-muted-foreground">{margin.percent} %</span>
      </TableCell>
      <TableCell data-label="Im Shop">
        <Switch checked={!plan.hidden} aria-label={`${name} im Shop anzeigen`} onCheckedChange={(on) => onHidden(!on)} />
      </TableCell>
    </TableRow>
  );
}
