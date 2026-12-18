import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getAdminDashboard } from "@/lib/admin.functions";
import { getAdminEsim } from "@/lib/esim.functions";
import { providerForPlanId } from "@/lib/esim-rules";
import {
  emailItemOptions,
  esimItemOptions,
  ITEM_SOURCES,
  MINI_APP_MAX_ITEMS,
  searchItemOptions,
  serviceItemOptions,
  smsItemOptions,
  type MiniAppItem,
  type MiniAppItemOption,
  type MiniAppService,
} from "@/lib/mini-app-services";
import { saveMiniAppServiceFn } from "@/lib/mini-app-services.functions";

import { ProviderBadge } from "./provider-badge";
import { useAdminAction } from "./use-admin-action";

/** Rows shown at once for one group and per group in the full list; one provider alone has thousands of tariffs. */
const SHOWN = 50;
const SHOWN_PER_GROUP = 6;
const same = (a: MiniAppItem, b: MiniAppItem) => a.type === b.type && a.id === b.id;

/** Picks the articles of a package: own articles, SMS numbers, alias addresses and the eSIM tariffs of every provider. */
export function MiniAppItemPicker({
  services,
  currentId,
  items,
  onChange,
}: {
  services: MiniAppService[];
  currentId: string | undefined;
  items: MiniAppItem[];
  /** Takes an update of the latest list, so quick clicks and a slow save never drop an article. */
  onChange: (update: (items: MiniAppItem[]) => MiniAppItem[]) => void;
}) {
  const load = useServerFn(getAdminEsim);
  const esim = useQuery({ queryKey: ["admin", "esim"], queryFn: () => load() });
  const loadDashboard = useServerFn(getAdminDashboard);
  const dashboard = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: () => loadDashboard(),
  });
  const [query, setQuery] = useState("");
  const [article, setArticle] = useState("");
  const create = useAdminAction(useServerFn(saveMiniAppServiceFn), {
    success: "Artikel angelegt und ausgewählt.",
  });
  const [source, setSource] = useState<MiniAppItemOption["source"] | "all">("all");
  const options = useMemo(
    () => [
      ...serviceItemOptions(services, currentId),
      ...smsItemOptions(dashboard.data?.offers ?? []),
      ...emailItemOptions(),
      ...(esim.data ? esimItemOptions(esim.data) : []),
    ],
    [services, currentId, dashboard.data, esim.data],
  );
  const matching = useMemo(
    () => searchItemOptions(options, query, source),
    [options, query, source],
  );
  const groups = ITEM_SOURCES.map((group) => ({
    ...group,
    options: matching.filter((option) => option.source === group.key),
  })).filter((group) => group.options.length > 0);
  const shown = source === "all" ? SHOWN_PER_GROUP : SHOWN;
  const full = items.length >= MINI_APP_MAX_ITEMS;
  const remove = (item: MiniAppItem) =>
    onChange((list) => list.filter((entry) => !same(entry, item)));
  const add = (item: MiniAppItem) =>
    onChange((list) =>
      list.length >= MINI_APP_MAX_ITEMS || list.some((entry) => same(entry, item))
        ? list
        : [...list, item],
    );

  /** An own article starts inactive: it is part of packages but cannot be booked alone. */
  function addArticle() {
    const name = article.trim();
    if (!name || full || create.isPending) return;
    create.mutate(
      { data: { name, description: "", priceCents: null, active: false, items: [] } },
      {
        onSuccess: (result) => {
          if (!result.ok) return;
          add({ type: "service", id: result.id, label: name });
          setArticle("");
        },
      },
    );
  }

  const notes = [
    dashboard.isError && "Die SMS Nummern konnten nicht geladen werden.",
    (esim.isError || esim.data?.unavailable) && "Die Legacy-Tarife konnten nicht geladen werden.",
    (esim.isError || esim.data?.firsty.unavailable) &&
      "Die Firsty-Tarife konnten nicht geladen werden.",
    esim.data?.demo && "Legacy ist nicht verbunden, deshalb fehlen diese Tarife.",
    esim.data?.firsty.demo && "Firsty ist nicht verbunden, deshalb fehlen diese Tarife.",
  ].filter(Boolean);

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Artikel im Paket (optional)</legend>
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
          aria-label="Artikel suchen"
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
          aria-label="Kategorie"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={source}
          onChange={(event) => setSource(event.target.value as typeof source)}
        >
          <option value="all">Alle Kategorien</option>
          {ITEM_SOURCES.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="max-h-72 overflow-y-auto rounded-md border border-border">
        {groups.map((group) => (
          <div key={group.key} role="group" aria-label={group.label}>
            <p className="sticky top-0 z-10 border-b border-border bg-secondary px-3 py-1.5 text-xs font-semibold">
              {group.label}
            </p>
            {group.options.slice(0, shown).map((option) => {
              const checked = items.some((item) => same(item, option.item));
              return (
                <label
                  key={`${option.item.type}-${option.source}-${option.item.id}`}
                  className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-b-0"
                >
                  <Checkbox
                    checked={checked}
                    disabled={!checked && full}
                    onCheckedChange={(on) => (on === true ? add(option.item) : remove(option.item))}
                  />
                  <span className="min-w-0 flex-1">
                    {option.item.label}
                    {option.hint && (
                      <span className="block break-all text-xs text-muted-foreground">
                        {option.hint}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
            {source === "all" && group.options.length > shown && (
              <button
                type="button"
                className="w-full border-b border-border px-3 py-2 text-left text-sm font-medium text-primary hover:underline"
                onClick={() => setSource(group.key)}
              >
                Alle {group.options.length} aus „{group.label}“ anzeigen
              </button>
            )}
          </div>
        ))}
        {esim.isLoading && (
          <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> eSIM-Tarife werden
            geladen …
          </p>
        )}
        {!esim.isLoading && !dashboard.isLoading && matching.length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">Nichts gefunden.</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground" role="status">
        {full
          ? `Höchstens ${MINI_APP_MAX_ITEMS} Artikel pro Paket.`
          : source !== "all" && matching.length > SHOWN
            ? `${SHOWN} von ${matching.length} Artikeln angezeigt, grenze die Suche ein.`
            : `${matching.length} Artikel`}
        {notes.map((note) => (
          <span key={String(note)} className="block">
            {note}
          </span>
        ))}
      </p>
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Neuer eigener Artikel"
          placeholder="Eigener Artikel, z. B. Einrichtung Social-Account"
          autoComplete="off"
          maxLength={100}
          className="min-w-40 flex-1"
          value={article}
          onChange={(event) => setArticle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            addArticle();
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9"
          disabled={!article.trim() || full || create.isPending}
          onClick={addArticle}
        >
          <Plus /> Artikel anlegen
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Ein eigener Artikel wird als inaktive Leistung gespeichert. Einzeln buchbar ist er erst,
        wenn du ihn aktiv schaltest.
      </p>
    </fieldset>
  );
}
