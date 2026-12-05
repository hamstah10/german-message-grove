import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Globe2, RotateCcw } from "lucide-react";
import { Flag } from "@/components/flag";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ESIM_REGION_NAMES, ESIM_REGIONS, filterEsimPlans, volumeLabel, type EsimFilters, type EsimPlan, type EsimRegion } from "@/lib/esim-rules";
import { formatMoney } from "@/lib/sms-rules";

const INITIAL_FILTERS: EsimFilters = { region: "all", volume: "all", days: "all" };
const PAGE_SIZE = 12;

function RegionFlag({ region }: { region: EsimRegion }) {
  return region === "eu"
    ? <Globe2 className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    : <Flag code={region} className="h-5 w-7" />;
}

const dayLabel = (days: number) => `${days} ${days === 1 ? "Tag" : "Tage"}`;

export function EsimComparison({ plans, demo }: { plans: EsimPlan[]; demo: boolean }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(0);
  const regions = ESIM_REGIONS.filter((region) => plans.some((plan) => plan.region === region));
  const volumes = [...new Set(plans.flatMap((plan) => plan.gb === null ? [] : [plan.gb]))].sort((a, b) => a - b);
  const durations = [...new Set(plans.map((plan) => plan.days))].sort((a, b) => a - b);
  const results = useMemo(() => filterEsimPlans(plans, filters), [plans, filters]);
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const visible = results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const setFilter = (key: keyof EsimFilters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(0);
  };
  const reset = () => { setFilters(INITIAL_FILTERS); setPage(0); };

  return (
    <section id="tarife" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6" aria-labelledby="esim-comparison-title">
      <div className="mb-6">
        <h2 id="esim-comparison-title" className="font-display text-2xl font-bold">Finde dein Datenpaket</h2>
        <p className="mt-2 text-sm text-ink-soft">Deutschland und Europa · feste Datenpakete und unbegrenzte Tarife</p>
      </div>

      {demo && (
        <p role="note" className="mb-6 rounded-md border border-border bg-secondary/60 px-4 py-3 text-sm text-ink-soft">
          <strong className="font-semibold text-foreground">Vorschau:</strong> Tarife und Preise sind Beispielwerte. Die endgültigen Preise folgen zum Start der Buchung.
        </p>
      )}

      <div className="grid gap-4 border-y border-border py-5 sm:grid-cols-3">
        <div className="space-y-2">
          <label htmlFor="esim-region" className="text-sm font-medium">Reiseziel</label>
          <Select value={filters.region} onValueChange={(value) => setFilter("region", value)}>
            <SelectTrigger id="esim-region" className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Reiseziele</SelectItem>
              {regions.map((region) => <SelectItem key={region} value={region}><span className="flex items-center gap-2"><RegionFlag region={region} />{ESIM_REGION_NAMES[region]}</span></SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label htmlFor="esim-volume" className="text-sm font-medium">Datenvolumen</label>
          <Select value={filters.volume} onValueChange={(value) => setFilter("volume", value)}>
            <SelectTrigger id="esim-volume" className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Datenvolumen</SelectItem>
              {volumes.map((gb) => <SelectItem key={gb} value={String(gb)}>{volumeLabel(gb)}</SelectItem>)}
              {plans.some((plan) => plan.gb === null) && <SelectItem value="unlimited">Unbegrenzt</SelectItem>}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label htmlFor="esim-days" className="text-sm font-medium">Laufzeit</label>
          <Select value={filters.days} onValueChange={(value) => setFilter("days", value)}>
            <SelectTrigger id="esim-days" className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Laufzeiten</SelectItem>
              {durations.map((days) => <SelectItem key={days} value={String(days)}>{dayLabel(days)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3">
        <p role="status" className="text-sm text-ink-soft">{results.length} Tarife</p>
        <Button variant="ghost" size="sm" onClick={reset}><RotateCcw aria-hidden="true" />Filter zurücksetzen</Button>
      </div>

      {visible.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((plan) => (
            <article key={plan.id} className="flex flex-col rounded-lg border border-border bg-card p-5">
              <h3 className="flex items-center gap-3 font-semibold"><RegionFlag region={plan.region} /><span>{ESIM_REGION_NAMES[plan.region]}</span></h3>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
                <div><dt className="text-xs text-muted-foreground">Datenvolumen</dt><dd className="mt-1 font-display text-xl font-bold text-primary">{volumeLabel(plan.gb)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Laufzeit</dt><dd className="mt-1 font-display text-xl font-bold">{dayLabel(plan.days)}</dd></div>
              </dl>
              <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-border pt-4">
                <p className="font-display text-2xl font-bold tabular-nums">{formatMoney(plan.priceCents, "eur")}</p>
                <Button disabled size="sm">Bald buchbar</Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="border-y border-border py-10 text-center">
          <h3 className="font-semibold">Keine passenden Tarife gefunden</h3>
          <p className="mt-2 text-sm text-ink-soft">{plans.length === 0 ? "Die Tarife können gerade nicht geladen werden. Bitte versuche es später noch einmal." : "Für diese Auswahl gibt es kein Paket."}</p>
          {plans.length > 0 && <Button className="mt-4" variant="outline" onClick={reset}>Alle Tarife anzeigen</Button>}
        </div>
      )}

      {pageCount > 1 && <nav aria-label="Tarifseiten" className="mt-6 flex items-center justify-center gap-4">
        <Button variant="outline" size="icon" aria-label="Vorherige Tarifseite" disabled={page === 0} onClick={() => setPage((value) => value - 1)}><ArrowLeft /></Button>
        <span className="text-sm tabular-nums">Seite {page + 1} von {pageCount}</span>
        <Button variant="outline" size="icon" aria-label="Nächste Tarifseite" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => value + 1)}><ArrowRight /></Button>
      </nav>}
      <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
        Preise inkl. gesetzlicher Umsatzsteuer, soweit sie anfällt. Bei unbegrenzten Tarifen können
        Fair-Use- und Geschwindigkeitsregeln gelten.
      </p>
    </section>
  );
}
