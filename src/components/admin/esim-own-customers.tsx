import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Link2, Plus, Search, Trash2, UserPlus } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { customerRequestLabel, formatEsimDate, ownCustomerSchema, ownEsimSchema, type OwnCustomer, type OwnCustomerInput, type OwnEsimInput } from "@/lib/esim-account";
import { addOwnEsimFn, clearOwnEsimRequestFn, createOwnCustomerLinkFn, createOwnEsimCustomerFn, deleteOwnEsimCustomerFn, getOwnEsimCustomers, removeOwnEsimFn, revokeOwnCustomerLinkFn } from "@/lib/esim.functions";

type Removal = { kind: "customer" | "esim"; id: string; label: string };

const day = (value: string | null) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString("de-DE", { dateStyle: "medium" }) : "–");

/** Customers and eSIMs the owner records by hand. `onLookup` asks the partner about one ICCID. */
export function EsimOwnCustomers({ onLookup, lookupPending }: { onLookup: (iccid: string) => void; lookupPending: boolean }) {
  const load = useServerFn(getOwnEsimCustomers);
  const createFn = useServerFn(createOwnEsimCustomerFn);
  const deleteFn = useServerFn(deleteOwnEsimCustomerFn);
  const removeFn = useServerFn(removeOwnEsimFn);
  const customers = useQuery({ queryKey: ["admin", "esim-own-customers"], queryFn: () => load(), refetchOnWindowFocus: false });
  const form = useRef<HTMLFormElement>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const create = useAdminAction((input: OwnCustomerInput) => createFn({ data: input }), { success: "Kunde angelegt.", onDone: () => form.current?.reset() });
  const remove = useAdminAction(
    (target: Removal) => (target.kind === "customer" ? deleteFn : removeFn)({ data: { id: target.id } }),
    { success: "Eintrag gelöscht.", onDone: () => setRemoval(null) },
  );

  const openWishes = (customers.data ?? []).reduce((sum, customer) => sum + customer.esims.filter((esim) => esim.request).length, 0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = ownCustomerSchema.safeParse({ name: fields.get("name"), email: fields.get("email"), note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    create.mutate(parsed.data);
  };

  return <section className="min-w-0 space-y-4" aria-labelledby="own-customers-heading">
    <div>
      <h2 id="own-customers-heading" className="text-xl font-semibold">Eigene Kunden</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Kunden und eSIMs, die du selbst einträgst. Sie liegen nur hier in deiner Verwaltung; im Partnerkonto wird dadurch nichts angelegt oder gebucht.</p>
    </div>
    <form ref={form} onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2" aria-label="Kunde anlegen">
      <div className="min-w-0 space-y-1.5"><Label htmlFor="own-customer-name">Name</Label><Input id="own-customer-name" name="name" required maxLength={120} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor="own-customer-email">E-Mail (optional)</Label><Input id="own-customer-email" name="email" type="email" maxLength={254} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor="own-customer-note">Notiz (optional)</Label><Input id="own-customer-note" name="note" maxLength={2000} autoComplete="off" /></div>
      <div className="sm:col-span-2"><Button type="submit" disabled={create.isPending}><UserPlus /> Kunde anlegen</Button></div>
    </form>

    {openWishes > 0 && <p role="status" className="rounded-lg border border-highlight/40 bg-highlight/10 p-4 text-sm font-medium">{openWishes === 1 ? "1 offener Kundenwunsch" : `${openWishes} offene Kundenwünsche`} – siehe unten bei der jeweiligen eSIM.</p>}
    {customers.isPending && <p role="status" className="text-sm text-muted-foreground">Kunden werden geladen …</p>}
    {customers.isError && <p role="alert" className="text-sm text-destructive">Die Kunden konnten nicht geladen werden.</p>}
    {customers.data?.length === 0 && <p className="text-sm text-muted-foreground">Noch keine eigenen Kunden angelegt.</p>}
    <ul className="grid gap-4 xl:grid-cols-2" aria-label="Eigene Kunden">
      {customers.data?.map((customer) => <li key={customer.id} className="min-w-0">
        <CustomerCard customer={customer} onLookup={onLookup} lookupPending={lookupPending} onRemove={setRemoval} />
      </li>)}
    </ul>

    <AlertDialog open={removal !== null} onOpenChange={(open) => { if (!open) setRemoval(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{removal?.kind === "customer" ? "Kunde löschen?" : "eSIM-Eintrag löschen?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {removal?.kind === "customer"
              ? `„${removal.label}“ und alle bei diesem Kunden eingetragenen eSIMs werden aus deiner Verwaltung entfernt.`
              : `Der Eintrag ${removal?.label ?? ""} wird aus deiner Verwaltung entfernt.`} Die eSIM selbst bleibt beim Partner unverändert.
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

function CustomerCard({ customer, onLookup, lookupPending, onRemove }: { customer: OwnCustomer; onLookup: (iccid: string) => void; lookupPending: boolean; onRemove: (target: Removal) => void }) {
  const addFn = useServerFn(addOwnEsimFn);
  const linkFn = useServerFn(createOwnCustomerLinkFn);
  const revokeFn = useServerFn(revokeOwnCustomerLinkFn);
  const doneFn = useServerFn(clearOwnEsimRequestFn);
  const form = useRef<HTMLFormElement>(null);
  const [adding, setAdding] = useState(false);
  // The link exists only in this browser tab right after it was created; the server keeps no readable copy.
  const [link, setLink] = useState<string | null>(null);
  const createLink = useAdminAction(() => linkFn({ data: { id: customer.id } }), { success: "Zugangslink erzeugt.", onDone: (result) => setLink(`${window.location.origin}/k/${result.token}`) });
  const revokeLink = useAdminAction(() => revokeFn({ data: { id: customer.id } }), { success: "Zugangslink gesperrt.", onDone: () => setLink(null) });
  const done = useAdminAction((simId: string) => doneFn({ data: { id: simId } }), { success: "Wunsch als erledigt markiert." });
  const add = useAdminAction((input: OwnEsimInput) => addFn({ data: input }), { success: "eSIM eingetragen.", onDone: () => { form.current?.reset(); setAdding(false); } });
  const field = (name: string) => `own-esim-${customer.id}-${name}`;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = ownEsimSchema.safeParse({ customerId: customer.id, iccid: fields.get("iccid"), planLabel: fields.get("planLabel"), validUntil: fields.get("validUntil"), note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    add.mutate(parsed.data);
  };

  return <article className="min-w-0 rounded-xl border border-border bg-card p-4">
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
          <Button className="mt-2" size="sm" variant="outline" disabled={done.isPending} onClick={() => done.mutate(esim.id)}><Check /> Erledigt</Button>
        </div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={lookupPending} onClick={() => onLookup(esim.iccid)}><Search /> Status abfragen</Button>
          <Button size="sm" variant="ghost" onClick={() => onRemove({ kind: "esim", id: esim.id, label: esim.iccid })}><Trash2 /> Eintrag löschen</Button>
        </div>
      </li>)}
    </ul>

    {adding ? <form ref={form} onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-secondary/50 p-3 sm:grid-cols-2" aria-label={`eSIM für ${customer.name} eintragen`}>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("iccid")}>ICCID</Label><Input id={field("iccid")} name="iccid" required inputMode="numeric" maxLength={30} placeholder="18–22 Ziffern" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("plan")}>Tarif (optional)</Label><Input id={field("plan")} name="planLabel" maxLength={120} placeholder="z. B. Europa 10 GB, 30 Tage" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("until")}>Gültig bis (optional)</Label><Input id={field("until")} name="validUntil" type="date" /></div>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("note")}>Notiz (optional)</Label><Input id={field("note")} name="note" maxLength={2000} autoComplete="off" /></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" size="sm" disabled={add.isPending}>eSIM speichern</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Abbrechen</Button></div>
    </form> : <Button className="mt-3" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> eSIM eintragen</Button>}
  </article>;
}
