import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Globe2, RotateCcw, Search } from "lucide-react";
import { Flag } from "@/components/flag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { filterYesimPlans, yesimCountryName, type YesimCountry, type YesimFilters } from "@/lib/yesim-catalogue";

const INITIAL_FILTERS: YesimFilters = { search: "", country: "all", volume: "all", days: "all" };
const PAGE_SIZE = 12;

function CountryFlag({ code }: { code: string }) {
  return code === "an" || code === "nn"
    ? <Globe2 className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    : <Flag code={code} className="h-5 w-7" />;
}

export function YesimComparison({ countries, checkedAt }: { countries: YesimCountry[]; checkedAt: string }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(0);
  const sortedCountries = useMemo(() => [...countries].sort((a, b) => yesimCountryName(a).localeCompare(yesimCountryName(b), "de")), [countries]);
  const allPlans = countries.flatMap((country) => country.plans);
  const volumes = [...new Set(allPlans.flatMap((plan) => plan.gb === null ? [] : [plan.gb]))].sort((a, b) => a - b);
  const durations = [...new Set(allPlans.map((plan) => plan.days))].sort((a, b) => a - b);
  const results = useMemo(() => filterYesimPlans(countries, filters), [countries, filters]);
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const visible = results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${checkedAt}T00:00:00Z`));
  const setFilter = (key: keyof YesimFilters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(0);
  };
  const reset = () => { setFilters(INITIAL_FILTERS); setPage(0); };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6" aria-labelledby="yesim-comparison-title">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="yesim-comparison-title" className="font-display text-2xl font-bold">Finde dein Datenpaket</h2>
          <p className="mt-2 text-sm text-ink-soft">{countries.length} Reiseziele · feste Datenpakete und unbegrenzte Tarife</p>
        </div>
        <p className="text-xs text-muted-foreground">Yesim-Angebotsstand: {date}</p>
      </div>

      <div className="grid gap-4 border-y border-border py-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <label htmlFor="yesim-country-search" className="text-sm font-medium">Land suchen</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
            <Input id="yesim-country-search" type="search" placeholder="Name oder Ländercode" value={filters.search} onChange={(event) => setFilter("search", event.target.value)} className="h-10 pl-9" />
          </div>
        </div>
        <div className="space-y-2">
          <label htmlFor="yesim-country" className="text-sm font-medium">Reiseziel</label>
          <Select value={filters.country} onValueChange={(value) => setFilter("country", value)}>
            <SelectTrigger id="yesim-country" className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Reiseziele</SelectItem>
              {sortedCountries.map((country) => <SelectItem key={country.code} value={country.code}><span className="flex items-center gap-2"><CountryFlag code={country.code} />{yesimCountryName(country)}</span></SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label htmlFor="yesim-volume" className="text-sm font-medium">Datenvolumen</label>
          <Select value={filters.volume} onValueChange={(value) => setFilter("volume", value)}>
            <SelectTrigger id="yesim-volume" className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Datenvolumen</SelectItem>
              {volumes.map((gb) => <SelectItem key={gb} value={String(gb)}>{gb} GB</SelectItem>)}
              {allPlans.some((plan) => plan.gb === null) && <SelectItem value="unlimited">Unbegrenzt</SelectItem>}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label htmlFor="yesim-days" className="text-sm font-medium">Laufzeit</label>
          <Select value={filters.days} onValueChange={(value) => setFilter("days", value)}>
            <SelectTrigger id="yesim-days" className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Laufzeiten</SelectItem>
              {durations.map((days) => <SelectItem key={days} value={String(days)}>{days} {days === 1 ? "Tag" : "Tage"}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3">
        <p role="status" className="text-sm text-ink-soft">{results.length} Tarife · {new Set(results.map(({ country }) => country.code)).size} Reiseziele</p>
        <Button variant="ghost" size="sm" onClick={reset}><RotateCcw aria-hidden="true" />Filter zurücksetzen</Button>
      </div>

      {visible.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(({ country, plan }) => (
            <article key={`${country.code}-${plan.id}`} className="rounded-lg border border-border bg-card p-5">
              <h3 className="flex min-h-12 items-center gap-3 font-semibold"><CountryFlag code={country.code} /><span>{yesimCountryName(country)}</span></h3>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
                <div><dt className="text-xs text-muted-foreground">Datenvolumen</dt><dd className="mt-1 font-display text-xl font-bold text-primary">{plan.gb === null ? "Unbegrenzt" : `${plan.gb} GB`}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Laufzeit</dt><dd className="mt-1 font-display text-xl font-bold">{plan.days} {plan.days === 1 ? "Tag" : "Tage"}</dd></div>
              </dl>
              <p className="mt-4 text-xs text-muted-foreground">Mobiles Internet · Daten-eSIM</p>
            </article>
          ))}
        </div>
      ) : (
        <div className="border-y border-border py-10 text-center">
          <h3 className="font-semibold">Keine passenden Tarife gefunden</h3>
          <p className="mt-2 text-sm text-ink-soft">Für diese Auswahl ist im erfassten Angebot kein Paket enthalten.</p>
          <Button className="mt-4" variant="outline" onClick={reset}>Alle Tarife anzeigen</Button>
        </div>
      )}

      {pageCount > 1 && <nav aria-label="Tarifseiten" className="mt-6 flex items-center justify-center gap-4">
        <Button variant="outline" size="icon" aria-label="Vorherige Tarifseite" disabled={page === 0} onClick={() => setPage((value) => value - 1)}><ArrowLeft /></Button>
        <span className="text-sm tabular-nums">Seite {page + 1} von {pageCount}</span>
        <Button variant="outline" size="icon" aria-label="Nächste Tarifseite" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => value + 1)}><ArrowRight /></Button>
      </nav>}
      <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
        Datierte Übersicht der veröffentlichten Länderpakete, kein Live-Katalog. Preise, Verfügbarkeit,
        Netzabdeckung und Bedingungen können sich ändern; verbindlich ist das Angebot bei Yesim.
        Bei unbegrenzten Tarifen können Fair-Use- und Geschwindigkeitsregeln gelten.
      </p>
    </section>
  );
}