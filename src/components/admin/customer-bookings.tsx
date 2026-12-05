import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { paymentBadge, fulfillmentBadge, StatusBadge } from "@/components/status-badge";
import type { AdminOrder } from "@/lib/admin.server";
import type { OwnCustomer } from "@/lib/esim-account";
import { bookingBelongsToCustomer } from "@/lib/customer-bookings";
import { getAdminEsimSales } from "@/lib/esim.functions";
import { esimPlanLabel } from "@/lib/esim-rules";
import { formatDateTime } from "@/lib/format";
import { durationLabel, formatMoney, numberTypeLabel } from "@/lib/sms-rules";

export function CustomerBookings({ customer, customers, orders }: { customer: OwnCustomer; customers: OwnCustomer[]; orders: AdminOrder[] }) {
  const load = useServerFn(getAdminEsimSales);
  const sales = useQuery({ queryKey: ["admin", "esim-sales"], queryFn: () => load(), refetchOnWindowFocus: false });
  const bookings = [
    ...orders.filter((order) => bookingBelongsToCustomer(order, customer, customers)).map((order) => ({ ...order, product: "SMS Nummer", label: `${order.countryName} · ${numberTypeLabel(order.numberType)} · ${durationLabel(order.duration)}`, identifier: order.phoneNumber, section: "bestellungen", manual: false })),
    ...(sales.data ?? []).filter((sale) => bookingBelongsToCustomer(sale, customer, customers)).map((sale) => ({ ...sale, product: "eSIM", label: esimPlanLabel(sale), currency: "eur", identifier: sale.iccid, section: "esim-bestellungen" })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <section className="min-w-0 space-y-4" aria-label="Buchungen des Kunden">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Receipt className="size-5 text-primary" /> Buchungen <span className="text-muted-foreground">({bookings.length})</span></h2><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" asChild><Link to="/admin" search={{ bereich: "bestellungen" }}>SMS-Bestellungen</Link></Button><Button variant="outline" size="sm" asChild><Link to="/admin" search={{ bereich: "esim-bestellungen" }}>eSIM-Verkäufe</Link></Button></div></div>
    {sales.isPending && <p role="status" className="text-sm text-muted-foreground">eSIM-Buchungen werden geladen …</p>}
    {sales.isError && <p role="alert" className="text-sm text-destructive">eSIM-Buchungen konnten nicht geladen werden.</p>}
    {bookings.length > 0 ? <div className="stack-table-wrap rounded-lg border border-border bg-card p-4"><table className="stack-table w-full table-fixed text-sm" aria-label="Kundenbuchungen"><thead className="border-b border-border"><tr>{["Datum", "Produkt & Tarif", "Betrag", "Zahlung", "Bereitstellung", "Aktionen"].map((label) => <th key={label} className="px-2 py-3 text-left font-semibold" scope="col">{label}</th>)}</tr></thead><tbody>{bookings.map((booking) => { const payment = paymentBadge(booking.paymentStatus); const state = fulfillmentBadge(booking.fulfillmentStatus); return <tr key={`${booking.product}-${booking.id}`} className="border-b border-border last:border-b-0"><td data-label="Datum" className="px-2 py-4 align-top">{formatDateTime(booking.createdAt)}</td><td data-label="Tarif" className="break-words px-2 py-4 align-top"><p className="font-semibold">{booking.product}</p><p className="mt-1">{booking.label}</p>{booking.identifier && <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{booking.identifier}</p>}<p className="mt-1 text-xs text-muted-foreground">{booking.manual ? "Manueller Verkauf" : "Shop-Bestellung"}</p></td><td data-label="Betrag" className="px-2 py-4 align-top font-semibold">{formatMoney(booking.priceCents, booking.currency)}</td><td data-label="Zahlung" className="px-2 py-4 align-top"><StatusBadge tone={payment.tone}>{payment.label}</StatusBadge></td><td data-label="Status" className="px-2 py-4 align-top"><StatusBadge tone={state.tone}>{state.label}</StatusBadge></td><td data-label="Aktionen" className="stack-actions px-2 py-4 align-top"><div><Button variant="outline" size="sm" asChild><Link to="/admin" search={{ bereich: booking.section }}>Verwalten</Link></Button></div></td></tr>; })}</tbody></table></div> : !sales.isPending && <div className="border-y border-border py-12 text-center"><Receipt className="mx-auto mb-3 size-8 text-muted-foreground" /><p className="font-semibold">Keine zugeordneten Buchungen</p><p className="mt-1 text-sm text-muted-foreground">Offene Kundenaufträge stehen unter Wünsche.</p></div>}
    <p className="text-xs leading-relaxed text-muted-foreground">Abgleich über eingetragene ICCID oder Telefonnummer, eindeutige E-Mail und bei manuellen Verkäufen einen eindeutigen Namen. Berücksichtigt werden die jeweils neuesten 200 SMS-Bestellungen und eSIM-Verkäufe; dies ist kein vollständiger Buchungsnachweis.</p>
  </section>;
}