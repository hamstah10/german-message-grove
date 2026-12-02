import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Trash2 } from "lucide-react";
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
} from "@/lib/admin.functions";
import type { AdminOffer } from "@/lib/admin.server";
import { Flag } from "@/components/flag";
import { countryLabel, formatUsd } from "@/lib/format";
import {
  DEFAULT_MARKUP_PERCENT,
  durationLabel,
  formatMoney,
  numberTypeLabel,
  parsePriceToCents,
  suggestSalePriceCents,
  type Duration,
  type NumberType,
} from "@/lib/sms-rules";
import { useAdminAction } from "./use-admin-action";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

export function OffersTab({ offers }: { offers: AdminOffer[] }) {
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
            Beispiel: Einkauf {formatUsd(4.99)} wird zu{" "}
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
                  {formatUsd(entry.price)}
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
        {offers.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Noch keine Angebote. Solange keines aktiv ist, zeigt der Shop „Noch keine Angebote“.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Land</TableHead>
                  <TableHead>Typ</TableHead>
                  <TableHead>Laufzeit</TableHead>
                  <TableHead>Einkauf</TableHead>
                  <TableHead>Verkauf</TableHead>
                  <TableHead>Im Shop</TableHead>
                  <TableHead className="text-right">Aktion</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.map((offer) => (
                  <TableRow key={offer.id}>
                    <TableCell className="font-medium">
                      <span className="inline-flex items-center gap-2">
                        <Flag code={offer.countryCode} />
                        {countryLabel(offer.countryCode, offer.countryName)}
                      </span>
                    </TableCell>
                    <TableCell>{numberTypeLabel(offer.numberType)}</TableCell>
                    <TableCell>{durationLabel(offer.duration)}</TableCell>
                    <TableCell>{formatUsd(offer.costUsd)}</TableCell>
                    <TableCell className="font-medium">
                      {formatMoney(offer.priceCents, offer.currency)}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={offer.active}
                        aria-label={`${offer.countryName} ${durationLabel(offer.duration)} im Shop anzeigen`}
                        onCheckedChange={(active) =>
                          setActive.mutate({ data: { offerId: offer.id, active } })
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => remove.mutate({ data: { offerId: offer.id } })}
                      >
                        <Trash2 /> Löschen
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
