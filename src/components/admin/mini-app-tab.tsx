import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  parseMiniAppServiceForm,
  type MiniAppItem,
  type MiniAppService,
} from "@/lib/mini-app-services";
import { getMiniAppServicesFn, saveMiniAppServiceFn } from "@/lib/mini-app-services.functions";
import { formatMoney } from "@/lib/sms-rules";

import { MiniAppItemPicker } from "./mini-app-item-picker";
import { MiniAppCustomerPricesCard } from "./mini-app-customer-prices";
import { useAdminAction } from "./use-admin-action";

/** Services and packages of the Telegram Mini App; customers see and book only the active ones. */
export function MiniAppTab() {
  const load = useServerFn(getMiniAppServicesFn);
  const services = useQuery({ queryKey: ["admin", "mini-app-services"], queryFn: () => load() });
  const [editing, setEditing] = useState<MiniAppService | "new" | null>(null);
  const save = useAdminAction(useServerFn(saveMiniAppServiceFn), {
    success: "Leistung gespeichert.",
    onDone: () => setEditing(null),
  });
  const current = editing === "new" ? null : editing;
  const [items, setItems] = useState<MiniAppItem[]>([]);
  function edit(service: MiniAppService | "new") {
    setItems(service === "new" ? [] : service.items);
    setEditing(service);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "");
    const parsed = parseMiniAppServiceForm({
      name: text("name"),
      description: text("description"),
      price: text("price"),
    });
    if (!parsed.ok) {
      toast.error(parsed.error);
      return;
    }
    const { ok: _ok, ...values } = parsed;
    save.mutate({
      data: {
        ...(current ? { id: current.id } : {}),
        ...values,
        active: current?.active ?? true,
        items,
      },
    });
  }

  return (
    <div className="space-y-5">
      <section
        className="rounded-lg border border-border bg-card p-4 sm:p-5"
        aria-labelledby="mini-app-heading"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="mini-app-heading" className="text-2xl font-bold sm:text-3xl">
              Leistungen &amp; Pakete
            </h1>
            <p className="mt-1 text-sm text-ink-soft">
              Aktive Einträge können Kunden in der Telegram-Mini-App buchen.
            </p>
          </div>
          <Button size="sm" onClick={() => edit("new")}>
            <Plus /> Neue Leistung oder Paket
          </Button>
        </div>

        {services.isLoading && (
          <div className="flex justify-center py-12">
            <Loader2 className="size-6 animate-spin text-ink-soft" />
          </div>
        )}
        {services.isError && (
          <p
            role="alert"
            className="mt-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive"
          >
            Die Leistungen konnten nicht geladen werden. Bitte versuche es erneut.
          </p>
        )}
        {services.data?.length === 0 && (
          <p role="status" className="py-12 text-center text-sm text-muted-foreground">
            Noch keine Leistung angelegt.
          </p>
        )}
        {services.data && services.data.length > 0 && (
          <div className="stack-table-wrap mt-5 overflow-x-auto">
            <Table className="stack-table" aria-label="Leistungen und Pakete">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Preis</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.data.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell data-label="Name">
                      <p className="font-semibold">{service.name}</p>
                      {service.description && (
                        <p className="mt-0.5 text-sm text-ink-soft">{service.description}</p>
                      )}
                      {service.items.length > 0 && (
                        <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                          {service.items.map((item) => (
                            <li key={`${item.type}-${item.id}`}>{item.label}</li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell data-label="Preis" className="whitespace-nowrap">
                      {service.priceCents === null
                        ? "auf Anfrage"
                        : formatMoney(service.priceCents, "eur")}
                    </TableCell>
                    <TableCell data-label="Status">
                      <label className="inline-flex items-center gap-2 text-sm">
                        <Switch
                          checked={service.active}
                          disabled={save.isPending}
                          aria-label={`${service.name} aktiv`}
                          onCheckedChange={(active) =>
                            save.mutate({ data: { ...service, active } })
                          }
                        />
                        {service.active ? "Aktiv" : "Inaktiv"}
                      </label>
                    </TableCell>
                    <TableCell className="stack-actions">
                      <div className="flex justify-end">
                        <Button size="sm" variant="outline" onClick={() => edit(service)}>
                          <Pencil /> Bearbeiten
                        </Button>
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
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {current ? "Leistung oder Paket bearbeiten" : "Neue Leistung oder Paket"}
              </DialogTitle>
              <DialogDescription>
                Für ein Paket wählst du unten die Artikel aus. Ein neuer Preis gilt nur für neue
                Buchungen.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-4">
              <label className="block text-sm font-medium">
                Name
                <Input
                  name="name"
                  required
                  maxLength={100}
                  autoComplete="off"
                  defaultValue={current?.name ?? ""}
                  className="mt-1"
                />
              </label>
              <label className="block text-sm font-medium">
                Beschreibung (optional)
                <Textarea
                  name="description"
                  maxLength={500}
                  defaultValue={current?.description ?? ""}
                  className="mt-1"
                />
              </label>
              <MiniAppItemPicker
                services={services.data ?? []}
                currentId={current?.id}
                items={items}
                onChange={setItems}
              />
              <label className="block text-sm font-medium">
                Preis in Euro (leer = auf Anfrage)
                <Input
                  name="price"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="9,99"
                  className="mt-1"
                  defaultValue={
                    current?.priceCents == null
                      ? ""
                      : (current.priceCents / 100).toFixed(2).replace(".", ",")
                  }
                />
              </label>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" />} Speichern
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </section>
      <MiniAppCustomerPricesCard />
    </div>
  );
}
