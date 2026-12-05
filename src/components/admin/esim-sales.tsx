import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { fulfillmentBadge, paymentBadge, StatusBadge } from "@/components/status-badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getAdminEsimSales, retryEsimOrderFn } from "@/lib/esim.functions";
import type { AdminEsimSale } from "@/lib/esim-orders.server";
import { esimPlanLabel, esimRetryAllowed } from "@/lib/esim-rules";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

/** eSIM sales made in the shop: payment, issue state and the owner's way to start a stuck issue again. */
export function EsimSales() {
  const load = useServerFn(getAdminEsimSales);
  const sales = useQuery({ queryKey: ["admin", "esim-sales"], queryFn: () => load() });
  const [confirm, setConfirm] = useState<AdminEsimSale | null>(null);
  const retry = useAdminAction(useServerFn(retryEsimOrderFn), { success: "eSIM bereitgestellt" });
  const rows = sales.data ?? [];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">eSIM-Verkäufe</h1>
      {sales.isPending && <p role="status" className="text-sm text-muted-foreground">Verkäufe werden geladen …</p>}
      {sales.isError && <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">Die Verkäufe konnten nicht geladen werden. Bitte aktualisiere die Seite.</p>}
      {sales.data && rows.length === 0 && (
        <div className="rounded-xl border border-dashed border-input bg-card p-10 text-center">
          <h2 className="text-lg font-semibold">Noch keine eSIM-Verkäufe</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sobald jemand im Shop eine eSIM bucht, erscheint der Verkauf hier.</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="stack-table-wrap overflow-x-auto">
            <Table className="stack-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead><TableHead>Käufer</TableHead><TableHead>Tarif</TableHead>
                  <TableHead>Zahlung</TableHead><TableHead>eSIM</TableHead><TableHead className="text-right">Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((sale) => {
                  const payment = paymentBadge(sale.paymentStatus);
                  const fulfillment = fulfillmentBadge(sale.fulfillmentStatus);
                  const canRetry = esimRetryAllowed(sale, new Date());
                  return (
                    <TableRow key={sale.id}>
                      <TableCell data-label="Datum" className="whitespace-nowrap">{formatDateTime(sale.createdAt)}</TableCell>
                      <TableCell data-label="Käufer" className="max-w-48 break-all">{sale.buyerEmail}</TableCell>
                      <TableCell data-label="Tarif">{esimPlanLabel(sale)}</TableCell>
                      <TableCell data-label="Zahlung">
                        <p className="font-medium">{formatMoney(sale.priceCents, "eur")}</p>
                        <p className="text-xs text-muted-foreground">Einkauf {formatMoney(sale.costCents, "eur")}</p>
                        <div className="mt-1"><StatusBadge tone={payment.tone}>{payment.label}</StatusBadge></div>
                      </TableCell>
                      <TableCell data-label="eSIM">
                        {sale.fulfillmentStatus !== "none" && <StatusBadge tone={fulfillment.tone}>{fulfillment.label}</StatusBadge>}
                        {sale.iccid && <p className="mt-1 break-all font-mono text-xs">{sale.iccid}</p>}
                        {sale.errorMessage && sale.fulfillmentStatus === "needs_review" && <p className="mt-1 max-w-56 text-xs text-destructive">{sale.errorMessage}</p>}
                      </TableCell>
                      <TableCell className="stack-actions">
                        <div className="flex flex-wrap justify-end gap-2">
                          {canRetry && <Button size="sm" disabled={retry.isPending} onClick={() => setConfirm(sale)}>Bereitstellen</Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>eSIM jetzt ausgeben?</AlertDialogTitle>
            <AlertDialogDescription>
              Zuerst wird geprüft, ob dein Partner für diese Bestellung schon eine eSIM ausgegeben hat. Nur wenn nicht, wird
              {confirm ? ` „${esimPlanLabel(confirm)}“` : " der Tarif"} neu gekauft und dein Partner-Guthaben mit etwa
              {confirm ? ` ${formatMoney(confirm.costCents, "eur")}` : ""} belastet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirm) retry.mutate({ data: { orderId: confirm.id, confirmRealPurchase: true } }); setConfirm(null); }}>
              eSIM ausgeben
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
