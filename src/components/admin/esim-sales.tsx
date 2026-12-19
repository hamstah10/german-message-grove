import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { fulfillmentBadge, paymentBadge, StatusBadge } from "@/components/status-badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { manualEsimSaleSchema, type ManualEsimSaleForm } from "@/lib/esim-account";
import { addManualEsimSaleFn, deleteManualEsimSaleFn, getAdminEsim, getAdminEsimSales, retryEsimOrderFn } from "@/lib/esim.functions";
import type { EsimVariant, ProviderId } from "@/lib/esim-providers/types";
import type { AdminEsimSale } from "@/lib/esim-orders.server";
import { esimPlanLabel, esimRetryAllowed } from "@/lib/esim-rules";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/sms-rules";

import { ProviderBadge, ProviderFilter, SandboxWarning, VariantSelect } from "./provider-badge";
import { useAdminAction } from "./use-admin-action";

/** eSIM sales made in the shop: payment, issue state and the owner's way to start a stuck issue again. */
/** With `locked`, the section belongs to one provider and the provider filter is hidden. */
export function EsimSales({ provider, locked = false }: { provider: ProviderId | undefined; locked?: boolean }) {
  const load = useServerFn(getAdminEsimSales);
  const loadEsim = useServerFn(getAdminEsim);
  // Same cached read as the tariff section; only tells whether real eSIMs of the second provider may be ordered.
  const esim = useQuery({ queryKey: ["admin", "esim"], queryFn: () => loadEsim() });
  const liveAllowed = esim.data?.firsty.liveAllowed ?? false;
  const [variant, setVariant] = useState<EsimVariant>("sandbox");
  const sales = useQuery({ queryKey: ["admin", "esim-sales"], queryFn: () => load() });
  const [confirm, setConfirm] = useState<AdminEsimSale | null>(null);
  const retry = useAdminAction(useServerFn(retryEsimOrderFn), { success: "eSIM bereitgestellt" });
  const addFn = useServerFn(addManualEsimSaleFn);
  const deleteFn = useServerFn(deleteManualEsimSaleFn);
  const form = useRef<HTMLFormElement>(null);
  const [adding, setAdding] = useState(false);
  const [removal, setRemoval] = useState<AdminEsimSale | null>(null);
  const add = useAdminAction((input: ManualEsimSaleForm) => addFn({ data: input }), { success: "Verkauf eingetragen.", onDone: () => { form.current?.reset(); setAdding(false); } });
  const remove = useAdminAction((id: string) => deleteFn({ data: { id } }), { success: "Verkauf gelöscht.", onDone: () => setRemoval(null) });
  const all = sales.data ?? [];
  const rows = provider ? all.filter((sale) => sale.provider === provider) : all;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? "");
    // Sent as typed; the server runs the same check and turns the text into values.
    const input: ManualEsimSaleForm = { buyer: read("buyer"), region: read("region"), days: read("days"), gb: read("gb"), priceCents: read("price"), costCents: read("cost"), iccid: read("iccid"), soldOn: read("soldOn") };
    const parsed = manualEsimSaleSchema.safeParse(input);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    add.mutate(input);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="min-w-0 text-2xl font-bold sm:text-3xl">eSIM-Verkäufe</h1>
        {!adding && <Button onClick={() => setAdding(true)}><Plus /> Verkauf hinzufügen</Button>}
      </div>
      {adding && (
        <form ref={form} onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Verkauf von Hand eintragen">
          <p className="text-sm leading-relaxed text-muted-foreground sm:col-span-2 lg:col-span-4">Für Verkäufe außerhalb des Shops, z. B. bar oder per Überweisung. Der Eintrag gilt als bezahlt und erledigt; beim Partner wird dadurch nichts gekauft.</p>
          <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor="sale-buyer">Käufer (Name oder E-Mail)</Label><Input id="sale-buyer" name="buyer" required maxLength={254} autoComplete="off" /></div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="sale-region">Reiseziel</Label>
            <select id="sale-region" name="region" defaultValue="de" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="de">Deutschland</option><option value="eu">Europa</option>
            </select>
          </div>
          <div className="min-w-0 space-y-1.5"><Label htmlFor="sale-date">Verkauft am (leer = heute)</Label><Input id="sale-date" name="soldOn" type="date" /></div>
          <div className="min-w-0 space-y-1.5"><Label htmlFor="sale-gb">Datenvolumen in GB (leer = unbegrenzt)</Label><Input id="sale-gb" name="gb" inputMode="decimal" maxLength={7} autoComplete="off" /></div>
          <div className="min-w-0 space-y-1.5"><Label htmlFor="sale-days">Laufzeit in Tagen</Label><Input id="sale-days" name="days" required inputMode="numeric" maxLength={3} autoComplete="off" /></div>
          <div className="min-w-0 space-y-1.5"><Label htmlFor="sale-price">Verkaufspreis in €</Label><Input id="sale-price" name="price" required inputMode="decimal" maxLength={9} placeholder="z. B. 20" autoComplete="off" /></div>
          <div className="min-w-0 space-y-1.5"><Label htmlFor="sale-cost">Einkaufspreis in € (optional)</Label><Input id="sale-cost" name="cost" inputMode="decimal" maxLength={9} autoComplete="off" /></div>
          <div className="min-w-0 space-y-1.5 sm:col-span-2 lg:col-span-4"><Label htmlFor="sale-iccid">ICCID (optional)</Label><Input id="sale-iccid" name="iccid" inputMode="numeric" maxLength={30} placeholder="18–22 Ziffern" autoComplete="off" /></div>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit" disabled={add.isPending}>Verkauf speichern</Button>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Abbrechen</Button>
          </div>
        </form>
      )}
      {sales.isPending && <p role="status" className="text-sm text-muted-foreground">Verkäufe werden geladen …</p>}
      {sales.isError && <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">Die Verkäufe konnten nicht geladen werden. Bitte aktualisiere die Seite.</p>}
      {!locked && all.length > 0 && <ProviderFilter id="esim-sales-provider" value={provider} />}
      {all.length > 0 && rows.length === 0 && <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">Keine Verkäufe für diesen Provider.</p>}
      {sales.data && all.length === 0 && (
        <div className="rounded-xl border border-dashed border-input bg-card p-10 text-center">
          <h2 className="text-lg font-semibold">Noch keine eSIM-Verkäufe</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sobald jemand im Shop eine eSIM bucht, erscheint der Verkauf hier. Verkäufe außerhalb des Shops trägst du oben selbst ein.</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="stack-table-wrap overflow-x-auto">
            <Table className="stack-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead><TableHead>Käufer</TableHead><TableHead>Tarif</TableHead><TableHead>Provider</TableHead>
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
                      <TableCell data-label="Käufer" className="max-w-48 break-all">
                        {sale.buyerEmail}
                        {sale.manual && <p className="mt-1 break-normal text-xs text-muted-foreground">Von Hand eingetragen</p>}
                      </TableCell>
                      <TableCell data-label="Tarif">{esimPlanLabel(sale)}</TableCell>
                      <TableCell data-label="Provider">{sale.manual ? <span className="text-xs text-muted-foreground">–</span> : <ProviderBadge provider={sale.provider} variant={sale.variant} />}</TableCell>
                      <TableCell data-label="Zahlung">
                        <p className="font-medium">{formatMoney(sale.priceCents, "eur")}</p>
                        <p className="text-xs text-muted-foreground">Einkauf {formatMoney(sale.costCents, "eur")}</p>
                        <div className="mt-1"><StatusBadge tone={payment.tone}>{payment.label}</StatusBadge></div>
                      </TableCell>
                      <TableCell data-label="eSIM">
                        {sale.fulfillmentStatus !== "none" && <StatusBadge tone={fulfillment.tone}>{fulfillment.label}</StatusBadge>}
                        {sale.iccid && <p className="mt-1 break-all font-mono text-xs">{sale.iccid}</p>}
                        {sale.errorMessage && sale.fulfillmentStatus === "needs_review" && <p className="mt-1 max-w-56 text-xs text-destructive">{sale.errorMessage}</p>}
                        {sale.provider === "firsty" && sale.variant === "sandbox" && sale.fulfillmentStatus === "ready" && <SandboxWarning className="mt-2 max-w-72 text-xs" />}
                      </TableCell>
                      <TableCell className="stack-actions">
                        <div className="flex flex-wrap justify-end gap-2">
                          {canRetry && <Button size="sm" disabled={retry.isPending} onClick={() => { setVariant("sandbox"); setConfirm(sale); }}>Bereitstellen</Button>}
                          {sale.manual && <Button size="sm" variant="ghost" onClick={() => setRemoval(sale)}><Trash2 /> Löschen</Button>}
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

      <AlertDialog open={removal !== null} onOpenChange={(open) => !open && setRemoval(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Verkauf löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Der von Hand eingetragene Verkauf{removal ? ` „${esimPlanLabel(removal)}“ an ${removal.buyerEmail}` : ""} wird aus der Liste entfernt. An der eSIM selbst ändert sich nichts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); if (removal) remove.mutate(removal.id); }}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
          {confirm?.provider === "firsty" && (
            <div className="space-y-3">
              <VariantSelect id="esim-retry-variant" value={variant} onChange={setVariant} liveAllowed={liveAllowed} />
              {variant === "sandbox" && <SandboxWarning />}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirm) retry.mutate({ data: { orderId: confirm.id, confirmRealPurchase: true, ...(confirm.provider === "firsty" ? { variant } : {}) } }); setConfirm(null); }}>
              eSIM ausgeben
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
