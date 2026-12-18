import { useQuery } from "@tanstack/react-query";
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
import {
  parseCustomerPricesForm,
  type MiniAppCustomerPrices,
  type MiniAppService,
} from "@/lib/mini-app-services";
import {
  deleteMiniAppCustomerPricesFn,
  getMiniAppCustomerPricesFn,
  saveMiniAppCustomerPricesFn,
} from "@/lib/mini-app-services.functions";
import { formatMoney } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

const standardPrice = (service: MiniAppService) =>
  service.priceCents === null ? "auf Anfrage" : formatMoney(service.priceCents, "eur");

/** Own prices for single phone numbers; every other customer keeps the standard prices. */
export function MiniAppCustomerPricesCard({ services }: { services: MiniAppService[] }) {
  const load = useServerFn(getMiniAppCustomerPricesFn);
  const customers = useQuery({
    queryKey: ["admin", "mini-app-customer-prices"],
    queryFn: () => load(),
  });
  const [editing, setEditing] = useState<MiniAppCustomerPrices | "new" | null>(null);
  const save = useAdminAction(useServerFn(saveMiniAppCustomerPricesFn), {
    success: "Preise gespeichert.",
    onDone: () => setEditing(null),
  });
  const remove = useAdminAction(useServerFn(deleteMiniAppCustomerPricesFn), {
    success: "Eintrag gelöscht. Es gelten wieder die Standardpreise.",
  });
  const current = editing === "new" ? null : editing;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "");
    const parsed = parseCustomerPricesForm(
      { phone: current?.phone ?? text("phone"), label: text("label") },
      services.map(({ id, name }) => ({ id, name, price: text(`price-${id}`) })),
    );
    if (!parsed.ok) {
      toast.error(parsed.error);
      return;
    }
    const { ok: _ok, ...values } = parsed;
    save.mutate({ data: { ...values, isNew: !current } });
  }

  return (
    <section
      className="rounded-lg border border-border bg-card p-4 sm:p-5"
      aria-labelledby="mini-app-prices-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="mini-app-prices-heading" className="text-lg font-bold">
            Eigene Preise für einzelne Nummern
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Der Kunde mit dieser Telefonnummer sieht und bucht zu deinen Preisen. Für alle anderen
            gelten die Standardpreise.
          </p>
        </div>
        <Button size="sm" disabled={services.length === 0} onClick={() => setEditing("new")}>
          <Plus /> Nummer hinzufügen
        </Button>
      </div>

      {customers.isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {customers.isError && (
        <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die eigenen Preise konnten nicht geladen werden. Bitte versuche es erneut.
        </p>
      )}
      {customers.data?.length === 0 && (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          Noch keine Nummer mit eigenen Preisen.
        </p>
      )}
      {customers.data && customers.data.length > 0 && (
        <div className="stack-table-wrap mt-5 overflow-x-auto">
          <Table className="stack-table" aria-label="Eigene Preise">
            <TableHeader>
              <TableRow>
                <TableHead>Kunde</TableHead>
                <TableHead>Eigene Preise</TableHead>
                <TableHead className="text-right">Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.data.map((customer) => (
                <TableRow key={customer.phone}>
                  <TableCell data-label="Kunde">
                    <p className="whitespace-nowrap font-semibold">+{customer.phone}</p>
                    {customer.label && (
                      <p className="mt-0.5 text-sm text-ink-soft">{customer.label}</p>
                    )}
                  </TableCell>
                  <TableCell data-label="Eigene Preise">
                    <ul className="space-y-0.5 text-sm">
                      {services
                        .filter((service) => customer.prices[service.id] !== undefined)
                        .map((service) => (
                          <li key={service.id}>
                            {service.name}:{" "}
                            <strong>{formatMoney(customer.prices[service.id] ?? 0, "eur")}</strong>{" "}
                            <span className="text-muted-foreground">
                              (Standard {standardPrice(service)})
                            </span>
                          </li>
                        ))}
                    </ul>
                  </TableCell>
                  <TableCell className="stack-actions">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setEditing(customer)}>
                        <Pencil /> Bearbeiten
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={remove.isPending}
                            aria-label={`Eigene Preise für +${customer.phone} löschen`}
                          >
                            <Trash2 />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Eigene Preise löschen?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Für +{customer.phone} gelten danach wieder die Standardpreise.
                              Bisherige Aufträge ändern sich nicht.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => remove.mutate({ data: { phone: customer.phone } })}
                            >
                              Löschen
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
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
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {current ? `Preise für +${current.phone}` : "Nummer mit eigenen Preisen"}
            </DialogTitle>
            <DialogDescription>
              Nur ausgefüllte Felder gelten als eigener Preis. Leere Felder behalten den
              Standardpreis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            {!current && (
              <label className="block text-sm font-medium">
                Telefonnummer des Kunden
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
            <label className="block text-sm font-medium">
              Name oder Notiz (optional)
              <Input
                name="label"
                maxLength={100}
                autoComplete="off"
                defaultValue={current?.label ?? ""}
                className="mt-1"
              />
            </label>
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
