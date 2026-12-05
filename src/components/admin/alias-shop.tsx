import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw } from "lucide-react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ALIAS_DURATIONS, aliasDurationLabel, parseAliasPrice, type AdminAliasOrder } from "@/lib/alias-email";
import { getAliasOrdersFn, getAliasShopFn, retryAliasOrderFn, setAliasPriceFn } from "@/lib/alias-email.functions";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

function orderBadge(order: AdminAliasOrder): { tone: "good" | "wait" | "bad" | "neutral"; label: string } {
  if (order.paymentStatus === "pending") return { tone: "wait", label: "Wartet auf Zahlung" };
  if (order.paymentStatus !== "paid") return { tone: "neutral", label: "Nicht bezahlt" };
  if (order.fulfillmentStatus === "ready") return order.address ? { tone: "good", label: "Bereitgestellt" } : { tone: "neutral", label: "Abgelaufen" };
  if (order.fulfillmentStatus === "needs_review") return { tone: "bad", label: "Bitte prüfen" };
  return { tone: "wait", label: "Wird eingerichtet" };
}

/** Shop side of Alias E-Mail: the owner's price per run time and the bookings from the page. */
export function AliasShop() {
  const loadShop = useServerFn(getAliasShopFn);
  const loadOrders = useServerFn(getAliasOrdersFn);
  const shop = useQuery({ queryKey: ["admin", "alias-shop"], queryFn: () => loadShop() });
  const orders = useQuery({ queryKey: ["admin", "alias-orders"], queryFn: () => loadOrders() });
  const savePrice = useAdminAction(useServerFn(setAliasPriceFn), { success: "Preis gespeichert." });
  const retry = useAdminAction(useServerFn(retryAliasOrderFn), { success: "Adresse bereitgestellt." });

  function submitPrice(event: FormEvent<HTMLFormElement>, durationHours: number) {
    event.preventDefault();
    const parsed = parseAliasPrice(String(new FormData(event.currentTarget).get("price") ?? ""));
    if (!parsed.ok) { toast.error(parsed.error); return; }
    savePrice.mutate({ data: { durationHours, priceCents: parsed.priceCents } });
  }

  return (
    <>
      <section className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-labelledby="alias-prices-heading">
        <h2 id="alias-prices-heading" className="text-lg font-bold">Preise im Shop</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Eine Laufzeit ist auf der Seite „Alias E-Mail“ buchbar, sobald sie einen Preis hat. Leeres Feld speichern nimmt sie aus dem Shop.
        </p>
        {shop.data && !shop.data.bookable && shop.data.offers.length > 0 && (
          <p role="status" className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">Die Buchung ist gerade aus, weil der Alias-Server oder die Bezahlung nicht verbunden ist.</p>
        )}
        {shop.isLoading && <div className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-ink-soft" /></div>}
        {shop.data && (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ALIAS_DURATIONS.map((entry) => {
              const price = shop.data.offers.find((offer) => offer.durationHours === entry.hours)?.priceCents ?? null;
              return (
                <li key={entry.hours} className="rounded-md border border-border p-3">
                  <form key={price ?? "none"} onSubmit={(event) => submitPrice(event, entry.hours)} className="flex items-end gap-2">
                    <label className="min-w-0 flex-1 text-sm font-medium">
                      {entry.label}
                      <span className="mt-1 flex items-center gap-1.5">
                        <Input name="price" inputMode="decimal" autoComplete="off" placeholder="nicht buchbar" defaultValue={price === null ? "" : (price / 100).toFixed(2).replace(".", ",")} className="h-9" />
                        <span className="text-sm text-muted-foreground">€</span>
                      </span>
                    </label>
                    <Button type="submit" size="sm" variant="outline" disabled={savePrice.isPending}>Speichern</Button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-labelledby="alias-orders-heading">
        <h2 id="alias-orders-heading" className="text-lg font-bold">Buchungen aus dem Shop</h2>
        {orders.isLoading && <div className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-ink-soft" /></div>}
        {orders.isError && <p role="alert" className="mt-3 text-sm text-destructive">Die Buchungen konnten nicht geladen werden.</p>}
        {orders.data?.length === 0 && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Noch keine Buchung.</p>}
        {orders.data && orders.data.length > 0 && (
          <div className="stack-table-wrap mt-4 overflow-x-auto">
            <Table className="stack-table" aria-label="Alias-Buchungen">
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead><TableHead>Käufer</TableHead><TableHead>Laufzeit</TableHead><TableHead>Preis</TableHead>
                  <TableHead>Status</TableHead><TableHead>Adresse</TableHead><TableHead className="text-right">Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.data.map((order) => {
                  const badge = orderBadge(order);
                  const canRetry = order.paymentStatus === "paid" && (order.fulfillmentStatus === "needs_review" || order.fulfillmentStatus === "provisioning");
                  return (
                    <TableRow key={order.id}>
                      <TableCell data-label="Datum" className="whitespace-nowrap">{formatDateTime(order.createdAt)}</TableCell>
                      <TableCell data-label="Käufer" className="break-all">{order.buyerEmail}</TableCell>
                      <TableCell data-label="Laufzeit">{aliasDurationLabel(order.durationHours)}</TableCell>
                      <TableCell data-label="Preis" className="whitespace-nowrap">{formatMoney(order.priceCents, "eur")}</TableCell>
                      <TableCell data-label="Status">
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                        {order.errorMessage && order.fulfillmentStatus === "needs_review" && <p className="mt-1 max-w-64 text-xs text-muted-foreground">{order.errorMessage}</p>}
                      </TableCell>
                      <TableCell data-label="Adresse" className="break-all font-mono text-sm">{order.address ?? "–"}</TableCell>
                      <TableCell className="stack-actions">
                        {canRetry && (
                          <div className="flex justify-end">
                            <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate({ data: { orderId: order.id } })}>
                              {retry.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Bereitstellen
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </>
  );
}
