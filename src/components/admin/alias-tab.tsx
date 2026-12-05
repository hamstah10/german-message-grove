import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Info, Loader2, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/copy-button";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  aliasDaysLeft, aliasSchema, aliasState, aliasValiditySchema, berlinDay, dayAfter, formatDay,
  type AliasInput, type AliasValidityInput, type EmailAlias,
} from "@/lib/alias-email";
import { addAliasFn, getAliasesFn, removeAliasFn, setAliasValidityFn } from "@/lib/alias-email.functions";
import { getOwnEsimCustomers } from "@/lib/esim.functions";

import { useAdminAction } from "./use-admin-action";

const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function remainingLabel(alias: EmailAlias, today: string): string {
  const days = aliasDaysLeft(alias.validUntil, today);
  if (days < 0) return `seit ${-days} ${days === -1 ? "Tag" : "Tagen"} abgelaufen`;
  if (days === 0) return "läuft heute ab";
  return `noch ${days} ${days === 1 ? "Tag" : "Tage"}`;
}

/** The owner's list of time-limited receive-only addresses, with customer and end date. */
export function AliasTab() {
  const load = useServerFn(getAliasesFn);
  const loadCustomers = useServerFn(getOwnEsimCustomers);
  const add = useServerFn(addAliasFn);
  const setValidity = useServerFn(setAliasValidityFn);
  const removeFn = useServerFn(removeAliasFn);
  const [formKey, setFormKey] = useState(0);
  const [removal, setRemoval] = useState<EmailAlias | null>(null);

  const aliases = useQuery({ queryKey: ["admin", "alias-emails"], queryFn: () => load() });
  const customers = useQuery({ queryKey: ["admin", "esim-own-customers"], queryFn: () => loadCustomers(), refetchOnWindowFocus: false });
  const create = useAdminAction((input: AliasInput) => add({ data: input }), {
    success: "Adresse eingetragen.",
    onDone: () => setFormKey((value) => value + 1),
  });
  const change = useAdminAction((input: AliasValidityInput) => setValidity({ data: input }), { success: "Laufzeit geändert." });
  const remove = useAdminAction((id: string) => removeFn({ data: { id } }), {
    success: "Adresse gelöscht.",
    onDone: () => setRemoval(null),
  });

  const today = berlinDay(new Date());
  const rows = aliases.data ?? [];
  const activeCount = rows.filter((alias) => aliasState(alias.validUntil, today) === "active").length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = aliasSchema.safeParse({
      address: fields.get("address"), customerId: fields.get("customerId"), validUntil: fields.get("validUntil"), note: fields.get("note"),
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    create.mutate(parsed.data);
  }

  function submitValidity(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const parsed = aliasValiditySchema.safeParse({ id, validUntil: new FormData(event.currentTarget).get("validUntil") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte ein gültiges Datum wählen."); return; }
    change.mutate(parsed.data);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Alias E-Mail</h1>
        <p className="mt-1 text-sm text-ink-soft">Zeitlich begrenzte Adressen, die nur empfangen – je Kunde und mit Ablaufdatum.</p>
      </div>

      <div className="flex gap-3 rounded-lg border border-border bg-card p-4 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-ink-soft">
          <span className="font-semibold text-foreground">Dein Alias-Server ist noch nicht verbunden.</span>{" "}
          Bis dahin trägst du Adressen von Hand ein. Der Shop legt keine Adresse an und schaltet nach
          dem Ablaufdatum auch keine ab – er zeigt dir, welche abgelaufen sind.
        </p>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Aktive Adressen", value: activeCount },
          { label: "Abgelaufen", value: rows.length - activeCount },
          { label: "Gesamt", value: rows.length },
        ].map((entry) => (
          <div key={entry.label} className="rounded-lg border border-border bg-card p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{entry.label}</dt>
            <dd className="mt-1 text-2xl font-bold">{aliases.data ? entry.value : "–"}</dd>
          </div>
        ))}
      </dl>

      <form key={formKey} onSubmit={submit} className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 sm:p-5" aria-label="Alias-Adresse eintragen">
        <h2 className="text-lg font-bold sm:col-span-2">Adresse eintragen</h2>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="alias-address">Alias-Adresse</Label>
          <Input id="alias-address" name="address" type="email" required maxLength={254} autoComplete="off" placeholder="z. B. name-7k2m@deine-domain.de" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="alias-customer">Kunde (optional)</Label>
          <select id="alias-customer" name="customerId" defaultValue="" className={SELECT_CLASS}>
            <option value="">Kein Kunde</option>
            {(customers.data ?? []).map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="alias-until">Gültig bis</Label>
          <Input id="alias-until" name="validUntil" type="date" required defaultValue={dayAfter(today, 7)} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="alias-note">Notiz (optional)</Label>
          <Input id="alias-note" name="note" maxLength={2000} autoComplete="off" />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />} Adresse eintragen
          </Button>
        </div>
      </form>

      {aliases.isLoading && <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-ink-soft" /></div>}
      {aliases.isError && <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">Die Adressen konnten nicht geladen werden. Bitte aktualisiere die Seite.</p>}
      {aliases.data && rows.length === 0 && (
        <p role="status" className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">Noch keine Alias-Adresse eingetragen.</p>
      )}
      {rows.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-3 sm:p-5">
          <div className="stack-table-wrap overflow-x-auto">
            <Table className="stack-table" aria-label="Alias-Adressen">
              <TableHeader>
                <TableRow>
                  <TableHead>Adresse</TableHead><TableHead>Kunde</TableHead><TableHead>Status</TableHead>
                  <TableHead>Gültig bis</TableHead><TableHead className="text-right">Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((alias) => {
                  const active = aliasState(alias.validUntil, today) === "active";
                  return (
                    <TableRow key={alias.id}>
                      <TableCell data-label="Adresse" className="max-w-64">
                        <p className="break-all font-mono text-sm">{alias.address}</p>
                        {alias.note && <p className="mt-1 text-xs text-muted-foreground">{alias.note}</p>}
                      </TableCell>
                      <TableCell data-label="Kunde">
                        {alias.customerId && alias.customerName ? (
                          <Link to="/admin" search={{ bereich: "kunden", kunde: alias.customerId }} className="font-medium text-primary underline-offset-4 hover:underline">{alias.customerName}</Link>
                        ) : <span className="text-muted-foreground">–</span>}
                      </TableCell>
                      <TableCell data-label="Status">
                        <StatusBadge tone={active ? "good" : "neutral"}>{active ? "Aktiv" : "Abgelaufen"}</StatusBadge>
                        <p className="mt-1 text-xs text-muted-foreground">{remainingLabel(alias, today)}</p>
                      </TableCell>
                      <TableCell data-label="Gültig bis">
                        <form key={alias.validUntil} onSubmit={(event) => submitValidity(event, alias.id)} className="flex flex-wrap items-center gap-2">
                          <Input name="validUntil" type="date" required defaultValue={alias.validUntil} aria-label={`Gültig bis für ${alias.address}`} className="h-9 w-40" />
                          <Button type="submit" size="sm" variant="outline" disabled={change.isPending}>Ändern</Button>
                        </form>
                        <p className="mt-1 text-xs text-muted-foreground">bis einschließlich {formatDay(alias.validUntil)}</p>
                      </TableCell>
                      <TableCell className="stack-actions">
                        <div className="flex flex-wrap justify-end gap-2">
                          <CopyButton value={alias.address} label="Kopieren" />
                          <Button size="sm" variant="ghost" aria-label={`${alias.address} löschen`} onClick={() => setRemoval(alias)}><Trash2 /> Löschen</Button>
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
            <AlertDialogTitle>Adresse löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              {removal?.address} wird nur aus dieser Liste entfernt. Auf deinem Alias-Server ändert sich dadurch nichts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); if (removal) remove.mutate(removal.id); }}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
