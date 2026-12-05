import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Link2, Phone, Plus, Search, Trash2, UserPlus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/copy-button";
import { Input } from "@/components/ui/input";
import { CustomerDataTable } from "@/components/admin/customer-data-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/sms-rules";
import { Label } from "@/components/ui/label";
import { EsimDetails } from "@/components/admin/esim-accounts";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { customerOrderKindLabel, customerRequestLabel, formatEsimDate, ownCustomerSchema, ownEsimSchema, ownNumberSchema, type CustomerRequestTarget, type OwnCustomer, type OwnCustomerInput, type OwnEsimInput, type OwnNumberInput } from "@/lib/esim-account";
import { addOwnEsimFn, addOwnNumberFn, lookupAdminEsim, removeOwnNumberFn, clearOwnCustomerOrderFn, clearOwnEsimRequestFn, createOwnCustomerLinkFn, createOwnEsimCustomerFn, deleteOwnEsimCustomerFn, getOwnEsimCustomers, removeOwnEsimFn, revokeOwnCustomerLinkFn } from "@/lib/esim.functions";

type Removal = { kind: "customer" | "esim" | "number"; id: string; label: string };

const day = (value: string | null) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString("de-DE", { dateStyle: "medium" }) : "–");

/** The owner's customer database: every customer with their eSIMs, SMS numbers, profile link and open wishes. */
export function CustomersTab() {
  const load = useServerFn(getOwnEsimCustomers);
  const createFn = useServerFn(createOwnEsimCustomerFn);
  const deleteFn = useServerFn(deleteOwnEsimCustomerFn);
  const removeFn = useServerFn(removeOwnEsimFn);
  const removeNumberFn = useServerFn(removeOwnNumberFn);
  const customers = useQuery({ queryKey: ["admin", "esim-own-customers"], queryFn: () => load(), refetchOnWindowFocus: false });
  const form = useRef<HTMLFormElement>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedCustomer = customers.data?.find((customer) => customer.id === selectedId);
  const create = useAdminAction((input: OwnCustomerInput) => createFn({ data: input }), { success: "Kunde angelegt.", onDone: () => form.current?.reset() });
  const remove = useAdminAction(
    (target: Removal) => (target.kind === "customer" ? deleteFn : target.kind === "number" ? removeNumberFn : removeFn)({ data: { id: target.id } }),
    { success: "Eintrag gelöscht.", onDone: () => setRemoval(null) },
  );

  const openWishes = (customers.data ?? []).reduce((sum, customer) => sum + customer.esims.filter((esim) => esim.request).length + customer.numbers.filter((number) => number.request).length + customer.orders.length, 0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = ownCustomerSchema.safeParse({ name: fields.get("name"), email: fields.get("email"), note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    create.mutate(parsed.data);
  };

  return <section className="min-w-0 space-y-4" aria-labelledby="own-customers-heading">
    <div>
      <h1 id="own-customers-heading" className="text-2xl font-bold sm:text-3xl">Kunden</h1>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Deine Kundendatenbank für eSIMs und SMS Nummern. Die Einträge liegen nur hier in deiner Verwaltung; bei deinen Anbietern wird dadurch nichts angelegt, gebucht oder gekündigt.</p>
    </div>
    <form ref={form} onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2" aria-label="Kunde anlegen">
      <div className="min-w-0 space-y-1.5"><Label htmlFor="own-customer-name">Name</Label><Input id="own-customer-name" name="name" required maxLength={120} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor="own-customer-email">E-Mail (optional)</Label><Input id="own-customer-email" name="email" type="email" maxLength={254} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor="own-customer-note">Notiz (optional)</Label><Input id="own-customer-note" name="note" maxLength={2000} autoComplete="off" /></div>
      <div className="sm:col-span-2"><Button type="submit" disabled={create.isPending}><UserPlus /> Kunde anlegen</Button></div>
    </form>

    {openWishes > 0 && <p role="status" className="rounded-lg border border-highlight/40 bg-highlight/10 p-4 text-sm font-medium">{openWishes === 1 ? "1 offener Kundenwunsch" : `${openWishes} offene Kundenwünsche`} – siehe unten beim jeweiligen Kunden.</p>}
    {customers.isPending && <p role="status" className="text-sm text-muted-foreground">Kunden werden geladen …</p>}
    {customers.isError && <p role="alert" className="text-sm text-destructive">Die Kunden konnten nicht geladen werden.</p>}
    {customers.data && <CustomerDataTable customers={customers.data} onOpen={setSelectedId} onRemove={(customer) => setRemoval({ kind: "customer", id: customer.id, label: customer.name })} />}
    <Dialog open={!!selectedCustomer} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg">
        <DialogHeader><DialogTitle>Kundendetails</DialogTitle><DialogDescription>eSIMs, SMS Nummern, Aufträge und Profilzugang</DialogDescription></DialogHeader>
        {selectedCustomer && <CustomerCard customer={selectedCustomer} onRemove={setRemoval} />}
      </DialogContent>
    </Dialog>

    <AlertDialog open={removal !== null} onOpenChange={(open) => { if (!open) setRemoval(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{removal?.kind === "customer" ? "Kunde löschen?" : removal?.kind === "number" ? "Nummern-Eintrag löschen?" : "eSIM-Eintrag löschen?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {removal?.kind === "customer"
              ? `„${removal.label}“ mit allen eingetragenen eSIMs, Nummern und offenen Aufträgen wird aus deiner Verwaltung entfernt.`
              : `Der Eintrag ${removal?.label ?? ""} wird aus deiner Verwaltung entfernt.`} Beim Anbieter bleibt alles unverändert.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
          <AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); if (removal) remove.mutate(removal); }}>Löschen</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

function CustomerCard({ customer, onRemove }: { customer: OwnCustomer; onRemove: (target: Removal) => void }) {
  const addFn = useServerFn(addOwnEsimFn);
  const linkFn = useServerFn(createOwnCustomerLinkFn);
  const revokeFn = useServerFn(revokeOwnCustomerLinkFn);
  const doneFn = useServerFn(clearOwnEsimRequestFn);
  const orderDoneFn = useServerFn(clearOwnCustomerOrderFn);
  const orderDone = useAdminAction((orderId: string) => orderDoneFn({ data: { id: orderId } }), { success: "Auftrag als erledigt markiert." });
  const form = useRef<HTMLFormElement>(null);
  const [adding, setAdding] = useState(false);
  // The link exists only in this browser tab right after it was created; the server keeps no readable copy.
  const [link, setLink] = useState<string | null>(null);
  const createLink = useAdminAction(() => linkFn({ data: { id: customer.id } }), { success: "Zugangslink erzeugt.", onDone: (result) => setLink(`${window.location.origin}/k/${result.token}`) });
  const revokeLink = useAdminAction(() => revokeFn({ data: { id: customer.id } }), { success: "Zugangslink gesperrt.", onDone: () => setLink(null) });
  const done = useAdminAction((wish: { id: string; target: CustomerRequestTarget }) => doneFn({ data: wish }), { success: "Wunsch als erledigt markiert." });
  const lookupFn = useServerFn(lookupAdminEsim);
  // Asks the eSIM partner about one ICCID; the answer is shown in this card.
  const lookup = useMutation({ mutationFn: (iccid: string) => lookupFn({ data: { kind: "esim", value: iccid } }) });
  const addNumberFn = useServerFn(addOwnNumberFn);
  const numberForm = useRef<HTMLFormElement>(null);
  const [addingNumber, setAddingNumber] = useState(false);
  const addNumber = useAdminAction((input: OwnNumberInput) => addNumberFn({ data: input }), { success: "Nummer eingetragen.", onDone: () => { numberForm.current?.reset(); setAddingNumber(false); } });
  const submitNumber = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = ownNumberSchema.safeParse({ customerId: customer.id, phoneNumber: fields.get("phoneNumber"), planLabel: fields.get("planLabel"), validUntil: fields.get("validUntil"), note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    addNumber.mutate(parsed.data);
  };
  const add = useAdminAction((input: OwnEsimInput) => addFn({ data: input }), { success: "eSIM eingetragen.", onDone: () => { form.current?.reset(); setAdding(false); } });
  const field = (name: string) => `own-esim-${customer.id}-${name}`;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = ownEsimSchema.safeParse({ customerId: customer.id, iccid: fields.get("iccid"), planLabel: fields.get("planLabel"), validUntil: fields.get("validUntil"), note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    add.mutate(parsed.data);
  };

  return <article className="min-w-0">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="min-w-0">
        <h3 className="break-words font-semibold">{customer.name}</h3>
        <p className="mt-1 break-all text-sm text-muted-foreground">{customer.email ?? "Keine E-Mail hinterlegt"}</p>
        {customer.note && <p className="mt-2 break-words text-sm">{customer.note}</p>}
        <p className="mt-2 text-xs text-muted-foreground">Angelegt {formatEsimDate(customer.createdAt)}</p>
      </div>
      <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Kunde ${customer.name} löschen`} title="Kunde löschen" onClick={() => onRemove({ kind: "customer", id: customer.id, label: customer.name })}><Trash2 /></Button>
    </div>

    <div className="mt-4 rounded-lg border border-border p-3">
      <h4 className="flex items-center gap-2 text-sm font-semibold"><Link2 className="size-4 text-primary" aria-hidden="true" /> Zugangslink zum Kundenprofil</h4>
      <p className="mt-1 text-sm text-muted-foreground">
        {customer.hasLink ? `Link erzeugt ${formatEsimDate(customer.linkCreatedAt)}. Der Kunde meldet sich damit ohne Passwort an.` : "Noch kein Link. Mit dem Link öffnet der Kunde sein Profil ohne Passwort."}
      </p>
      {link && <div className="mt-3 rounded-lg bg-secondary/60 p-3">
        <p className="text-xs font-semibold">Jetzt kopieren – der Link wird nur dieses eine Mal angezeigt.</p>
        <p className="mt-1 break-all font-mono text-xs" aria-label="Zugangslink">{link}</p>
        <CopyButton className="mt-2" value={link} label="Link kopieren" />
      </div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={createLink.isPending} onClick={() => createLink.mutate(undefined)}>{customer.hasLink ? "Neuen Link erzeugen" : "Link erzeugen"}</Button>
        {customer.hasLink && <Button size="sm" variant="ghost" disabled={revokeLink.isPending} onClick={() => revokeLink.mutate(undefined)}>Link sperren</Button>}
      </div>
      {customer.hasLink && <p className="mt-2 text-xs text-muted-foreground">Ein neuer Link macht den bisherigen ungültig.</p>}
    </div>

    {customer.orders.length > 0 && <>
      <h4 className="mt-4 text-sm font-semibold">Neue Aufträge ({customer.orders.length})</h4>
      <ul className="mt-2 space-y-2" aria-label={`Neue Aufträge von ${customer.name}`}>
        {customer.orders.map((order) => <li key={order.id} role="status" className="rounded-lg border border-highlight/40 bg-highlight/10 p-3 text-sm">
          <p className="break-words font-semibold">{customerOrderKindLabel(order.kind)} gewünscht: {order.itemLabel}</p>
          <p className="mt-1 text-xs text-muted-foreground">{order.priceCents === null ? "Ohne Preisangabe" : `Verkaufspreis ${formatMoney(order.priceCents, "eur")}`} · beauftragt {formatEsimDate(order.createdAt)}</p>
          {order.note && <p className="mt-2 whitespace-pre-wrap break-words">„{order.note}“</p>}
          <Button className="mt-2" size="sm" variant="outline" disabled={orderDone.isPending} onClick={() => orderDone.mutate(order.id)}><Check /> Erledigt</Button>
        </li>)}
      </ul>
    </>}

    <h4 className="mt-4 text-sm font-semibold">eSIMs ({customer.esims.length})</h4>
    {customer.esims.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Noch keine eSIM eingetragen.</p>}
    <ul className="mt-2 space-y-2">
      {customer.esims.map((esim) => <li key={esim.id} className="rounded-lg border border-border p-3">
        <p className="break-all font-mono text-sm">{esim.iccid}</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Tarif</dt><dd className="break-words">{esim.planLabel ?? "–"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd>{day(esim.validUntil)}</dd></div>
        </dl>
        {esim.note && <p className="mt-2 break-words text-sm text-muted-foreground">{esim.note}</p>}
        {esim.request && <div role="status" className="mt-3 rounded-lg border border-highlight/40 bg-highlight/10 p-3 text-sm">
          <p className="font-semibold">Kundenwunsch: {customerRequestLabel(esim.request)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Angefragt {formatEsimDate(esim.requestedAt)}</p>
          <Button className="mt-2" size="sm" variant="outline" disabled={done.isPending} onClick={() => done.mutate({ id: esim.id, target: "esim" })}><Check /> Erledigt</Button>
        </div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={lookup.isPending} onClick={() => lookup.mutate(esim.iccid)}><Search /> Status abfragen</Button>
          <Button size="sm" variant="ghost" onClick={() => onRemove({ kind: "esim", id: esim.id, label: esim.iccid })}><Trash2 /> Eintrag löschen</Button>
        </div>
      </li>)}
    </ul>

    {lookup.isPending && <p role="status" className="mt-3 text-sm text-muted-foreground">Status wird abgefragt …</p>}
    {!lookup.isPending && (lookup.isError || (lookup.data && !lookup.data.ok)) && <p role="alert" className="mt-3 text-sm text-destructive">{lookup.data && !lookup.data.ok ? lookup.data.error : "Die Abfrage konnte nicht geladen werden."}</p>}
    {!lookup.isPending && lookup.data?.ok && lookup.data.kind === "esim" && <div className="mt-3 space-y-2" aria-label="Abfrageergebnis">
      {lookup.data.demo && <p className="text-sm font-semibold text-highlight">Beispiel – keine echte eSIM</p>}
      <EsimDetails esim={lookup.data.esim} refresh={() => { if (lookup.variables) lookup.mutate(lookup.variables); }} />
    </div>}

    {adding ? <form ref={form} onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-secondary/50 p-3 sm:grid-cols-2" aria-label={`eSIM für ${customer.name} eintragen`}>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("iccid")}>ICCID</Label><Input id={field("iccid")} name="iccid" required inputMode="numeric" maxLength={30} placeholder="18–22 Ziffern" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("plan")}>Tarif (optional)</Label><Input id={field("plan")} name="planLabel" maxLength={120} placeholder="z. B. Europa 10 GB, 30 Tage" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("until")}>Gültig bis (optional)</Label><Input id={field("until")} name="validUntil" type="date" /></div>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("note")}>Notiz (optional)</Label><Input id={field("note")} name="note" maxLength={2000} autoComplete="off" /></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" size="sm" disabled={add.isPending}>eSIM speichern</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Abbrechen</Button></div>
    </form> : <Button className="mt-3" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> eSIM eintragen</Button>}

    <h4 className="mt-5 flex items-center gap-2 text-sm font-semibold"><Phone className="size-4 text-primary" aria-hidden="true" /> SMS Nummern ({customer.numbers.length})</h4>
    {customer.numbers.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Noch keine Nummer eingetragen.</p>}
    <ul className="mt-2 space-y-2">
      {customer.numbers.map((number) => <li key={number.id} className="rounded-lg border border-border p-3">
        <p className="break-all font-mono text-sm">{number.phoneNumber}</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Tarif</dt><dd className="break-words">{number.planLabel ?? "–"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd>{day(number.validUntil)}</dd></div>
        </dl>
        {number.note && <p className="mt-2 break-words text-sm text-muted-foreground">{number.note}</p>}
        {number.request && <div role="status" className="mt-3 rounded-lg border border-highlight/40 bg-highlight/10 p-3 text-sm">
          <p className="font-semibold">Kundenwunsch: {customerRequestLabel(number.request)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Angefragt {formatEsimDate(number.requestedAt)}</p>
          <Button className="mt-2" size="sm" variant="outline" disabled={done.isPending} onClick={() => done.mutate({ id: number.id, target: "number" })}><Check /> Erledigt</Button>
        </div>}
        <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => onRemove({ kind: "number", id: number.id, label: number.phoneNumber })}><Trash2 /> Eintrag löschen</Button></div>
      </li>)}
    </ul>
    {addingNumber ? <form ref={numberForm} onSubmit={submitNumber} className="mt-3 grid gap-3 rounded-lg bg-secondary/50 p-3 sm:grid-cols-2" aria-label={`Nummer für ${customer.name} eintragen`}>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("phone")}>Telefonnummer</Label><Input id={field("phone")} name="phoneNumber" required inputMode="tel" maxLength={30} placeholder="z. B. +44 7700 900123" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("number-plan")}>Tarif (optional)</Label><Input id={field("number-plan")} name="planLabel" maxLength={120} placeholder="z. B. UK Mobilfunk, 1 Monat" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("number-until")}>Gültig bis (optional)</Label><Input id={field("number-until")} name="validUntil" type="date" /></div>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("number-note")}>Notiz (optional)</Label><Input id={field("number-note")} name="note" maxLength={2000} autoComplete="off" /></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" size="sm" disabled={addNumber.isPending}>Nummer speichern</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAddingNumber(false)}>Abbrechen</Button></div>
    </form> : <Button className="mt-3" size="sm" variant="outline" onClick={() => setAddingNumber(true)}><Plus /> Nummer eintragen</Button>}
  </article>;
}
