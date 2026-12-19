import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  ChevronsUpDown,
  Download,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/copy-button";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { countryLabel } from "@/lib/format";
import {
  buyProxyFn,
  getProxySalesFn,
  retryProxyOrderFn,
  exportProxyListFn,
  getAdminProxy,
  getProxyOrdersFn,
  getProxyTransactionsFn,
  quoteProxyFn,
  renewProxyOrderFn,
  setProxyAutoRenewFn,
  setProxyPlanHiddenFn,
  setProxyPlanPriceFn,
} from "@/lib/proxy.functions";
import { formatMoney, parsePriceToCents } from "@/lib/sms-rules";
import type { AdminProxyPlan, ProxyType, T7Order, T7Quote } from "@/lib/t7proxy.server";

import { useAdminAction } from "./use-admin-action";

export type ProxyView = "tarife" | "bestellungen" | "konto";

const TYPE_LABELS: Record<ProxyType, string> = {
  ipv4: "Datacenter IPv4",
  isp: "Static ISP",
  mobile: "Mobil 4G/5G",
  ipv6: "IPv6",
  resident: "Residential",
};
const TYPES = Object.keys(TYPE_LABELS) as ProxyType[];

const usd = (value: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "USD" }).format(value);
const date = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "–";
const newRequestKey = () => `smsfux-${crypto.randomUUID()}`;

/** The owner's T7Proxy area: tariffs with own prices and buying, orders with logins, and the wallet. */
export function ProxyTab({ view }: { view: ProxyView }) {
  const load = useServerFn(getAdminProxy);
  const query = useQuery({ queryKey: ["admin", "proxy"], queryFn: () => load() });
  const data = query.data;
  const title =
    view === "tarife"
      ? "Proxy-Tarife"
      : view === "bestellungen"
        ? "Proxy-Bestellungen"
        : "T7Proxy-Konto";

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      {query.isLoading && <Spinner />}
      {query.isError && (
        <ErrorBox text="T7Proxy konnte nicht geladen werden. Bitte aktualisiere die Seite." />
      )}
      {data && !data.configured && (
        <div className="rounded-lg border border-border bg-card p-4 text-sm">
          T7Proxy ist noch nicht verbunden. Lege auf t7proxy.com unter{" "}
          <strong>API &amp; MCP</strong> einen Schlüssel an (mit „Allow purchases“, wenn hier
          gekauft werden soll) und trage ihn als <code>T7PROXY_API_KEY</code> auf dem Server ein.
        </div>
      )}
      {data?.error && <ErrorBox text={data.error} />}
      {data?.account && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Stat
            label="Guthaben"
            value={usd(data.account.balance_usd)}
            hint={
              data.usdToEur
                ? `≈ ${formatMoney(Math.round(data.account.balance_usd * data.usdToEur * 100), "eur")}`
                : "Aufladen auf t7proxy.com"
            }
          />
          <Stat
            label="Aktive Bestellungen"
            value={String(data.account.live_orders)}
            hint={`${data.account.processing_orders} in Vorbereitung`}
          />
          <Stat label="Proxys" value={String(data.account.live_proxies)} hint="live" />
          <Stat
            label="Schlüssel"
            value={data.account.key_can_buy ? "Kaufen erlaubt" : "Nur lesen"}
            hint={data.account.key_can_buy ? "Käufe gehen vom Guthaben ab" : "Kaufen ist gesperrt"}
          />
        </div>
      )}
      {data?.account && view === "tarife" && (
        <PlansSection plans={data.plans} canBuy={data.account.key_can_buy} />
      )}
      {data?.account && view === "bestellungen" && (
        <OrdersSection canBuy={data.account.key_can_buy} />
      )}
      {data?.account && view === "konto" && <WalletSection topUpUrl={data.account.top_up_url} />}
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <Loader2 className="size-6 animate-spin text-ink-soft" />
    </div>
  );
}

function ErrorBox({ text }: { text: string }) {
  return (
    <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
      {text}
    </p>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function euros(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");
}

// ---- Tariffs -----------------------------------------------------------------------------

function CountryFilter({
  plans,
  value,
  onChange,
}: {
  plans: AdminProxyPlan[];
  value: string;
  onChange: (country: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const counts = new Map<string, number>();
  for (const plan of plans) {
    const code = plan.country_code?.toLowerCase() ?? "xx";
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const countries = [...counts.entries()]
    .filter(([code]) => /^[a-z]{2}$/.test(code) && code !== "xx")
    .map(([code, count]) => ({ code, count, name: countryLabel(code, code.toUpperCase()) }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const label =
    value === "all"
      ? "Alle Länder"
      : value === "xx"
        ? "Weltweit"
        : countryLabel(value, value.toUpperCase());
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-9 min-w-56 justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2 truncate">
            {value === "all" || value === "xx" ? (
              <Globe className="size-4 text-muted-foreground" aria-hidden="true" />
            ) : (
              <Flag code={value} />
            )}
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
              {(counts.get("xx") ?? 0) > 0 && (
                <CommandItem value="weltweit" onSelect={() => pick("xx")}>
                  <Globe className="size-4 text-muted-foreground" aria-hidden="true" /> Weltweit
                  <span className="ml-auto text-xs text-muted-foreground">{counts.get("xx")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandGroup heading="Länder">
              {countries.map((entry) => (
                <CommandItem
                  key={entry.code}
                  value={`${entry.name} ${entry.code}`}
                  onSelect={() => pick(entry.code)}
                >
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

function OwnPrice({
  plan,
  saving,
  onPrice,
}: {
  plan: AdminProxyPlan;
  saving: boolean;
  onPrice: (priceCents: number | null) => void;
}) {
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
        aria-label={`Verkaufspreis ${plan.label}`}
        inputMode="decimal"
        placeholder="Preis"
        className="h-8 w-24"
        value={price}
        onChange={(event) => setPrice(event.target.value)}
        aria-invalid={price.trim() !== "" && cents == null}
      />
      <Button
        type="submit"
        size="icon"
        variant={changed ? "default" : "ghost"}
        className="size-8"
        aria-label={`Preis speichern ${plan.label}`}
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
          aria-label={`Preis entfernen ${plan.label}`}
          title="Eigenen Preis entfernen"
          disabled={saving}
          onClick={() => onPrice(null)}
        >
          <RotateCcw />
        </Button>
      )}
    </form>
  );
}

const SHOWN_PLANS = 200;

function PlansSection({ plans, canBuy }: { plans: AdminProxyPlan[]; canBuy: boolean }) {
  const [type, setType] = useState<ProxyType | "all">("all");
  const [country, setCountry] = useState("all");
  const [filter, setFilter] = useState("");
  const [buying, setBuying] = useState<AdminProxyPlan | null>(null);
  const setPrice = useAdminAction(useServerFn(setProxyPlanPriceFn), {
    success: "Preis gespeichert",
  });
  const setHidden = useAdminAction(useServerFn(setProxyPlanHiddenFn), {
    success: "Tarif geändert",
  });

  const byType = plans.filter((plan) => type === "all" || plan.type === type);
  const needle = filter.trim().toLowerCase();
  const matching = byType
    .filter((plan) => country === "all" || (plan.country_code?.toLowerCase() ?? "xx") === country)
    .filter(
      (plan) =>
        !needle ||
        `${plan.label} ${plan.carrier ?? ""} ${plan.product_id}`.toLowerCase().includes(needle),
    )
    .sort(
      (a, b) =>
        a.type.localeCompare(b.type) ||
        (a.country_name ?? "").localeCompare(b.country_name ?? "", "de") ||
        a.price_usd - b.price_usd,
    );
  const shown = matching.slice(0, SHOWN_PLANS);

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Proxy-Art">
        {(["all", ...TYPES] as const).map((entry) => (
          <Button
            key={entry}
            size="sm"
            variant={type === entry ? "default" : "outline"}
            onClick={() => {
              setType(entry);
              setCountry("all");
            }}
          >
            {entry === "all" ? "Alle Arten" : TYPE_LABELS[entry]}
            <span className="ml-1 text-xs opacity-70">
              {entry === "all" ? plans.length : plans.filter((plan) => plan.type === entry).length}
            </span>
          </Button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <CountryFilter plans={byType} value={country} onChange={setCountry} />
        <Input
          aria-label="Tarife suchen"
          placeholder="Suchen, z. B. Telekom oder 30 days"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="max-w-sm"
        />
        <p className="text-sm text-muted-foreground">
          {matching.length > SHOWN_PLANS
            ? `${SHOWN_PLANS} von ${matching.length} Tarifen angezeigt, grenze die Suche ein.`
            : `${matching.length} von ${plans.length} Tarifen`}
        </p>
      </div>
      {plans.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">T7Proxy meldet keine Tarife.</p>
      )}
      {shown.length > 0 && (
        <div className="stack-table-wrap mt-3 overflow-x-auto">
          <Table className="stack-table">
            <TableHeader>
              <TableRow>
                <TableHead>Tarif</TableHead>
                <TableHead>Land</TableHead>
                <TableHead>Laufzeit</TableHead>
                <TableHead>Einkauf</TableHead>
                <TableHead>Verkauf in €</TableHead>
                <TableHead>Im Shop</TableHead>
                <TableHead className="text-right">Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((plan) => (
                <TableRow key={plan.product_id} className={plan.buyable ? undefined : "opacity-60"}>
                  <TableCell data-label="Tarif" className="font-medium">
                    {TYPE_LABELS[plan.type] ?? plan.type_name}
                    {plan.traffic_gb != null && ` · ${plan.traffic_gb} GB`}
                    {plan.carrier && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {plan.carrier}
                      </span>
                    )}
                    <span className="block font-mono text-xs font-normal text-muted-foreground">
                      #{plan.product_id}
                      {plan.min_quantity > 1 ? ` · ab ${plan.min_quantity} IPs` : ""}
                      {plan.buyable ? "" : " · gerade nicht lieferbar"}
                    </span>
                  </TableCell>
                  <TableCell data-label="Land">
                    <span className="inline-flex items-center gap-2">
                      {plan.country_code ? (
                        <Flag code={plan.country_code} />
                      ) : (
                        <Globe className="size-4 text-muted-foreground" aria-hidden="true" />
                      )}
                      {plan.country_code
                        ? countryLabel(plan.country_code, plan.country_name ?? plan.country_code)
                        : "Weltweit"}
                    </span>
                  </TableCell>
                  <TableCell data-label="Laufzeit">
                    {plan.period_days ? `${plan.period_days} Tage` : "–"}
                  </TableCell>
                  <TableCell data-label="Einkauf" className="whitespace-nowrap">
                    {usd(plan.price_usd)}{" "}
                    <span className="text-xs text-muted-foreground">
                      / {plan.price_per === "IP" ? "IP" : "Paket"}
                    </span>
                    {plan.costEurCents != null && (
                      <span className="block text-xs text-muted-foreground">
                        ≈ {formatMoney(plan.costEurCents, "eur")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell data-label="Verkauf in €">
                    <OwnPrice
                      key={`${plan.product_id}-${plan.ownPriceCents ?? "n"}`}
                      plan={plan}
                      saving={setPrice.isPending}
                      onPrice={(priceCents) =>
                        setPrice.mutate({ data: { productId: plan.product_id, priceCents } })
                      }
                    />
                    {plan.ownPriceCents != null && plan.costEurCents != null && (
                      <span
                        className={`mt-1 block text-xs ${plan.ownPriceCents < plan.costEurCents ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        Marge {formatMoney(plan.ownPriceCents - plan.costEurCents, "eur")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell data-label="Im Shop">
                    <Switch
                      checked={!plan.hidden}
                      disabled={plan.ownPriceCents == null || setHidden.isPending}
                      title={
                        plan.ownPriceCents == null
                          ? "Lege zuerst deinen Verkaufspreis fest."
                          : undefined
                      }
                      aria-label={`${plan.label} im Shop anzeigen`}
                      onCheckedChange={(on) =>
                        setHidden.mutate({ data: { productId: plan.product_id, hidden: !on } })
                      }
                    />
                  </TableCell>
                  <TableCell className="stack-actions">
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!plan.buyable || !canBuy}
                        title={canBuy ? undefined : "Der API-Schlüssel darf nicht kaufen."}
                        onClick={() => setBuying(plan)}
                      >
                        Kaufen
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {buying && <BuyDialog plan={buying} onClose={() => setBuying(null)} />}
    </section>
  );
}

function BuyDialog({ plan, onClose }: { plan: AdminProxyPlan; onClose: () => void }) {
  const queryClient = useQueryClient();
  const getQuote = useServerFn(quoteProxyFn);
  const buy = useServerFn(buyProxyFn);
  const perIp = plan.type !== "resident";
  const [quantity, setQuantity] = useState(String(Math.max(plan.min_quantity, 1)));
  const [days, setDays] = useState<number | undefined>(undefined);
  const [protocol, setProtocol] = useState<"HTTPS" | "SOCKS5">("HTTPS");
  const [autoRenew, setAutoRenew] = useState(false);
  const [quote, setQuote] = useState<T7Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per dialog: a retry after a timeout never buys twice.
  const requestKey = useMemo(newRequestKey, []);
  const qty = Number.parseInt(quantity, 10);

  async function fetchQuote() {
    setBusy(true);
    setError(null);
    setQuote(null);
    const result = await getQuote({
      data: { productId: plan.product_id, quantity: perIp && qty > 0 ? qty : undefined, days },
    }).catch(() => ({ ok: false as const, error: "Angebot fehlgeschlagen." }));
    setBusy(false);
    if (result.ok) {
      setQuote(result.quote);
      setQuantity(String(result.quote.quantity));
    } else setError(result.error);
  }

  async function confirmBuy() {
    if (!quote) return;
    setBusy(true);
    setError(null);
    const result = await buy({
      data: {
        productId: plan.product_id,
        quantity: quote.quantity,
        days,
        expectedTotalUsd: quote.total_usd,
        autoRenew: perIp && autoRenew,
        protocol: plan.type === "ipv6" ? protocol : undefined,
        requestKey,
        confirm: true,
      },
    }).catch(() => ({
      ok: false as const,
      error:
        "Der Kauf ist fehlgeschlagen oder die Antwort kam nicht an. Schau in die Bestellungen, bevor du es erneut versuchst.",
    }));
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      result.alreadyPlaced
        ? "Diese Bestellung war schon aufgegeben."
        : result.order.status === "processing"
          ? "Gekauft. Die Proxys werden vorbereitet."
          : "Proxys gekauft",
    );
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
    onClose();
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Proxys bei T7Proxy kaufen</AlertDialogTitle>
          <AlertDialogDescription>
            {plan.label}. Der Betrag geht sofort von deinem T7Proxy-Guthaben ab.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3">
          {perIp && (
            <div className="space-y-1">
              <Label htmlFor="proxy-qty">
                Anzahl IPs{" "}
                {plan.min_quantity > 1 && (
                  <span className="text-muted-foreground">(mindestens {plan.min_quantity})</span>
                )}
              </Label>
              <Input
                id="proxy-qty"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setQuote(null);
                }}
                className="w-32"
              />
            </div>
          )}
          {plan.other_periods && plan.other_periods.length > 0 && (
            <div className="space-y-1">
              <Label>Laufzeit</Label>
              <div className="flex flex-wrap gap-2">
                {[plan.period_days ?? 30, ...plan.other_periods].map((entry) => (
                  <Button
                    key={entry}
                    type="button"
                    size="sm"
                    variant={(days ?? plan.period_days) === entry ? "default" : "outline"}
                    onClick={() => {
                      setDays(entry === plan.period_days ? undefined : entry);
                      setQuote(null);
                    }}
                  >
                    {entry} Tage
                  </Button>
                ))}
              </div>
            </div>
          )}
          {plan.type === "ipv6" && (
            <div className="flex gap-2">
              {(["HTTPS", "SOCKS5"] as const).map((entry) => (
                <Button
                  key={entry}
                  type="button"
                  size="sm"
                  variant={protocol === entry ? "default" : "outline"}
                  onClick={() => setProtocol(entry)}
                >
                  {entry}
                </Button>
              ))}
            </div>
          )}
          {perIp && (
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={autoRenew} onCheckedChange={setAutoRenew} /> Automatisch verlängern
            </label>
          )}
          {quote && (
            <div className="rounded-md border border-border p-3 text-sm">
              <p>
                <strong>{usd(quote.total_usd)}</strong> für{" "}
                {perIp ? `${quote.quantity} IPs` : "das Paket"}
                {quote.period_days ? `, ${quote.period_days} Tage` : ""}
                {quote.discount_percent > 0 ? ` (−${quote.discount_percent} %)` : ""}
              </p>
              <p className={quote.enough_balance ? "text-muted-foreground" : "text-destructive"}>
                Guthaben: {usd(quote.balance_usd)}
                {quote.enough_balance ? "" : " – reicht nicht"}
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Abbrechen</AlertDialogCancel>
          {!quote ? (
            <Button disabled={busy || (perIp && !(qty > 0))} onClick={fetchQuote}>
              {busy && <Loader2 className="animate-spin" />}Preis berechnen
            </Button>
          ) : (
            <AlertDialogAction
              disabled={busy || !quote.enough_balance}
              onClick={(event) => {
                event.preventDefault();
                void confirmBuy();
              }}
            >
              {busy && <Loader2 className="animate-spin" />}Für {usd(quote.total_usd)} kaufen
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---- Orders ------------------------------------------------------------------------------

const STATUS_LABELS: Record<T7Order["status"], string> = {
  processing: "In Vorbereitung",
  active: "Aktiv",
  expired: "Abgelaufen",
  refunded: "Erstattet",
  failed: "Fehlgeschlagen",
};

function OrdersSection({ canBuy }: { canBuy: boolean }) {
  const [includeExpired, setIncludeExpired] = useState(false);
  const load = useServerFn(getProxyOrdersFn);
  const query = useQuery({
    queryKey: ["admin", "proxy-orders", includeExpired],
    queryFn: () => load({ data: { includeExpired } }),
  });
  const [renewing, setRenewing] = useState<T7Order | null>(null);
  const autoRenew = useAdminAction(useServerFn(setProxyAutoRenewFn), { success: "Gespeichert" });

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={includeExpired} onCheckedChange={setIncludeExpired} /> Auch abgelaufene
        Bestellungen zeigen
      </label>
      {query.isLoading && <Spinner />}
      {query.data && !query.data.ok && (
        <div className="mt-3">
          <ErrorBox text={query.data.error} />
        </div>
      )}
      {query.data?.ok && query.data.orders.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Keine Bestellungen.</p>
      )}
      <div className="mt-3 space-y-4">
        {query.data?.ok &&
          query.data.orders.map((order) => (
            <article key={order.order_id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-semibold">
                    {order.country_code && <Flag code={order.country_code} />}
                    {order.label}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    #{order.order_id} · {order.quantity} × · {STATUS_LABELS[order.status]} · bezahlt{" "}
                    {usd(order.paid_usd)} · läuft bis {date(order.expires_at)}
                  </p>
                  {order.note && <p className="mt-1 text-sm text-muted-foreground">{order.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {order.type !== "resident" && order.live && (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch
                        checked={order.auto_renew}
                        disabled={!canBuy || autoRenew.isPending}
                        onCheckedChange={(on) =>
                          autoRenew.mutate({ data: { orderId: order.order_id, on } })
                        }
                      />{" "}
                      Auto-Verlängerung
                    </label>
                  )}
                  {order.renewable && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canBuy}
                      onClick={() => setRenewing(order)}
                    >
                      Verlängern
                      {order.renew_price_usd != null ? ` (${usd(order.renew_price_usd)})` : ""}
                    </Button>
                  )}
                  {order.live && <ExportButton orderId={order.order_id} />}
                </div>
              </div>
              {order.proxies && order.proxies.length > 0 && <ProxyList order={order} />}
            </article>
          ))}
      </div>
      {renewing && <RenewDialog order={renewing} onClose={() => setRenewing(null)} />}
    </section>
  );
}

function ProxyList({ order }: { order: T7Order }) {
  const [reveal, setReveal] = useState(false);
  const proxies = order.proxies ?? [];
  return (
    <div className="mt-3">
      <Button size="sm" variant="ghost" onClick={() => setReveal(!reveal)}>
        {reveal ? <EyeOff /> : <Eye />} {reveal ? "Passwörter verbergen" : "Passwörter zeigen"}
      </Button>
      <div className="stack-table-wrap mt-2 overflow-x-auto">
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead>Host</TableHead>
              <TableHead>HTTP</TableHead>
              <TableHead>SOCKS5</TableHead>
              <TableHead>Login</TableHead>
              <TableHead>Passwort</TableHead>
              <TableHead className="text-right">Kopieren</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {proxies.map((proxy) => (
              <TableRow key={proxy.proxy_id}>
                <TableCell data-label="Host" className="font-mono text-xs">
                  {proxy.host}
                </TableCell>
                <TableCell data-label="HTTP" className="font-mono text-xs">
                  {proxy.http_port ?? "–"}
                </TableCell>
                <TableCell data-label="SOCKS5" className="font-mono text-xs">
                  {proxy.socks5_port ?? "–"}
                </TableCell>
                <TableCell data-label="Login" className="font-mono text-xs">
                  {proxy.login ?? "–"}
                </TableCell>
                <TableCell data-label="Passwort" className="font-mono text-xs">
                  {proxy.password ? (reveal ? proxy.password : "••••••••") : "–"}
                </TableCell>
                <TableCell className="stack-actions">
                  <div className="flex justify-end">
                    {proxy.login && proxy.password && (
                      <CopyButton
                        size="sm"
                        variant="outline"
                        label={`Proxy ${proxy.host} kopieren`}
                        value={`${proxy.host}:${proxy.http_port ?? proxy.socks5_port ?? ""}:${proxy.login}:${proxy.password}`}
                      >
                        host:port:login:pass
                      </CopyButton>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function ExportButton({ orderId }: { orderId: number }) {
  const exportList = useServerFn(exportProxyListFn);
  const [busy, setBusy] = useState(false);
  async function download(protocol: "http" | "socks5") {
    setBusy(true);
    const result = await exportList({ data: { orderId, protocol } }).catch(() => ({
      ok: false as const,
      error: "Export fehlgeschlagen.",
    }));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const url = URL.createObjectURL(new Blob([result.text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `t7proxy-${orderId}-${protocol}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void download("http")}>
        <Download /> HTTP-Liste
      </Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void download("socks5")}>
        <Download /> SOCKS5-Liste
      </Button>
    </>
  );
}

function RenewDialog({ order, onClose }: { order: T7Order; onClose: () => void }) {
  const requestKey = useMemo(newRequestKey, []);
  const renew = useAdminAction(useServerFn(renewProxyOrderFn), {
    success: "Bestellung verlängert",
    onDone: onClose,
  });
  return (
    <AlertDialog open onOpenChange={(open) => !open && !renew.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Bestellung verlängern?</AlertDialogTitle>
          <AlertDialogDescription>
            {order.label} (#{order.order_id}) wird um eine Laufzeit verlängert
            {order.renew_price_usd != null ? ` für ${usd(order.renew_price_usd)}` : ""}. IPs und
            Logins bleiben gleich, der Betrag geht von deinem T7Proxy-Guthaben ab.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={renew.isPending}>Abbrechen</AlertDialogCancel>
          <AlertDialogAction
            disabled={renew.isPending}
            onClick={(event) => {
              event.preventDefault();
              renew.mutate({ data: { orderId: order.order_id, requestKey, confirm: true } });
            }}
          >
            Verlängern
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---- Wallet ------------------------------------------------------------------------------

const TX_LABELS = {
  topup: "Aufladung",
  purchase: "Kauf",
  refund: "Erstattung",
  adjustment: "Korrektur",
} as const;

function WalletSection({ topUpUrl }: { topUpUrl: string }) {
  const load = useServerFn(getProxyTransactionsFn);
  const query = useQuery({ queryKey: ["admin", "proxy-transactions"], queryFn: () => load() });
  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Guthaben-Verlauf</h2>
        <Button asChild size="sm" variant="outline">
          <a href={topUpUrl} target="_blank" rel="noreferrer">
            Guthaben aufladen
          </a>
        </Button>
      </div>
      {query.isLoading && <Spinner />}
      {query.data && !query.data.ok && (
        <div className="mt-3">
          <ErrorBox text={query.data.error} />
        </div>
      )}
      {query.data?.ok && query.data.transactions.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Noch keine Buchungen.</p>
      )}
      {query.data?.ok && query.data.transactions.length > 0 && (
        <div className="stack-table-wrap mt-3 overflow-x-auto">
          <Table className="stack-table">
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Art</TableHead>
                <TableHead>Beschreibung</TableHead>
                <TableHead className="text-right">Betrag</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.transactions.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell data-label="Datum" className="whitespace-nowrap">
                    {date(tx.at)}
                  </TableCell>
                  <TableCell data-label="Art">{TX_LABELS[tx.type] ?? tx.type}</TableCell>
                  <TableCell data-label="Beschreibung">{tx.description}</TableCell>
                  <TableCell
                    data-label="Betrag"
                    className={`text-right ${tx.amount_usd < 0 ? "text-destructive" : ""}`}
                  >
                    {usd(tx.amount_usd)}
                  </TableCell>
                  <TableCell data-label="Saldo" className="text-right">
                    {usd(tx.balance_after_usd)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

// ---- Shop sales -----------------------------------------------------------------------------

const SALE_STATUS: Record<string, string> = {
  none: "Wartet auf Zahlung",
  provisioning: "Wird gekauft",
  ready: "Geliefert",
  needs_review: "Prüfen",
};

function SalesSection() {
  const load = useServerFn(getProxySalesFn);
  const query = useQuery({ queryKey: ["admin", "proxy-sales"], queryFn: () => load() });
  const retry = useAdminAction(useServerFn(retryProxyOrderFn), { success: "Proxys gekauft" });
  const sales = query.data ?? [];
  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-xl font-semibold">Shop-Verkäufe</h2>
      {query.isLoading && <Spinner />}
      {query.isError && (
        <div className="mt-3">
          <ErrorBox text="Die Shop-Verkäufe konnten nicht geladen werden." />
        </div>
      )}
      {query.data && sales.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Noch keine Proxy-Verkäufe im Shop.</p>
      )}
      {sales.length > 0 && (
        <div className="stack-table-wrap mt-3 overflow-x-auto">
          <Table className="stack-table">
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Käufer</TableHead>
                <TableHead>Tarif</TableHead>
                <TableHead>Preis</TableHead>
                <TableHead>Zahlung</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sales.map((sale) => (
                <TableRow key={sale.id}>
                  <TableCell data-label="Datum" className="whitespace-nowrap">
                    {date(sale.createdAt)}
                  </TableCell>
                  <TableCell data-label="Käufer" className="break-all">
                    {sale.buyerEmail}
                  </TableCell>
                  <TableCell data-label="Tarif">
                    {sale.label} × {sale.quantity}
                    {sale.supplierOrderId && (
                      <span className="block font-mono text-xs text-muted-foreground">
                        T7 #{sale.supplierOrderId}
                      </span>
                    )}
                  </TableCell>
                  <TableCell data-label="Preis">{formatMoney(sale.priceCents, "eur")}</TableCell>
                  <TableCell data-label="Zahlung">
                    {sale.paymentStatus === "paid"
                      ? "Bezahlt"
                      : sale.paymentStatus === "pending"
                        ? "Offen"
                        : sale.paymentStatus === "expired"
                          ? "Abgelaufen"
                          : "Fehlgeschlagen"}
                  </TableCell>
                  <TableCell data-label="Status">
                    {sale.paymentStatus === "paid"
                      ? (SALE_STATUS[sale.fulfillmentStatus] ?? sale.fulfillmentStatus)
                      : "–"}
                    {sale.errorMessage && (
                      <span className="block text-xs text-destructive">{sale.errorMessage}</span>
                    )}
                  </TableCell>
                  <TableCell className="stack-actions">
                    <div className="flex justify-end">
                      {sale.paymentStatus === "paid" && sale.fulfillmentStatus !== "ready" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={retry.isPending}
                          onClick={() => retry.mutate({ data: { id: sale.id } })}
                        >
                          Bereitstellen
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
