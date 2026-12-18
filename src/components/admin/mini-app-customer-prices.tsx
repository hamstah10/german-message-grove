import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getOwnEsimCustomers } from "@/lib/esim.functions";
import {
  parseCustomerPricesForm,
  releasedNumbers,
  type MiniAppReleasedNumber,
  type MiniAppService,
} from "@/lib/mini-app-services";
import {
  deleteMiniAppCustomerPricesFn,
  getMiniAppAllowListFn,
  getMiniAppCustomerPricesFn,
  getMiniAppServicesFn,
  saveMiniAppCustomerPricesFn,
} from "@/lib/mini-app-services.functions";
import { formatMoney } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

const standardPrice = (service: MiniAppService) =>
  service.priceCents === null ? "auf Anfrage" : formatMoney(service.priceCents, "eur");

/**
 * Phone numbers that may use the Mini App, each with a customer from the owner's customer list and optional own prices.
 * With `customerId` only that customer's numbers are shown, for the customer's own page.
 */
export function MiniAppCustomerPricesCard({ customerId }: { customerId?: string }) {
  const loadEntries = useServerFn(getMiniAppCustomerPricesFn);
  const loadAllowList = useServerFn(getMiniAppAllowListFn);
  const loadCustomers = useServerFn(getOwnEsimCustomers);
  const loadServices = useServerFn(getMiniAppServicesFn);
  const entries = useQuery({
    queryKey: ["admin", "mini-app-customer-prices"],
    queryFn: () => loadEntries(),
  });
  const allowList = useQuery({
    queryKey: ["admin", "mini-app-allow-list"],
    queryFn: () => loadAllowList(),
  });
  const customers = useQuery({
    queryKey: ["admin", "esim-own-customers"],
    queryFn: () => loadCustomers(),
    refetchOnWindowFocus: false,
  });
  const servicesQuery = useQuery({
    queryKey: ["admin", "mini-app-services"],
    queryFn: () => loadServices(),
  });
  const services = servicesQuery.data ?? [];
  const [editing, setEditing] = useState<MiniAppReleasedNumber | "new" | null>(null);
  const save = useAdminAction(useServerFn(saveMiniAppCustomerPricesFn), {
    success: "Nummer gespeichert.",
    onDone: () => setEditing(null),
  });
  const remove = useAdminAction(useServerFn(deleteMiniAppCustomerPricesFn), {
    success: "Eintrag gelöscht.",
  });
  const current = editing === "new" ? null : editing;
  const loading = entries.isLoading || customers.isLoading || servicesQuery.isLoading;
  const failed = entries.isError || customers.isError || servicesQuery.isError;
  const ready = entries.data && customers.data && servicesQuery.data;
  const names = new Map(customers.data?.map((customer) => [customer.id, customer.name]));
  const numbers = ready
    ? releasedNumbers(entries.data, allowList.data ?? [], customers.data).filter(
        (number) => !customerId || number.customerId === customerId,
      )
    : [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "");
    const parsed = parseCustomerPricesForm(
      { phone: current?.phone ?? text("phone"), customerId: text("customer") },
      services.map(({ id, name }) => ({ id, name, price: text(`price-${id}`) })),
    );
    if (!parsed.ok) {
      toast.error(parsed.error);
      return;
    }
    const { ok: _ok, ...values } = parsed;
    save.mutate({ data: { ...values, isNew: !current?.stored } });
  }

  return (
    <section
      className="rounded-lg border border-border bg-card p-4 sm:p-5"
      aria-labelledby="mini-app-prices-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="mini-app-prices-heading" className="text-lg font-bold">
            Freigegebene Nummern
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Mit diesen Telefonnummern können Kunden die Mini-App nutzen. Auf Wunsch gelten für eine
            Nummer eigene Preise.
          </p>
        </div>
        <Button size="sm" disabled={!ready} onClick={() => setEditing("new")}>
          <Plus /> Nummer freigeben
        </Button>
      </div>

      {loading && (
        <div className="flex justify-center py-12">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {failed && (
        <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die Nummern konnten nicht geladen werden. Bitte versuche es erneut.
        </p>
      )}
      {allowList.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Die über installFUX freigegebenen Nummern konnten nicht geladen werden und fehlen hier.
        </p>
      )}
      {ready && !allowList.isLoading && numbers.length === 0 && (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          Noch keine Nummer freigegeben.
        </p>
      )}
      {numbers.length > 0 && (
        <div className="stack-table-wrap mt-5 overflow-x-auto">
          <Table className="stack-table" aria-label="Freigegebene Nummern">
            <TableHeader>
              <TableRow>
                <TableHead>Kunde</TableHead>
                <TableHead>Nummer</TableHead>
                <TableHead>Eigene Preise</TableHead>
                <TableHead className="text-right">Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {numbers.map((number) => {
                const own = services.filter((service) => number.prices[service.id] !== undefined);
                return (
                  <TableRow key={number.phone}>
                    <TableCell data-label="Kunde">
                      {number.customerId ? (
                        <Link
                          to="/admin"
                          search={{
                            bereich: "kunden",
                            kunde: number.customerId,
                            ansicht: "mini-app",
                          }}
                          className="font-semibold text-primary underline-offset-4 hover:underline"
                        >
                          {names.get(number.customerId)}
                        </Link>
                      ) : (
                        <>
                          <p>{number.label || "–"}</p>
                          <p className="text-sm text-destructive">
                            {number.installfux
                              ? "Kein Kunde zugeordnet"
                              : "Kein Kunde zugeordnet, daher kein Zugang"}
                          </p>
                        </>
                      )}
                    </TableCell>
                    <TableCell data-label="Nummer">
                      <p className="whitespace-nowrap">+{number.phone}</p>
                      {number.installfux && (
                        <p className="text-sm text-ink-soft">über installFUX freigegeben</p>
                      )}
                    </TableCell>
                    <TableCell data-label="Eigene Preise">
                      {own.length === 0 ? (
                        <span className="text-sm text-ink-soft">Standardpreise</span>
                      ) : (
                        <ul className="space-y-0.5 text-sm">
                          {own.map((service) => (
                            <li key={service.id}>
                              {service.name}:{" "}
                              <strong>{formatMoney(number.prices[service.id] ?? 0, "eur")}</strong>{" "}
                              <span className="text-muted-foreground">
                                (Standard {standardPrice(service)})
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell className="stack-actions">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => setEditing(number)}>
                          <Pencil /> Bearbeiten
                        </Button>
                        {number.stored && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={remove.isPending}
                                aria-label={`+${number.phone} löschen`}
                              >
                                <Trash2 />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Eintrag löschen?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {number.installfux
                                    ? `Die eigenen Preise für +${number.phone} werden gelöscht. Die Nummer bleibt über installFUX freigegeben.`
                                    : `+${number.phone} kann die Mini-App danach nicht mehr nutzen. Eigene Preise dieser Nummer werden gelöscht.`}{" "}
                                  Bisherige Aufträge ändern sich nicht.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => remove.mutate({ data: { phone: number.phone } })}
                                >
                                  Löschen
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{current ? `+${current.phone}` : "Nummer freigeben"}</DialogTitle>
            <DialogDescription>
              Nur ausgefüllte Preise gelten als eigener Preis. Leere Felder behalten den
              Standardpreis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium">
              Kunde
              <select
                name="customer"
                required
                defaultValue={current?.customerId ?? customerId ?? ""}
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="" disabled>
                  Bitte auswählen
                </option>
                {[...(customers.data ?? [])]
                  .sort((a, b) => a.name.localeCompare(b.name, "de"))
                  .map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.email ? `${customer.name} (${customer.email})` : customer.name}
                    </option>
                  ))}
              </select>
            </label>
            {!current && (
              <label className="block text-sm font-medium">
                Telefonnummer in Telegram
                <Input
                  name="phone"
                  type="tel"
                  required
                  autoComplete="off"
                  placeholder="+49 170 1234567"
                  className="mt-1"
                />
              </label>
            )}
            {services.map((service) => {
              const own = current?.prices[service.id];
              return (
                <label key={service.id} className="block text-sm font-medium">
                  {service.name}
                  {!service.active && " (inaktiv)"}
                  <Input
                    name={`price-${service.id}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={`Standard: ${standardPrice(service)}`}
                    className="mt-1"
                    defaultValue={own === undefined ? "" : (own / 100).toFixed(2).replace(".", ",")}
                  />
                </label>
              );
            })}
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />} Speichern
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
