import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, MessageSquareText, Smartphone, Wallet } from "lucide-react";

import { customerOrderKindLabel, customerRequestLabel, formatEsimDate, type OwnCustomer } from "@/lib/esim-account";
import { topupIncomeTotals } from "@/lib/customer-credit";
import { getAdminEsim, getAdminEsimSales, getOwnEsimCustomers, getTopupIncome } from "@/lib/esim.functions";
import { formatMoney } from "@/lib/sms-rules";
import { formatPaysafeCode } from "@/lib/customer-credit";
import { CopyButton } from "@/components/copy-button";

const SOON_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_WISHES = 8;
const MAX_INCOME = 5;

interface WishItem { key: string; customerId: string; customer: string; text: string; at: string | null; view?: string }

/** Everything customers are waiting for: extend/cancel wishes, new orders and handed-in paysafe codes, newest first. */
function openWishes(customers: OwnCustomer[]): WishItem[] {
  const items = customers.flatMap((customer): WishItem[] => {
    const base = { customerId: customer.id, customer: customer.name };
    return [
      ...customer.esims.flatMap((sim) => (sim.request ? [{ ...base, key: sim.id, text: `${customerRequestLabel(sim.request)} · eSIM ${sim.planLabel ?? sim.iccid}`, at: sim.requestedAt, view: "wuensche" }] : [])),
      ...customer.numbers.flatMap((number) => (number.request ? [{ ...base, key: number.id, text: `${customerRequestLabel(number.request)} · SMS Nummer ${number.phoneNumber}`, at: number.requestedAt, view: "wuensche" }] : [])),
      ...customer.orders.map((order) => ({ ...base, key: order.id, text: `${customerOrderKindLabel(order.kind)} gewünscht: ${order.itemLabel}`, at: order.createdAt, view: "wuensche" })),
      ...customer.topups.map((topup) => ({ ...base, key: topup.id, text: `Aufladung per Paysafe-Code · ${formatMoney(topup.amountCents, "eur")}`, at: topup.createdAt })),
    ];
  });
  return items.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
}

const cardClass = "rounded-xl border border-border bg-card shadow-card";
const labelClass = "flex items-center gap-2.5 text-sm font-semibold";
const iconClass = "flex size-8 items-center justify-center rounded-lg bg-secondary text-ink-soft";
const moreClass = "inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline";

/** Dashboard cards for what customers asked for and how the eSIM side stands. Reads the same data as the customer and eSIM sections. */
export function DashboardOverview() {
  const loadCustomers = useServerFn(getOwnEsimCustomers);
  const loadSales = useServerFn(getAdminEsimSales);
  const loadEsim = useServerFn(getAdminEsim);
  const customers = useQuery({ queryKey: ["admin", "esim-own-customers"], queryFn: () => loadCustomers(), refetchOnWindowFocus: false });
  const sales = useQuery({ queryKey: ["admin", "esim-sales"], queryFn: () => loadSales() });
  const esim = useQuery({ queryKey: ["admin", "esim"], queryFn: () => loadEsim() });

  const loadIncome = useServerFn(getTopupIncome);
  const income = useQuery({ queryKey: ["admin", "topup-income"], queryFn: () => loadIncome() });
  const incomeEntries = income.data?.entries ?? [];
  const incomeTotals = topupIncomeTotals(incomeEntries, new Date());
  const openTopups = (customers.data ?? []).reduce((sum, customer) => sum + customer.topups.length, 0);
  const pendingTopups = (customers.data ?? []).flatMap((customer) => customer.topups.map((topup) => ({ ...topup, customerId: customer.id, customerName: customer.name }))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const wishes = openWishes(customers.data ?? []);
  const now = Date.now();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const sims = (customers.data ?? []).flatMap((customer) => customer.esims);
  const expiring = sims.filter((sim) => {
    if (!sim.validUntil) return false;
    const left = new Date(`${sim.validUntil}T23:59:59`).getTime() - now;
    return left >= 0 && left < SOON_MS;
  }).length;
  const paidThisMonth = (sales.data ?? []).filter((sale) => sale.paymentStatus === "paid" && new Date(sale.createdAt).getTime() >= monthStart);
  const stuck = (sales.data ?? []).filter((sale) => sale.paymentStatus === "paid" && sale.fulfillmentStatus !== "ready").length;
  const visiblePlans = esim.data ? esim.data.plans.filter((plan) => !plan.hidden).length : null;
  const figure = (ready: boolean, value: string | number) => (ready ? value : "–");
  const figures = [
    { label: "eSIMs bei Kunden", value: figure(customers.isSuccess, sims.length) },
    { label: "Laufen in 7 Tagen ab", value: figure(customers.isSuccess, expiring) },
    { label: "Verkäufe diesen Monat", value: figure(sales.isSuccess, paidThisMonth.length) },
    { label: "Einnahmen diesen Monat", value: figure(sales.isSuccess, formatMoney(paidThisMonth.reduce((sum, sale) => sum + sale.priceCents, 0), "eur")) },
    { label: "Sichtbare Tarife", value: figure(visiblePlans !== null, visiblePlans ?? 0) },
    { label: "Tarifquelle", value: figure(esim.isSuccess, esim.data?.demo ? "Beispieldaten" : "Live") },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <section className={cardClass} aria-labelledby="dashboard-wishes">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="dashboard-wishes" className={labelClass}><span className={iconClass}><MessageSquareText className="size-4" /></span>Offene Kundenwünsche{customers.isSuccess ? ` (${wishes.length})` : ""}</h2>
          <Link to="/admin" search={{ bereich: "kunden" }} className={moreClass}>Kunden <ArrowRight className="size-4" /></Link>
        </div>
        {customers.isPending && <p role="status" className="px-5 py-4 text-sm text-muted-foreground">Wird geladen …</p>}
        {customers.isError && <p role="alert" className="px-5 py-4 text-sm text-destructive">Die Kundenwünsche konnten nicht geladen werden.</p>}
        {customers.isSuccess && wishes.length === 0 && <p className="px-5 py-4 text-sm text-muted-foreground">Keine offenen Wünsche, Aufträge oder Aufladungen.</p>}
        {wishes.length > 0 && (
          <ul className="divide-y divide-border" aria-label="Offene Kundenwünsche">
            {wishes.slice(0, MAX_WISHES).map((wish) => (
              <li key={wish.key}>
                <Link to="/admin" search={{ bereich: "kunden", kunde: wish.customerId, ...(wish.view ? { ansicht: wish.view } : {}) }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 hover:bg-secondary/60">
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold">{wish.text}</span>
                    <span className="block truncate text-xs text-muted-foreground">{wish.customer}{wish.at ? ` · ${formatEsimDate(wish.at)}` : ""}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {wishes.length > MAX_WISHES && <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">Angezeigt werden die {MAX_WISHES} neuesten von {wishes.length}.</p>}
      </section>

      <section className={cardClass} aria-labelledby="dashboard-esim">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="dashboard-esim" className={labelClass}><span className={iconClass}><Smartphone className="size-4" /></span>eSIM</h2>
          <Link to="/admin" search={{ bereich: "esim-bestellungen" }} className={moreClass}>Verkäufe <ArrowRight className="size-4" /></Link>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-5 sm:grid-cols-3">
          {figures.map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{item.label}</dt>
              <dd className="mt-1 break-words text-lg font-semibold tabular-nums">{item.value}</dd>
            </div>
          ))}
        </dl>
        {stuck > 0 && (
          <p role="status" className="border-t border-border px-5 py-3 text-sm font-medium">
            {stuck === 1 ? "1 bezahlter eSIM-Verkauf wartet" : `${stuck} bezahlte eSIM-Verkäufe warten`} noch auf die Bereitstellung.
          </p>
        )}
        {esim.data?.demo && <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">Der Partnerzugang ist noch nicht verbunden: Tarife sind Beispieldaten, Verkäufe im Shop sind aus.</p>}
        {(sales.isError || esim.isError) && <p role="alert" className="border-t border-border px-5 py-3 text-sm text-destructive">Ein Teil der eSIM-Daten konnte nicht geladen werden.</p>}
      </section>

      <section className={`${cardClass} lg:col-span-2`} aria-labelledby="dashboard-topups">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="dashboard-topups" className={labelClass}><span className={iconClass}><Wallet className="size-4" /></span>Paysafe-Aufladungen</h2>
          <Link to="/admin" search={{ bereich: "kunden" }} className={moreClass}>Kunden <ArrowRight className="size-4" /></Link>
        </div>
        {income.isError && <p role="alert" className="px-5 py-4 text-sm text-destructive">Die Aufladungen konnten nicht geladen werden.</p>}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-5 sm:grid-cols-4">
          {[
            { label: "Gebucht diesen Monat", value: figure(income.isSuccess, formatMoney(incomeTotals.monthCents, "eur")) },
            { label: "Buchungen diesen Monat", value: figure(income.isSuccess, incomeTotals.monthCount) },
            { label: "Gebucht insgesamt", value: figure(income.isSuccess, formatMoney(incomeTotals.totalCents, "eur")) },
            { label: "Noch nicht gebucht", value: figure(customers.isSuccess, openTopups) },
          ].map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{item.label}</dt>
              <dd className="mt-1 break-words text-lg font-semibold tabular-nums">{item.value}</dd>
            </div>
          ))}
        </dl>
        {pendingTopups.length > 0 && <div className="border-t border-border px-5 py-4">
          <h3 className="text-sm font-semibold">Eingereichte Codes · noch nicht gebucht</h3>
          <ul className="mt-2 divide-y divide-border" aria-label="Offene Paysafe-Codes">
            {pendingTopups.map((topup) => <li key={topup.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <Link to="/admin" search={{ bereich: "kunden", kunde: topup.customerId, ansicht: "buchungen" }} className="break-words text-sm font-semibold text-primary hover:underline">{topup.customerName}</Link>
                <p className="mt-1 break-words font-mono text-base font-semibold" aria-label="Vollständiger Paysafe-Code">{formatPaysafeCode(topup.code)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatMoney(topup.amountCents, "eur")} angegeben · {formatEsimDate(topup.createdAt)}</p>
              </div>
              <CopyButton value={topup.code} label="Paysafe-Code kopieren" />
            </li>)}
          </ul>
        </div>}
        {incomeEntries.length > 0 && (
          <ul className="divide-y divide-border border-t border-border" aria-label="Neueste gebuchte Aufladungen">
            {incomeEntries.slice(0, MAX_INCOME).map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{entry.customerName}</span>
                  <span className="block break-words font-mono">{entry.code ? formatPaysafeCode(entry.code) : `Code endet auf ${entry.codeEnd}`}</span>
                  <span className="block text-xs text-muted-foreground">Gebucht {formatEsimDate(entry.bookedAt)} · {entry.redeemedAt ? "Als eingelöst markiert" : entry.code ? "Einlösung noch offen" : "Einlösestatus unbekannt"}</span>
                </span>
                <span className="flex items-center gap-3">{entry.code && <CopyButton value={entry.code} label="Paysafe-Code kopieren" />}<span className="font-semibold tabular-nums text-signal-strong">+{formatMoney(entry.amountCents, "eur")}</span></span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
          Gezählt werden deine Buchungen – unabhängig davon, ob du die Codes bereits eingelöst hast. Eingereichte, noch nicht gebuchte Codes zählen nicht. Die Aufladungen stehen getrennt von den Shop-Einnahmen, weil mit Guthaben bezahlte Käufe sonst doppelt zählen würden.{income.data?.truncated ? " Berücksichtigt sind die 1.000 neuesten Buchungen." : ""}
        </p>
      </section>
    </div>
  );
}
