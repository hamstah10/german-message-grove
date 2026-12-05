import { useServerFn } from "@tanstack/react-start";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { fulfillmentBadge, paymentBadge, StatusBadge } from "@/components/status-badge";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deleteOrderFn, reissueLinkFn, retryOrderFn, revokeLinkFn, setOrderDetailsFn } from "@/lib/admin.functions";
import type { AdminOrder } from "@/lib/admin.server";
import { formatDateTime, formatProviderEur } from "@/lib/format";
import { checkOrderDelete, ORDER_NOTE_MAX, durationLabel, formatMoney, numberTypeLabel } from "@/lib/sms-rules";
import { useAdminAction } from "./use-admin-action";

export function OrdersTab({ orders, rate }: { orders: AdminOrder[]; rate: number | null }) {
  const [confirmOrder, setConfirmOrder] = useState<AdminOrder | null>(null);
  const [newLink, setNewLink] = useState<string | null>(null);
  const [editOrder, setEditOrder] = useState<AdminOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminOrder | null>(null);
  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  const deleteCheck = deleteTarget
    ? checkOrderDelete({ paymentStatus: deleteTarget.paymentStatus, fulfillmentStatus: deleteTarget.fulfillmentStatus, hasNumber: deleteTarget.providerNumberId != null })
    : null;

  const retry = useAdminAction(useServerFn(retryOrderFn), { success: "Nummer bereitgestellt" });
  const revoke = useAdminAction(useServerFn(revokeLinkFn), { success: "Link gesperrt" });
  const saveEmail = useAdminAction(useServerFn(setOrderDetailsFn), {
    success: "Bestellung gespeichert",
    onDone: () => setEditOrder(null),
  });
  const remove = useAdminAction(useServerFn(deleteOrderFn), { success: "Bestellung gelöscht" });
  const reissue = useAdminAction(useServerFn(reissueLinkFn), {
    success: "Neuer Link erstellt",
    onDone: (result) => setNewLink(`${window.location.origin}/n/${result.token}`),
  });

  if (orders.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-input bg-card p-10 text-center">
        <h2 className="text-lg font-semibold">Noch keine Bestellungen</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Sobald jemand eine Nummer kauft, erscheint die Bestellung hier.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="stack-table-wrap overflow-x-auto">
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead>Datum</TableHead>
              <TableHead>Käufer</TableHead>
              <TableHead>Bestellung</TableHead>
              <TableHead>Zahlung</TableHead>
              <TableHead>Nummer</TableHead>
              <TableHead className="text-right">Aktionen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order) => {
              const payment = paymentBadge(order.paymentStatus);
              const fulfillment = fulfillmentBadge(order.fulfillmentStatus);
              const canRetry =
                order.paymentStatus === "paid" &&
                (order.fulfillmentStatus === "needs_review" ||
                  order.fulfillmentStatus === "provisioning");
              return (
                <TableRow key={order.id}>
                  <TableCell data-label="Datum" className="whitespace-nowrap">
                    {formatDateTime(order.createdAt)}
                  </TableCell>
                  <TableCell data-label="Käufer" className="max-w-48">
                    <p className="@3xl:truncate">{order.buyerEmail}</p>
                    {order.note && (
                      <p className="mt-1 text-xs whitespace-pre-wrap break-words text-muted-foreground">
                        <span className="font-semibold">Notiz:</span> {order.note}
                      </p>
                    )}
                  </TableCell>
                  <TableCell data-label="Bestellung">
                    <p className="font-medium">{order.countryName}</p>
                    <p className="text-xs text-muted-foreground">
                      {numberTypeLabel(order.numberType)} · {durationLabel(order.duration)}
                    </p>
                  </TableCell>
                  <TableCell data-label="Zahlung">
                    <p className="font-medium">{formatMoney(order.priceCents, order.currency)}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <StatusBadge tone={payment.tone}>{payment.label}</StatusBadge>
                      {order.paymentProvider === "rampex" && (
                        <StatusBadge tone="neutral">Rampex</StatusBadge>
                      )}
                      {order.environment === "sandbox" && (
                        <StatusBadge tone="neutral">Test</StatusBadge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell data-label="Nummer">
                    {order.fulfillmentStatus !== "none" && (
                      <StatusBadge tone={fulfillment.tone}>{fulfillment.label}</StatusBadge>
                    )}
                    {order.phoneNumber && (
                      <p className="mt-1 font-mono text-xs">{order.phoneNumber}</p>
                    )}
                    {order.chargedUsd != null && (
                      <p className="text-xs text-muted-foreground">
                        Einkauf {formatProviderEur(order.chargedUsd, rate)}
                      </p>
                    )}
                    {order.errorMessage && order.fulfillmentStatus === "needs_review" && (
                      <p className="mt-1 max-w-56 text-xs text-destructive">{order.errorMessage}</p>
                    )}
                    {order.accessRevoked && (
                      <p className="mt-1 text-xs text-muted-foreground">Link gesperrt</p>
                    )}
                  </TableCell>
                  <TableCell className="stack-actions">
                    <div className="flex flex-wrap justify-end gap-2">
                      {canRetry && (
                        <Button size="sm" onClick={() => setConfirmOrder(order)}>
                          Bereitstellen
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reissue.isPending}
                        onClick={() => reissue.mutate({ data: { orderId: order.id } })}
                      >
                        Neuer Link
                      </Button>
                      {!order.accessRevoked && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => revoke.mutate({ data: { orderId: order.id } })}
                        >
                          Link sperren
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Bestellung von ${order.buyerEmail} bearbeiten`}
                        onClick={() => { setEmailProblem(null); setEditOrder(order); }}
                      >
                        <Pencil /> Bearbeiten
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        aria-label={`Bestellung von ${order.buyerEmail} löschen`}
                        disabled={remove.isPending}
                        onClick={() => setDeleteTarget(order)}
                      >
                        <Trash2 /> Löschen
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={confirmOrder !== null}
        onOpenChange={(open) => !open && setConfirmOrder(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Echte Nummer kaufen?</AlertDialogTitle>
            <AlertDialogDescription>
              Es wird jetzt eine Nummer aus {confirmOrder?.countryName} bei Temp Number gekauft und
              dein Guthaben dort belastet.
              {confirmOrder?.environment === "sandbox" &&
                " Diese Bestellung wurde nur mit einer Testzahlung bezahlt – du erhältst dafür kein echtes Geld."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmOrder) {
                  retry.mutate({ data: { orderId: confirmOrder.id, confirmRealPurchase: true } });
                }
                setConfirmOrder(null);
              }}
            >
              Nummer kaufen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={editOrder !== null} onOpenChange={(open) => !open && setEditOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bestellung bearbeiten</DialogTitle>
            <DialogDescription>
              {editOrder && `${editOrder.countryName} · ${numberTypeLabel(editOrder.numberType)} · ${durationLabel(editOrder.duration)} · ${formatMoney(editOrder.priceCents, editOrder.currency)}`}
              . Du kannst die E-Mail-Adresse des Käufers berichtigen und eine interne Notiz hinterlegen; Preis, Zahlung und Nummer bleiben, wie sie bestellt wurden.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!editOrder) return;
              const input = event.currentTarget.elements.namedItem("email");
              const email = input instanceof HTMLInputElement ? input.value.trim() : "";
              if (!input || !(input instanceof HTMLInputElement) || !input.checkValidity() || !email) {
                setEmailProblem("Bitte eine gültige E-Mail-Adresse eingeben.");
                return;
              }
              setEmailProblem(null);
              const noteField = event.currentTarget.elements.namedItem("note");
              const note = noteField instanceof HTMLTextAreaElement ? noteField.value : "";
              saveEmail.mutate({ data: { orderId: editOrder.id, email, note } });
            }}
            noValidate
          >
            <div className="space-y-2">
              <Label htmlFor="order-email">E-Mail-Adresse des Käufers</Label>
              <Input id="order-email" name="email" type="email" maxLength={255} required defaultValue={editOrder?.buyerEmail ?? ""} key={editOrder?.id ?? "none"} />
              {emailProblem && <p role="alert" className="text-sm text-destructive">{emailProblem}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="order-note">Interne Notiz</Label>
              <Textarea id="order-note" name="note" rows={4} maxLength={ORDER_NOTE_MAX} defaultValue={editOrder?.note ?? ""} key={editOrder?.id ?? "none"} />
              <p className="text-xs text-muted-foreground">Nur für dich sichtbar, der Käufer sieht sie nicht.</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOrder(null)}>Abbrechen</Button>
              <Button type="submit" disabled={saveEmail.isPending}>Speichern</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteCheck?.allowed === false ? "Löschen gerade nicht möglich" : "Bestellung endgültig löschen?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && `Bestellung von ${deleteTarget.buyerEmail} vom ${formatDateTime(deleteTarget.createdAt)}. `}
              {deleteCheck?.allowed === false ? deleteCheck.reason : `${deleteCheck?.warning ?? ""} Das lässt sich nicht rückgängig machen.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{deleteCheck?.allowed === false ? "Schließen" : "Abbrechen"}</AlertDialogCancel>
            {deleteCheck?.allowed && (
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (deleteTarget) remove.mutate({ data: { orderId: deleteTarget.id } });
                  setDeleteTarget(null);
                }}
              >
                Endgültig löschen
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={newLink !== null} onOpenChange={(open) => !open && setNewLink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neuer privater Link</DialogTitle>
            <DialogDescription>
              Der alte Link funktioniert nicht mehr. Dieser Link wird nur jetzt angezeigt – kopiere
              ihn und gib ihn dem Käufer.
            </DialogDescription>
          </DialogHeader>
          <p className="break-all rounded-md bg-secondary p-3 font-mono text-sm">{newLink}</p>
          {newLink && <CopyButton value={newLink} label="Link kopieren" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
