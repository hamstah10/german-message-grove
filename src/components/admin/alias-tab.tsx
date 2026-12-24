import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Check, ChevronsUpDown, Inbox, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/copy-button";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ALIAS_DURATIONS, ALIAS_UNLIMITED, createAliasSchema, type AdminAlias, type CreateAliasInput } from "@/lib/alias-email";
import { createAliasFn, deleteAliasFn, getAliasEndingsFn, getAliasesFn } from "@/lib/alias-email.functions";
import { getOwnEsimCustomers } from "@/lib/esim.functions";
import { formatDateTime } from "@/lib/format";

import { AliasInbox } from "./alias-inbox";
import { AliasShop } from "./alias-shop";

const SELECT_CLASS =
  "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const FAILED = "Die Aktion ist fehlgeschlagen. Bitte versuche es erneut.";

/** The owner's time-limited receive-only addresses: create, open the inbox, delete. */
export function AliasTab({ aliasId }: { aliasId: string | null }) {
  const queryClient = useQueryClient();
  const load = useServerFn(getAliasesFn);
  const removeFn = useServerFn(deleteAliasFn);
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const [removal, setRemoval] = useState<AdminAlias | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const aliases = useQuery({ queryKey: ["admin", "alias-emails"], queryFn: () => load({ data: {} }) });
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ data: { aliasId: id } }),
    onSuccess: (result) => {
      if (!result.ok) { toast.error(result.error); return; }
      setRemoval(null);
      setWarning(result.warning);
      if (result.warning) toast.warning("Alias nur aus der Liste gelöscht – siehe Hinweis.");
      else toast.success("Alias gelöscht.");
    },
    onError: () => toast.error(FAILED),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin", "alias-emails"] }),
  });

  if (aliasId) return <AliasInbox aliasId={aliasId} />;

  const rows = aliases.data ?? [];
  const needle = filter.trim().toLowerCase();
  const shown = needle
    ? rows.filter((alias) => alias.address.includes(needle) || (alias.customerName ?? "").toLowerCase().includes(needle))
    : rows;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">E-Mail-Aliases</h1>
          <p className="mt-1 text-sm text-ink-soft">Zeitlich begrenzte Adressen, die nur empfangen. E-Mails werden live gelesen und nicht gespeichert.</p>
        </div>
        <Button className="shrink-0" onClick={() => setCreating(true)}><Plus /> Neuer Alias</Button>
      </div>

      {warning && (
        <div role="alert" className="flex gap-3 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 break-words">{warning}</p>
          <button type="button" aria-label="Hinweis schließen" className="shrink-0" onClick={() => setWarning(null)}><X className="size-4" /></button>
        </div>
      )}

      <div className="rounded-lg border border-border bg-card p-3 sm:p-5">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Adresse oder Kunde suchen" aria-label="Aliases durchsuchen" className="pl-9" />
        </div>

        {aliases.isLoading && <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-ink-soft" /></div>}
        {aliases.isError && <p role="alert" className="mt-4 rounded-md bg-destructive/10 p-4 text-sm text-destructive">Die Aliases konnten nicht geladen werden. Bitte aktualisiere die Seite.</p>}
        {aliases.data && shown.length === 0 && (
          <p role="status" className="py-10 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? "Noch kein Alias angelegt." : "Kein Alias passt zur Suche."}
          </p>
        )}
        {shown.length > 0 && (
          <div className="stack-table-wrap mt-4 overflow-x-auto">
            <Table className="stack-table" aria-label="E-Mail-Aliases">
              <TableHeader>
                <TableRow>
                  <TableHead>Kunde</TableHead><TableHead>Adresse</TableHead><TableHead>Gültig bis</TableHead>
                  <TableHead>Status</TableHead><TableHead>Erstellt</TableHead><TableHead className="text-right">Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((alias) => (
                  <TableRow key={alias.id}>
                    <TableCell data-label="Kunde">
                      {alias.customerId && alias.customerName ? (
                        <>
                          <Link to="/admin" search={{ bereich: "kunden", kunde: alias.customerId }} className="font-medium text-primary underline-offset-4 hover:underline">{alias.customerName}</Link>
                          {alias.customerEmail && <p className="break-all text-xs text-muted-foreground">{alias.customerEmail}</p>}
                        </>
                      ) : <span className="text-muted-foreground">–</span>}
                    </TableCell>
                    <TableCell data-label="Adresse" className="max-w-64">
                      <p className="break-all font-mono text-sm">{alias.address}</p>
                      {alias.note && <p className="mt-1 break-words text-xs text-muted-foreground">{alias.note}</p>}
                    </TableCell>
                    <TableCell data-label="Gültig bis" className="whitespace-nowrap">{alias.validUntil ? formatDateTime(alias.validUntil) : "Unbegrenzt"}</TableCell>
                    <TableCell data-label="Status">
                      <StatusBadge tone={alias.isExpired ? "neutral" : "good"}>{alias.isExpired ? "Abgelaufen" : "Aktiv"}</StatusBadge>
                    </TableCell>
                    <TableCell data-label="Erstellt" className="whitespace-nowrap">{formatDateTime(alias.createdAt)}</TableCell>
                    <TableCell className="stack-actions">
                      <div className="flex flex-wrap justify-end gap-2">
                        <CopyButton value={alias.address} label="Kopieren" />
                        <Button asChild size="sm" variant="outline">
                          <Link to="/admin" search={{ bereich: "email-aliases", alias: alias.id }}><Inbox /> Inbox</Link>
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={`${alias.address} löschen`} onClick={() => setRemoval(alias)}><Trash2 /> Löschen</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <AliasShop />

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <NewAliasDialog onDone={() => setCreating(false)} />}
      </Dialog>

      <AlertDialog open={removal !== null} onOpenChange={(open) => !open && setRemoval(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Alias löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="break-all">{removal?.address}</span> wird auf dem Alias-Server gelöscht und empfängt danach nichts mehr. Das lässt sich nicht rückgängig machen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); if (removal) remove.mutate(removal.id); }}>
              {remove.isPending && <Loader2 className="animate-spin" />} Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function NewAliasDialog({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const loadCustomers = useServerFn(getOwnEsimCustomers);
  const createFn = useServerFn(createAliasFn);
  const [customerId, setCustomerId] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const customers = useQuery({ queryKey: ["admin", "esim-own-customers"], queryFn: () => loadCustomers(), refetchOnWindowFocus: false });
  const loadEndings = useServerFn(getAliasEndingsFn);
  const [ownName, setOwnName] = useState(false);
  const [name, setName] = useState("");
  const [endingIndex, setEndingIndex] = useState(0);
  // The endings are signed for ten minutes, so they are loaded fresh for every dialog.
  const endings = useQuery({ queryKey: ["admin", "alias-endings"], queryFn: () => loadEndings(), enabled: ownName, gcTime: 0, refetchOnWindowFocus: false });
  const choices = endings.data?.ok ? endings.data.endings : [];
  const ending = choices[endingIndex] ?? choices[0];
  const endingsError = endings.isError ? FAILED : endings.data && !endings.data.ok ? endings.data.error : null;
  const selected = (customers.data ?? []).find((customer) => customer.id === customerId);

  const create = useMutation({
    mutationFn: (input: CreateAliasInput) => createFn({ data: input }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        // The signature may have run out; the next click needs a fresh one.
        if (ownName) void endings.refetch();
        return;
      }
      const address = result.address;
      toast.success("Alias angelegt", {
        description: address,
        duration: 20_000,
        action: { label: "Kopieren", onClick: () => { void navigator.clipboard.writeText(address); } },
      });
      onDone();
    },
    onError: () => toast.error(FAILED),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin", "alias-emails"] }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = createAliasSchema.safeParse({
      ...(ownName ? { custom: { name, signedSuffix: ending?.signed ?? "" } } : {}),
      customerId, durationHours: fields.get("durationHours"), note: fields.get("note"),
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    create.mutate(parsed.data);
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Neuer Alias</DialogTitle>
        <DialogDescription>Die Adresse empfängt E-Mails bis zum Ablauf, bei „Unbegrenzt“ bis du sie löschst. Den Namen bestimmst du selbst oder lässt ihn automatisch erzeugen.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="alias-customer">Kunde</Label>
          <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
            <PopoverTrigger asChild>
              <Button id="alias-customer" type="button" variant="outline" role="combobox" aria-expanded={pickerOpen} className="w-full justify-between font-normal">
                <span className="min-w-0 truncate">{selected ? selected.name : customers.isLoading ? "Kunden werden geladen …" : "Kunde wählen"}</span>
                <ChevronsUpDown className="shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
              <Command>
                <CommandInput placeholder="Kunde suchen" />
                <CommandList>
                  <CommandEmpty>Kein Kunde gefunden.</CommandEmpty>
                  <CommandGroup>
                    {(customers.data ?? []).map((customer) => (
                      <CommandItem key={customer.id} value={`${customer.name} ${customer.email ?? ""} ${customer.id}`} onSelect={() => { setCustomerId(customer.id); setPickerOpen(false); }}>
                        <Check className={customer.id === customerId ? "opacity-100" : "opacity-0"} />
                        <span className="min-w-0">
                          <span className="block truncate">{customer.name}</span>
                          {customer.email && <span className="block truncate text-xs text-muted-foreground">{customer.email}</span>}
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium leading-none">Name der Adresse</legend>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {[{ own: false, label: "Automatisch" }, { own: true, label: "Selbst wählen" }].map((option) => (
              <label key={option.label} className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-sm has-checked:border-primary has-checked:bg-accent">
                <input type="radio" name="nameMode" checked={ownName === option.own} onChange={() => setOwnName(option.own)} className="accent-primary" />
                {option.label}
              </label>
            ))}
          </div>
          {ownName && (
            <div className="space-y-1.5 pt-1.5">
              <Label htmlFor="alias-name">Wunschname</Label>
              <Input id="alias-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="max.mustermann" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="alias-name-hint" />
              {choices.length > 1 && (
                <select aria-label="Endung der Adresse" value={endingIndex} onChange={(event) => setEndingIndex(Number(event.target.value))} className={SELECT_CLASS}>
                  {choices.map((entry, index) => <option key={entry.suffix} value={index}>{entry.suffix}</option>)}
                </select>
              )}
              {endingsError
                ? <p role="alert" className="text-sm text-destructive">{endingsError}</p>
                : (
                  <p id="alias-name-hint" className="break-all text-xs text-muted-foreground">
                    {ending ? <>Adresse: <span className="font-mono text-foreground">{name.trim().toLowerCase() || "name"}{ending.suffix}</span></> : "Endung wird geladen …"}
                  </p>
                )}
            </div>
          )}
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="alias-duration">Dauer</Label>
          <select id="alias-duration" name="durationHours" defaultValue="24" className={SELECT_CLASS}>
            {ALIAS_DURATIONS.map((entry) => <option key={entry.hours} value={entry.hours}>{entry.label}</option>)}
            <option value={ALIAS_UNLIMITED}>Unbegrenzt</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="alias-note">Notiz (optional)</Label>
          <Textarea id="alias-note" name="note" maxLength={2000} rows={3} />
        </div>
        <DialogFooter>
          <Button type="submit" disabled={create.isPending || (ownName && !ending)}>
            {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />} Anlegen
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
