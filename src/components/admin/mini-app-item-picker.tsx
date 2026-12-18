import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getAdminEsim } from "@/lib/esim.functions";
import { providerForPlanId } from "@/lib/esim-rules";
import {
  esimItemOptions,
  MINI_APP_MAX_ITEMS,
  searchItemOptions,
  serviceItemOptions,
  type MiniAppItem,
  type MiniAppItemOption,
  type MiniAppService,
} from "@/lib/mini-app-services";

import { ProviderBadge } from "./provider-badge";

/** Rows shown at once; one provider alone has thousands of tariffs. */
const SHOWN = 50;
const same = (a: MiniAppItem, b: MiniAppItem) => a.type === b.type && a.id === b.id;

/** Picks the contents of a package from the owner's services and the eSIM tariffs of every connected provider. */
export function MiniAppItemPicker({
  services,
  currentId,
  items,
  onChange,
}: {
  services: MiniAppService[];
  currentId: string | undefined;
  items: MiniAppItem[];
  onChange: (items: MiniAppItem[]) => void;
}) {
  const load = useServerFn(getAdminEsim);
  const esim = useQuery({ queryKey: ["admin", "esim"], queryFn: () => load() });
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<MiniAppItemOption["source"] | "all">("all");
  const options = useMemo(
    () => [
      ...serviceItemOptions(services, currentId),
      ...(esim.data ? esimItemOptions(esim.data) : []),
    ],
    [services, currentId, esim.data],
  );
  const matching = useMemo(
    () => searchItemOptions(options, query, source),
    [options, query, source],
  );
  const full = items.length >= MINI_APP_MAX_ITEMS;
  const remove = (item: MiniAppItem) => onChange(items.filter((entry) => !same(entry, item)));

  const notes = [
    (esim.isError || esim.data?.unavailable) && "Die Legacy-Tarife konnten nicht geladen werden.",
    (esim.isError || esim.data?.firsty.unavailable) &&
      "Die Firsty-Tarife konnten nicht geladen werden.",
    esim.data?.demo && "Legacy ist nicht verbunden, deshalb fehlen diese Tarife.",
    esim.data?.firsty.demo && "Firsty ist nicht verbunden, deshalb fehlen diese Tarife.",
  ].filter(Boolean);

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Inhalt des Pakets (optional)</legend>
      {items.length > 0 && (
        <ul className="space-y-1" aria-label="Ausgewählt">
          {items.map((item) => (
            <li
              key={`${item.type}-${item.id}`}
              className="flex items-center gap-2 rounded-md bg-secondary px-3 py-1.5 text-sm"
            >
              <span className="min-w-0 flex-1">{item.label}</span>
              {item.type === "esim" && <ProviderBadge provider={providerForPlanId(item.id)} />}
              <button
                type="button"
                aria-label={`${item.label} entfernen`}
                className="rounded p-1 hover:bg-background"
                onClick={() => remove(item)}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Leistungen und Tarife suchen"
          placeholder="Suchen, z. B. Spanien 5 GB"
          autoComplete="off"
          className="min-w-40 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Enter would save the whole form.
            if (event.key === "Enter") event.preventDefault();
          }}
        />
        <select
          aria-label="Herkunft"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={source}
          onChange={(event) => setSource(event.target.value as typeof source)}
        >
          <option value="all">Alle</option>
          <option value="service">Eigene Leistungen</option>
          <option value="legacy">Legacy</option>
          <option value="firsty">Firsty</option>
        </select>
      </div>
      <div className="max-h-56 overflow-y-auto rounded-md border border-border">
        {matching.slice(0, SHOWN).map((option) => {
          const checked = items.some((item) => same(item, option.item));
          return (
            <label
              key={`${option.item.type}-${option.source}-${option.item.id}`}
              className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-b-0"
            >
              <Checkbox
                checked={checked}
                disabled={!checked && full}
                onCheckedChange={(on) =>
                  on === true ? onChange([...items, option.item]) : remove(option.item)
                }
              />
              <span className="min-w-0 flex-1">
                {option.item.label}
                {option.hint && (
                  <span className="block break-all text-xs text-muted-foreground">
                    {option.hint}
                  </span>
                )}
              </span>
              {option.source !== "service" && <ProviderBadge provider={option.source} />}
            </label>
          );
        })}
        {esim.isLoading && (
          <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> eSIM-Tarife werden
            geladen …
          </p>
        )}
        {!esim.isLoading && matching.length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">Nichts gefunden.</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground" role="status">
        {full
          ? `Höchstens ${MINI_APP_MAX_ITEMS} Einträge pro Paket.`
          : matching.length > SHOWN
            ? `${SHOWN} von ${matching.length} Einträgen angezeigt, grenze die Suche ein.`
            : `${matching.length} Einträge`}
        {notes.map((note) => (
          <span key={String(note)} className="block">
            {note}
          </span>
        ))}
      </p>
    </fieldset>
  );
}
