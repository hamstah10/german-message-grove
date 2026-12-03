import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  deleteOfferFn,
  getProviderPricing,
  importAllOffersFn,
  saveOfferFn,
  setOfferActiveFn,
  setOfferPriceFn,
} from "@/lib/admin.functions";
import type { AdminOffer } from "@/lib/admin.server";
import { Flag } from "@/components/flag";
import { countryLabel, formatProviderEur, formatUsd } from "@/lib/format";
import {
  DEFAULT_MARKUP_PERCENT,
  durationLabel,
  formatMoney,
  numberTypeLabel,
  offerMargin,
  parsePriceToCents,
  suggestSalePriceCents,
  usdToEur,
  type Duration,
  type NumberType,
} from "@/lib/sms-rules";
import { useAdminAction } from "./use-admin-action";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

export function OffersTab({ offers, rate }: { offers: AdminOffer[]; rate: number | null }) {
  // Without a rate the dollar cost counts 1:1, as in the price suggestion.
  const costEur = (costUsd: number) => (rate == null ? costUsd : usdToEur(costUsd, rate));
  const loadPricing = useServerFn(getProviderPricing);
  const pricingQuery = useQuery({
    queryKey: ["admin", "pricing"],
    queryFn: () => loadPricing(),
    staleTime: 60_000,
  });
  const pricing = pricingQuery.data?.ok ? pricingQuery.data.pricing : [];

  const [countryCode, setCountryCode] = useState("");
  const [packageKey, setPackageKey] = useState("");
  const [price, setPrice] = useState("");

  const country = pricing.find((entry) => entry.country_code === countryCode);
  const selected = country?.packages.find(
    (entry) => `${entry.number_type}|${entry.duration}` === packageKey,
  );
  const priceCents = parsePriceToCents(price);

  const [markup, setMarkup] = useState(String(DEFAULT_MARKUP_PERCENT));
  const [overwritePrices, setOverwritePrices] = useState(false);
  const markupPercent = /^\d{1,3}$/.test(markup.trim()) ? Number(markup.trim()) : null;
  const markupValid = markupPercent != null && markupPercent <= 500;
  const packageCount = pricing.reduce((sum, entry) => sum + entry.packages.length, 0);
  const importAll = useAdminAction(useServerFn(importAllOffersFn), {
    success: "Alle Angebote übernommen",
  });

  const save = useAdminAction(useServerFn(saveOfferFn), {
    success: "Angebot gespeichert",
    onDone: () => {
      setPackageKey("");
      setPrice("");
    },
  });
  const setActive = useAdminAction(useServerFn(setOfferActiveFn), { success: "Angebot geändert" });
  const remove = useAdminAction(useServerFn(deleteOfferFn), { success: "Angebot gelöscht" });
  const setPriceAction = useAdminAction(useServerFn(setOfferPriceFn), {
    success: "Preis gespeichert",
  });
  const totals = offers.reduce(
    (sum, offer) => {
      const margin = offerMargin(costEur(offer.costUsd), offer.priceCents);
      return { margin: sum.margin + margin.marginCents, price: sum.price + offer.priceCents };
    },
    { margin: 0, price: 0 },
  );

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold">Alle Angebote übernehmen</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Übernimmt jedes Paket aus der aktuellen Preisliste von Temp Number
          {packageCount > 0 ? ` (${packageCount} Pakete in ${pricing.length} Ländern)` : ""} in
          deinen Shop. Der Verkaufspreis ist der Einkaufspreis plus Aufschlag, aufgerundet auf volle
          Euro. Einkaufspreise werden dabei immer aktualisiert.
        </p>
        <form
          className="mt-4 grid gap-4 md:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!markupValid || markupPercent == null) return;
            importAll.mutate({ data: { markupPercent, overwritePrices } });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="import-markup">Aufschlag in %</Label>
            <Input
              id="import-markup"
              inputMode="numeric"
              value={markup}
              onChange={(event) => setMarkup(event.target.value)}
              aria-invalid={!markupValid}
            />
          </div>
          <div className="flex items-center gap-2 md:pb-2">
            <Checkbox
              id="import-overwrite"
              checked={overwritePrices}
              onCheckedChange={(value) => setOverwritePrices(value === true)}
            />
            <Label htmlFor="import-overwrite" className="font-normal">
              Auch bestehende Verkaufspreise neu berechnen
            </Label>
          </div>
          <Button type="submit" disabled={!markupValid || importAll.isPending}>
            {importAll.isPending && <Loader2 className="animate-spin" />}
            Alle übernehmen
          </Button>
        </form>
        {markupValid && markupPercent != null ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Der Aufschlag rechnet mit dem Dollar-Preis von Temp Number. Beispiel: Einkauf{" "}
            {formatUsd(4.99)} wird zu{" "}
            {formatMoney(suggestSalePriceCents(4.99, markupPercent), "eur")}.
          </p>
        ) : (
          <p className="mt-2 text-sm text-destructive">
            Bitte einen Aufschlag zwischen 0 und 500 eingeben.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold">Angebot hinzufügen</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Wähle ein Paket aus der aktuellen Preisliste von Temp Number und lege deinen Verkaufspreis
          fest. Ein vorhandenes Angebot mit derselben Kombination wird aktualisiert.
        </p>
        {pricingQuery.isLoading && (
          <p className="mt-4 text-sm text-muted-foreground">Preisliste wird geladen …</p>
        )}
        {pricingQuery.data && !pricingQuery.data.ok && (
          <p
            role="alert"
            className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
          >
            {pricingQuery.data.error}
          </p>
        )}
        <form
          className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_auto] md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!selected || !country || priceCents == null) return;
            save.mutate({
              data: {
                countryCode: country.country_code,
                numberType: selected.number_type as NumberType,
                duration: selected.duration as Duration,
                priceCents,
              },
            });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="offer-country">Land</Label>
            <select
              id="offer-country"
              className={selectClass}
              value={countryCode}
              onChange={(event) => {
                setCountryCode(event.target.value);
                setPackageKey("");
              }}
            >
              <option value="">Bitte wählen</option>
              {pricing.map((entry) => (
                <option key={entry.country_code} value={entry.country_code}>
                  {entry.country_name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="offer-package">Paket (Einkaufspreis)</Label>
            <select
              id="offer-package"
              className={selectClass}
              value={packageKey}
              disabled={!country}
              onChange={(event) => setPackageKey(event.target.value)}
            >
              <option value="">Bitte wählen</option>
              {country?.packages.map((entry) => (
                <option
                  key={`${entry.number_type}|${entry.duration}`}
                  value={`${entry.number_type}|${entry.duration}`}
                >
                  {numberTypeLabel(entry.number_type)} · {durationLabel(entry.duration)} ·{" "}
                  {formatProviderEur(entry.price, rate)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="offer-price">Verkaufspreis in €</Label>
            <Input
              id="offer-price"
              inputMode="decimal"
              placeholder="z. B. 6,90"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              aria-invalid={price !== "" && priceCents == null}
            />
          </div>
          <Button type="submit" disabled={!selected || priceCents == null || save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            Speichern
          </Button>
        </form>
        {price !== "" && priceCents == null && (
          <p className="mt-2 text-sm text-destructive">
            Bitte einen Preis ab 0,50 € eingeben, zum Beispiel 6,90.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold">Deine Angebote</h2>
        {offers.length > 0 && (
          <p className="mt-1 text-sm text-ink-soft">
            Ändere einen Verkaufspreis direkt in der Zeile und bestätige mit dem Haken. Die Marge
            ist Verkaufspreis minus Einkaufspreis
            {rate == null ? ", wobei 1 $ wie 1 € gerechnet wird" : " zum Tageskurs"}; Gebühren der
            Kartenzahlung sind nicht abgezogen. Im Schnitt:{" "}
            <strong className="text-foreground">
              {formatMoney(Math.round(totals.margin / offers.length), "eur")}
            </strong>{" "}
            pro Angebot ({totals.price > 0 ? Math.round((totals.margin / totals.price) * 100) : 0}{" "}
            %).
          </p>
        )}
        {offers.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Noch keine Angebote. Solange keines aktiv ist, zeigt der Shop „Noch keine Angebote“.
          </p>
        ) : (
          <div className="stack-table-wrap mt-3 overflow-x-auto">
            <Table className="stack-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Land</TableHead>
                  <TableHead>Typ</TableHead>
                  <TableHead>Laufzeit</TableHead>
                  <TableHead>Einkauf</TableHead>
                  <TableHead>Verkauf in €</TableHead>
                  <TableHead>Marge</TableHead>
                  <TableHead>Im Shop</TableHead>
                  <TableHead className="text-right">Aktion</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.map((offer) => (
                  <OfferRow
                    key={`${offer.id}-${offer.priceCents}`}
                    offer={offer}
                    rate={rate}
                    costEur={costEur(offer.costUsd)}
                    saving={setPriceAction.isPending}
                    onPrice={(cents) =>
                      setPriceAction.mutate({ data: { offerId: offer.id, priceCents: cents } })
                    }
                    onActive={(active) => setActive.mutate({ data: { offerId: offer.id, active } })}
                    onDelete={() => remove.mutate({ data: { offerId: offer.id } })}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}

function OfferRow({
  offer,
  rate,
  costEur,
  saving,
  onPrice,
  onActive,
  onDelete,
}: {
  offer: AdminOffer;
  rate: number | null;
  costEur: number;
  saving: boolean;
  onPrice: (priceCents: number) => void;
  onActive: (active: boolean) => void;
  onDelete: () => void;
}) {
  const saved = (offer.priceCents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");
  const [price, setPrice] = useState(saved);
  const cents = parsePriceToCents(price);
  const changed = cents != null && cents !== offer.priceCents;
  const margin = offerMargin(costEur, cents ?? offer.priceCents);
  const name = `${countryLabel(offer.countryCode, offer.countryName)} ${numberTypeLabel(offer.numberType)} ${durationLabel(offer.duration)}`;

  return (
    <TableRow>
      <TableCell data-label="Land" className="font-medium">
        <span className="inline-flex items-center gap-2">
          <Flag code={offer.countryCode} />
          {countryLabel(offer.countryCode, offer.countryName)}
        </span>
      </TableCell>
      <TableCell data-label="Typ">{numberTypeLabel(offer.numberType)}</TableCell>
      <TableCell data-label="Laufzeit">{durationLabel(offer.duration)}</TableCell>
      <TableCell data-label="Einkauf">{formatProviderEur(offer.costUsd, rate)}</TableCell>
      <TableCell data-label="Verkauf in €">
        <form
          className="flex items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (changed && cents != null) onPrice(cents);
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
        </form>
      </TableCell>
      <TableCell data-label="Marge" className="whitespace-nowrap">
        <span className={margin.marginCents < 0 ? "font-medium text-destructive" : "font-medium"}>
          {formatMoney(margin.marginCents, "eur")}
        </span>{" "}
        <span className="text-xs text-muted-foreground">{margin.percent} %</span>
      </TableCell>
      <TableCell data-label="Im Shop">
        <Switch
          checked={offer.active}
          aria-label={`${name} im Shop anzeigen`}
          onCheckedChange={onActive}
        />
      </TableCell>
      <TableCell className="stack-actions text-right">
        <Button variant="ghost" size="sm" onClick={onDelete}>
          <Trash2 /> Löschen
        </Button>
      </TableCell>
    </TableRow>
  );
}
