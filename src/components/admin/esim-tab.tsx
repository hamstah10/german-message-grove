import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronsUpDown, Globe, Loader2, RotateCcw } from "lucide-react";
import { useState } from "react";

import { Flag } from "@/components/flag";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminEsim, AdminEsimPlan, AdminFirstyPlan } from "@/lib/esim-admin.server";
import { getAdminEsim, orderFirstyEsimFn, setEsimPlanHiddenFn, setEsimPlanPriceFn } from "@/lib/esim.functions";
import type { EsimVariant, ProviderId } from "@/lib/esim-providers/types";
import { ESIM_MARKUP_PERCENT, ESIM_REGION_NAMES, ESIM_REGIONS, FIRSTY_SANDBOX_PLAN_ID, volumeLabel, type EsimRegion, type FirstyPlan } from "@/lib/esim-rules";
import { countryLabel } from "@/lib/format";
import { formatMoney, offerMargin, parsePriceToCents } from "@/lib/sms-rules";

import { ProviderBadge, SandboxWarning, VariantSelect } from "./provider-badge";
import { useAdminAction } from "./use-admin-action";

/** The owner's eSIM area for one provider: connection state, every tariff with cost, sale price, margin and shop visibility. */
export function EsimTab({ provider }: { provider: ProviderId }) {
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

  if (provider === "firsty") {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold sm:text-3xl">Firsty-Tarife</h1>
        {query.isLoading && (
          <div className="flex justify-center py-16">
            <Loader2 className="size-6 animate-spin text-ink-soft" />
          </div>
        )}
        {query.isError && (
          <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
            Die Firsty-Tarife konnten nicht geladen werden. Bitte aktualisiere die Seite.
          </p>
        )}
        {data && <FirstySection firsty={data.firsty} />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Legacy-Tarife</h1>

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
                      <TableHead>Provider</TableHead>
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
      <TableCell data-label="Provider"><ProviderBadge provider={plan.provider} /></TableCell>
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

/** Country picker with flags for the Firsty catalogue; "xx" collects plans that cover several countries. */
function CountryFilter({ plans, value, onChange }: { plans: AdminFirstyPlan[]; value: string; onChange: (country: string) => void }) {
  const [open, setOpen] = useState(false);
  const counts = new Map<string, number>();
  for (const plan of plans) counts.set(plan.country, (counts.get(plan.country) ?? 0) + 1);
  const countries = [...counts.entries()]
    .filter(([code]) => code !== "xx" && /^[a-z]{2}$/.test(code))
    .map(([code, count]) => ({ code, count, name: countryLabel(code, code.toUpperCase()) }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const multi = counts.get("xx") ?? 0;
  const label = value === "all" ? "Alle Länder" : value === "xx" ? "Mehrere Länder" : countryLabel(value, value.toUpperCase());
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} className="h-9 min-w-56 justify-between gap-2">
          <span className="inline-flex items-center gap-2 truncate">
            {value === "all" || value === "xx" ? <Globe className="size-4 text-muted-foreground" aria-hidden="true" /> : <Flag code={value} />}
            {label}
          </span>
          <ChevronsUpDown className="size-4 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Land suchen" />
          <CommandList className="max-h-80">
            <CommandEmpty>Kein Land gefunden.</CommandEmpty>
            <CommandGroup>
              <CommandItem value="alle länder" onSelect={() => pick("all")}>
                <Globe className="size-4 text-muted-foreground" aria-hidden="true" /> Alle Länder
                <span className="ml-auto text-xs text-muted-foreground">{plans.length}</span>
              </CommandItem>
              {multi > 0 && (
                <CommandItem value="mehrere länder regionen" onSelect={() => pick("xx")}>
                  <Globe className="size-4 text-muted-foreground" aria-hidden="true" /> Mehrere Länder
                  <span className="ml-auto text-xs text-muted-foreground">{multi}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandGroup heading="Länder">
              {countries.map((entry) => (
                <CommandItem key={entry.code} value={`${entry.name} ${entry.code}`} onSelect={() => pick(entry.code)}>
                  <Flag code={entry.code} /> {entry.name}
                  {value === entry.code && <Check className="size-4" aria-hidden="true" />}
                  <span className="ml-auto text-xs text-muted-foreground">{entry.count}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The owner's own sale price for one Firsty plan; Firsty's price list (API v3) names no purchase price. */
function FirstyPrice({ plan, saving, onPrice }: { plan: AdminFirstyPlan; saving: boolean; onPrice: (priceCents: number | null) => void }) {
  const [price, setPrice] = useState(plan.ownPriceCents == null ? "" : euros(plan.ownPriceCents));
  const cents = price.trim() === "" ? null : parsePriceToCents(price);
  const changed = price.trim() !== "" && cents != null && cents !== plan.ownPriceCents;
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && cents != null) onPrice(cents);
      }}
    >
      <Input
        aria-label={`Verkaufspreis ${plan.name}`}
        inputMode="decimal"
        placeholder="Preis"
        className="h-8 w-24"
        value={price}
        onChange={(event) => setPrice(event.target.value)}
        aria-invalid={price.trim() !== "" && cents == null}
      />
      <Button type="submit" size="icon" variant={changed ? "default" : "ghost"} className="size-8" aria-label={`Preis speichern ${plan.name}`} disabled={!changed || saving}>
        <Check />
      </Button>
      {plan.ownPriceCents != null && (
        <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Preis entfernen ${plan.name}`} title="Eigenen Preis entfernen" disabled={saving} onClick={() => onPrice(null)}>
          <RotateCcw />
        </Button>
      )}
    </form>
  );
}

/** Rows shown at once; Firsty's catalogue has thousands of plans. */
const FIRSTY_SHOWN_PLANS = 200;

/** The second provider's catalogue for the owner, with the order dialog. Nothing here is shown in the shop. */
function FirstySection({ firsty }: { firsty: AdminEsim["firsty"] }) {
  const [order, setOrder] = useState<FirstyPlan | null>(null);
  const [variant, setVariant] = useState<EsimVariant>("sandbox");
  const place = useAdminAction(useServerFn(orderFirstyEsimFn), { success: "Firsty-eSIM bestellt", onDone: () => setOrder(null) });
  const queryClient = useQueryClient();
  const onSaved = () => void queryClient.invalidateQueries({ queryKey: ["esim-catalogue"] });
  const setPrice = useAdminAction(useServerFn(setEsimPlanPriceFn), { success: "Preis gespeichert", onDone: onSaved });
  const setHidden = useAdminAction(useServerFn(setEsimPlanHiddenFn), { success: "Tarif geändert", onDone: onSaved });
  const sandboxOnly = firsty.demo || !firsty.liveAllowed;
  const [filter, setFilter] = useState("");
  const [country, setCountry] = useState<string>("all");
  const needle = filter.trim().toLowerCase();
  const matching = firsty.plans
    .filter((plan) => country === "all" || plan.country === country)
    .filter((plan) => !needle || `${plan.name} ${plan.id} ${plan.coverage ?? ""}`.toLowerCase().includes(needle));
  const shownPlans = matching.slice(0, FIRSTY_SHOWN_PLANS);

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="firsty-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="firsty-heading" className="text-xl font-semibold">Tarife</h2>
        <ProviderBadge provider="firsty" variant={firsty.liveAllowed ? null : "sandbox"} />
      </div>
      {sandboxOnly && <SandboxWarning className="mt-3" />}
      {firsty.demo && <p className="mt-3 text-sm text-muted-foreground">Firsty ist noch nicht verbunden: Du siehst nur den Sandbox-Tarif als Beispiel, eine Bestellung ist noch nicht möglich.</p>}
      {firsty.unavailable && <p role="alert" className="mt-3 text-sm text-destructive">Die Tarifliste von Firsty konnte nicht geladen werden.</p>}
      {!firsty.unavailable && firsty.plans.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Firsty meldet keine Tarife.</p>}
      {firsty.plans.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <CountryFilter plans={firsty.plans} value={country} onChange={setCountry} />
          <Input
            aria-label="Tarife suchen"
            placeholder="Suchen, z. B. DE 10GB oder Tarif-ID"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="max-w-sm"
          />
          <p className="text-sm text-muted-foreground">
            {matching.length > FIRSTY_SHOWN_PLANS
              ? `${FIRSTY_SHOWN_PLANS} von ${matching.length} Tarifen angezeigt, grenze die Suche ein.`
              : `${matching.length} von ${firsty.plans.length} Tarifen`}
          </p>
        </div>
      )}
      {firsty.plans.length > 0 && (
        <div className="stack-table-wrap mt-3 overflow-x-auto">
          <Table className="stack-table">
            <TableHeader>
              <TableRow>
                <TableHead>Tarif</TableHead><TableHead>Gebiet</TableHead><TableHead>Datenvolumen</TableHead><TableHead>Laufzeit</TableHead>
                <TableHead>Einkauf</TableHead><TableHead>Verkauf in €</TableHead><TableHead>Im Shop</TableHead><TableHead className="text-right">Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shownPlans.map((plan) => (
                <TableRow key={plan.id} className={plan.hidden ? "opacity-70" : undefined}>
                  <TableCell data-label="Tarif" className="font-medium">
                    {plan.name}
                    <span className="block break-all font-mono text-xs font-normal text-muted-foreground">{plan.id}</span>
                    {plan.id === FIRSTY_SANDBOX_PLAN_ID && <ProviderBadge provider="firsty" variant="sandbox" />}
                  </TableCell>
                  <TableCell data-label="Gebiet">
                    <span className="inline-flex items-center gap-2">
                      {/^[a-z]{2}$/.test(plan.country) && plan.country !== "xx" ? <Flag code={plan.country} /> : <Globe className="size-4 text-muted-foreground" aria-hidden="true" />}
                      {plan.country === "xx" ? plan.coverage ?? "Mehrere Länder" : countryLabel(plan.country, plan.coverage ?? plan.country.toUpperCase())}
                    </span>
                  </TableCell>
                  <TableCell data-label="Datenvolumen">{plan.gb === null ? "–" : volumeLabel(plan.gb)}</TableCell>
                  <TableCell data-label="Laufzeit">{plan.days === null ? "–" : `${plan.days} Tage`}</TableCell>
                  <TableCell data-label="Einkauf">{plan.costCents === null ? "–" : `${(plan.costCents / 100).toFixed(2).replace(".", ",")} ${plan.currency ?? ""}`}</TableCell>
                  <TableCell data-label="Verkauf in €">
                    <FirstyPrice key={`${plan.id}-${plan.ownPriceCents ?? "n"}`} plan={plan} saving={setPrice.isPending} onPrice={(priceCents) => setPrice.mutate({ data: { planId: plan.id, priceCents } })} />
                  </TableCell>
                  <TableCell data-label="Im Shop">
                    <Switch
                      checked={!plan.hidden}
                      disabled={!plan.shopable || plan.ownPriceCents == null || setHidden.isPending}
                      title={!plan.shopable ? "Der Shop verkauft nur Tarife für Deutschland oder Europa." : plan.ownPriceCents == null ? "Lege zuerst deinen Verkaufspreis fest." : undefined}
                      aria-label={`${plan.name} im Shop anzeigen`}
                      onCheckedChange={(on) => setHidden.mutate({ data: { planId: plan.id, hidden: !on } })}
                    />
                  </TableCell>
                  <TableCell className="stack-actions">
                    <div className="flex justify-end">
                      <Button size="sm" variant="outline" disabled={firsty.demo || place.isPending} onClick={() => { setVariant("sandbox"); setOrder(plan); }}>eSIM bestellen</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={order !== null} onOpenChange={(open) => !open && setOrder(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>eSIM bei Firsty bestellen?</AlertDialogTitle>
            <AlertDialogDescription>
              Für {order ? `„${order.name}“ (${order.id})` : "diesen Tarif"} wird eine eSIM angelegt und das Paket gebucht. Das ist kein Shop-Verkauf; die eSIM erscheint danach im Partnerkonto.
              {variant === "travel_ota" ? " travel_ota ist eine echte eSIM und belastet dein Firsty-Guthaben." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3">
            <VariantSelect id="firsty-order-variant" value={variant} onChange={setVariant} liveAllowed={firsty.liveAllowed} />
            {variant === "sandbox" && <SandboxWarning />}
            {variant === "sandbox" && order && order.id !== FIRSTY_SANDBOX_PLAN_ID && <p role="alert" className="text-sm text-destructive">Eine Sandbox-eSIM nimmt nur den Tarif {FIRSTY_SANDBOX_PLAN_ID} an.</p>}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              disabled={place.isPending || (variant === "sandbox" && order?.id !== FIRSTY_SANDBOX_PLAN_ID)}
              onClick={(event) => { event.preventDefault(); if (order) place.mutate({ data: { planId: order.id, variant, confirmOrder: true } }); }}
            >
              eSIM bestellen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
