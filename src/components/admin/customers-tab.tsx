import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, Link2, Phone, Plus, Search, Trash2, UserPlus, Receipt, Smartphone, MessageSquareText, MonitorSmartphone, Package } from "lucide-react";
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
import { CustomerBookings } from "@/components/admin/customer-bookings";
import { CustomerNumberForm } from "@/components/admin/customer-number-form";
import { CustomerInstallfux, InstallfuxSyncButton } from "@/components/admin/customer-installfux";
import { MiniAppCustomerPricesCard } from "@/components/admin/mini-app-customer-prices";
import { MiniAppOrdersTab } from "@/components/admin/mini-app-orders";
import { CustomerCredit } from "@/components/admin/customer-credit";
import { WishDoneDialog, type OpenWish } from "@/components/admin/wish-done-dialog";
import type { AdminNumber, AdminOrder } from "@/lib/admin.server";
import { formatMoney } from "@/lib/sms-rules";
import { Label } from "@/components/ui/label";
import { EsimDetails } from "@/components/admin/esim-accounts";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { ProviderBadge, SandboxWarning } from "@/components/admin/provider-badge";
import { customerOrderKindLabel, customerRequestLabel, formatEsimDate, ownCustomerSchema, ownEsimSchema, type OwnCustomer, type OwnCustomerInput, type OwnEsimInput, type OwnNumberInput } from "@/lib/esim-account";
import { addOwnEsimFn, addOwnNumberFn, lookupAdminEsim, removeOwnNumberFn, clearOwnCustomerOrderFn, createOwnCustomerLinkFn, createOwnEsimCustomerFn, deleteOwnEsimCustomerFn, getOwnEsimCustomers, removeOwnEsimFn, revokeOwnCustomerLinkFn } from "@/lib/esim.functions";

type Removal = { kind: "customer" | "esim" | "number"; id: string; label: string };

const day = (value: string | null) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString("de-DE", { dateStyle: "medium" }) : "–");

/** The owner's customer database: every customer with their eSIMs, SMS numbers, profile link and open wishes. */
export function CustomersTab({ selectedId, view, orders, numbers, numbersError }: { selectedId: string | undefined; view: string | undefined; orders: AdminOrder[]; numbers: AdminNumber[]; numbersError: string | null }) {
  const navigate = useNavigate();
  const load = useServerFn(getOwnEsimCustomers);
  const createFn = useServerFn(createOwnEsimCustomerFn);
  const deleteFn = useServerFn(deleteOwnEsimCustomerFn);
  const removeFn = useServerFn(removeOwnEsimFn);
  const removeNumberFn = useServerFn(removeOwnNumberFn);
  const customers = useQuery({ queryKey: ["admin", "esim-own-customers"], queryFn: () => load(), refetchOnWindowFocus: false });
  const form = useRef<HTMLFormElement>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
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
    {!selectedId && <><div>
      <h1 id="own-customers-heading" className="text-2xl font-bold sm:text-3xl">Kunden</h1>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Deine Kundendatenbank für SMS Nummern, eSIMs und Alias E-Mail. Ein Kunde wird nur hier in deiner Verwaltung angelegt; dadurch wird bei deinen Anbietern nichts angelegt, gebucht oder gekündigt.</p>
    </div>
    <form ref={form} onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2" aria-label="Kunde anlegen">
      <div className="min-w-0 space-y-1.5"><Label htmlFor="own-customer-name">Name</Label><Input id="own-customer-name" name="name" required maxLength={120} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor="own-customer-email">E-Mail (optional)</Label><Input id="own-customer-email" name="email" type="email" maxLength={254} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor="own-customer-note">Notiz (optional)</Label><Input id="own-customer-note" name="note" maxLength={2000} autoComplete="off" /></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" disabled={create.isPending}><UserPlus /> Kunde anlegen</Button><InstallfuxSyncButton /></div>
    </form>

    {openWishes > 0 && <p role="status" className="rounded-lg border border-highlight/40 bg-highlight/10 p-4 text-sm font-medium">{openWishes === 1 ? "1 offener Kundenwunsch" : `${openWishes} offene Kundenwünsche`} – siehe unten beim jeweiligen Kunden.</p>}
    {customers.isPending && <p role="status" className="text-sm text-muted-foreground">Kunden werden geladen …</p>}
    {customers.isError && <p role="alert" className="text-sm text-destructive">Die Kunden konnten nicht geladen werden.</p>}
    {customers.data && <CustomerDataTable customers={customers.data} onOpen={(id) => void navigate({ to: "/admin", search: { bereich: "kunden", kunde: id, ansicht: "buchungen" } })} onRemove={(customer) => setRemoval({ kind: "customer", id: customer.id, label: customer.name })} />}</>}
    {selectedId && customers.isPending && <p role="status">Kundendetails werden geladen …</p>}
    {selectedId && customers.isError && <p role="alert" className="text-destructive">Kundendetails konnten nicht geladen werden.</p>}
    {selectedId && customers.data && !selectedCustomer && <div className="space-y-4"><Button variant="outline" asChild><Link to="/admin" search={{ bereich: "kunden" }}><ArrowLeft /> Zur Kundenliste</Link></Button><p role="status">Dieser Kunde wurde nicht gefunden oder wurde gelöscht.</p></div>}
    {selectedCustomer && <CustomerDetail key={selectedCustomer.id} customer={selectedCustomer} customers={customers.data ?? []} orders={orders} numbers={numbers} numbersError={numbersError} view={view} onRemove={setRemoval} />}

    <AlertDialog open={removal !== null} onOpenChange={(open) => { if (!open) setRemoval(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{removal?.kind === "customer" ? "Kunde löschen?" : removal?.kind === "number" ? "Nummern-Eintrag löschen?" : "eSIM-Eintrag löschen?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {removal?.kind === "customer"
              ? `„${removal.label}“ mit allen eingetragenen eSIMs, Nummern und offenen Aufträgen wird aus deiner Verwaltung entfernt. In der Mini-App für diesen Kunden freigegebene Nummern und deren Preise werden ebenfalls gelöscht.`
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

const DETAIL_VIEWS = [
  { key: "buchungen", label: "Buchungen", icon: Receipt },
  { key: "esims", label: "eSIMs", icon: Smartphone },
  { key: "nummern", label: "SMS Nummern", icon: Phone },
  { key: "geraete", label: "Geräte & SIMs", icon: MonitorSmartphone },
  { key: "mini-app", label: "Mini-App", icon: Package },
  { key: "wuensche", label: "Wünsche", icon: MessageSquareText },
  { key: "zugang", label: "Profilzugang", icon: Link2 },
] as const;

function CustomerDetail({ customer, customers, orders, numbers, numbersError, view, onRemove }: { customer: OwnCustomer; customers: OwnCustomer[]; orders: AdminOrder[]; numbers: AdminNumber[]; numbersError: string | null; view: string | undefined; onRemove: (target: Removal) => void }) {
  const active = DETAIL_VIEWS.some((item) => item.key === view) ? view : "buchungen";
  const wishes = customer.orders.length + customer.esims.filter((sim) => sim.request).length + customer.numbers.filter((number) => number.request).length;
  return <div className="min-w-0 space-y-6">
    <Button variant="ghost" size="sm" asChild><Link to="/admin" search={{ bereich: "kunden" }}><ArrowLeft /> Kundenliste</Link></Button>
    <header className="flex flex-col items-start justify-between gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row">
      <div className="flex min-w-0 flex-1 items-start gap-4"><div className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xl font-bold text-primary" aria-hidden="true">{customer.name.slice(0, 1).toUpperCase()}</div><div className="min-w-0"><p className="text-xs font-semibold uppercase text-muted-foreground">Kundendetails</p><h1 id="own-customers-heading" className="mt-1 break-words text-2xl font-bold sm:text-3xl">{customer.name}</h1><p className="mt-2 break-all text-sm text-muted-foreground">{customer.email ?? "Keine E-Mail hinterlegt"}</p><p className="mt-1 text-xs text-muted-foreground">Kunde seit {formatEsimDate(customer.createdAt)}</p></div></div>
      <Button variant="outline" size="sm" onClick={() => onRemove({ kind: "customer", id: customer.id, label: customer.name })}><Trash2 /> Kunde löschen</Button>
    </header>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-lg border border-border bg-card p-5 sm:grid-cols-4">{[{ label: "eSIMs", value: customer.esims.length }, { label: "SMS Nummern", value: customer.numbers.length }, { label: "Offene Wünsche", value: wishes }, { label: "Profilzugang", value: customer.hasLink ? "Freigegeben" : "Gesperrt" }].map((item) => <div key={item.label} className="min-w-0"><dt className="text-xs text-muted-foreground">{item.label}</dt><dd className="mt-1 break-words text-lg font-semibold">{item.value}</dd></div>)}</dl>
    <CustomerCredit customerId={customer.id} creditCents={customer.creditCents} entries={customer.creditEntries} topups={customer.topups} income={customer.topupIncome} />
    {customer.note && <div className="border-l-2 border-primary pl-4"><h2 className="text-xs font-semibold text-muted-foreground">Interne Notiz</h2><p className="mt-1 whitespace-pre-wrap break-words text-sm">{customer.note}</p></div>}
    <nav aria-label="Kundenbereiche" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">{DETAIL_VIEWS.map((item) => <Button key={item.key} variant={active === item.key ? "default" : "outline"} className="justify-start" asChild><Link to="/admin" search={{ bereich: "kunden", kunde: customer.id, ansicht: item.key }} aria-current={active === item.key ? "page" : undefined}><item.icon className="size-4 shrink-0" />{item.label}{item.key === "wuensche" && wishes > 0 ? ` (${wishes})` : ""}</Link></Button>)}</nav>
    {active === "mini-app" && <div className="space-y-5"><MiniAppCustomerPricesCard customerId={customer.id} /><MiniAppOrdersTab customerId={customer.id} /></div>}
    {active === "geraete" && <CustomerInstallfux customer={customer} customers={customers} />}
    {active === "buchungen" && <CustomerBookings customer={customer} customers={customers} orders={orders} />}
    <CustomerCard customer={customer} numbers={numbers} numbersError={numbersError} view={active} onRemove={onRemove} />
  </div>;
}

function CustomerCard({ customer, numbers, numbersError, view, onRemove }: { customer: OwnCustomer; numbers: AdminNumber[]; numbersError: string | null; view: string | undefined; onRemove: (target: Removal) => void }) {
  const addFn = useServerFn(addOwnEsimFn);
  const linkFn = useServerFn(createOwnCustomerLinkFn);
  const revokeFn = useServerFn(revokeOwnCustomerLinkFn);
  const orderDoneFn = useServerFn(clearOwnCustomerOrderFn);
  const orderDone = useAdminAction((orderId: string) => orderDoneFn({ data: { id: orderId } }), { success: "Auftrag als erledigt markiert." });
  const form = useRef<HTMLFormElement>(null);
  const [adding, setAdding] = useState(false);
  // The link exists only in this browser tab right after it was created; the server keeps no readable copy.
  const [link, setLink] = useState<string | null>(null);
  const createLink = useAdminAction(() => linkFn({ data: { id: customer.id } }), { success: "Zugangslink erzeugt.", onDone: (result) => setLink(`${window.location.origin}/k/${result.token}`) });
  const revokeLink = useAdminAction(() => revokeFn({ data: { id: customer.id } }), { success: "Zugangslink gesperrt.", onDone: () => setLink(null) });
  const [wish, setWish] = useState<OpenWish | null>(null);
  const lookupFn = useServerFn(lookupAdminEsim);
  // Asks the eSIM partner about one ICCID; the answer is shown in this card.
  const lookup = useMutation({ mutationFn: (iccid: string) => lookupFn({ data: { kind: "esim", value: iccid } }) });
  const addNumberFn = useServerFn(addOwnNumberFn);
  const [addingNumber, setAddingNumber] = useState(false);
  const addNumber = useAdminAction((input: OwnNumberInput) => addNumberFn({ data: input }), { success: "Nummer eingetragen.", onDone: () => setAddingNumber(false) });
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
    <div hidden={view !== "zugang"} className="rounded-lg border border-border bg-card p-5">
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

    <div hidden={view !== "wuensche"}>
    <h2 className="text-lg font-semibold">Offene Kundenwünsche</h2>
    {customer.orders.length === 0 && !customer.esims.some((sim) => sim.request) && !customer.numbers.some((number) => number.request) && <p className="mt-3 text-sm text-muted-foreground">Keine offenen Wünsche oder Aufträge.</p>}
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
    {[...customer.esims.map((sim) => ({ ...sim, label: sim.planLabel ?? sim.iccid, target: "esim" as const })), ...customer.numbers.map((number) => ({ ...number, label: number.phoneNumber, target: "number" as const }))].filter((item) => item.request).map((item) => <div key={item.id} className="mt-3 rounded-lg border border-highlight/40 bg-highlight/10 p-4"><p className="break-words text-sm font-semibold">{item.target === "esim" ? "eSIM" : "SMS Nummer"}: {item.label}</p><p className="mt-1 text-sm">{item.request ? customerRequestLabel(item.request) : ""}</p><p className="mt-1 text-xs text-muted-foreground">Angefragt {formatEsimDate(item.requestedAt)}</p><Button className="mt-3" size="sm" variant="outline" onClick={() => { if (item.request) setWish({ id: item.id, target: item.target, request: item.request, label: item.label }); }}><Check /> Erledigt</Button></div>)}
    </div>

    <div hidden={view !== "esims"}>
    <h4 className="mt-4 text-sm font-semibold">eSIMs ({customer.esims.length})</h4>
    {customer.esims.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Noch keine eSIM eingetragen.</p>}
    <ul className="mt-2 space-y-2">
      {customer.esims.map((esim) => <li key={esim.id} className="rounded-lg border border-border bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="break-all font-mono text-sm">{esim.iccid}</p><ProviderBadge provider={esim.provider ?? "legacy"} variant={esim.variant ?? null} /></div>
        {esim.provider === "firsty" && esim.variant === "sandbox" && <SandboxWarning className="mt-2 text-xs" />}
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Tarif</dt><dd className="break-words">{esim.planLabel ?? "–"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd>{day(esim.validUntil)}</dd></div>
        </dl>
        {esim.note && <p className="mt-2 break-words text-sm text-muted-foreground">{esim.note}</p>}
        {esim.request && <div role="status" className="mt-3 rounded-lg border border-highlight/40 bg-highlight/10 p-3 text-sm">
          <p className="font-semibold">Kundenwunsch: {customerRequestLabel(esim.request)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Angefragt {formatEsimDate(esim.requestedAt)}</p>
          <Button className="mt-2" size="sm" variant="outline" onClick={() => { if (esim.request) setWish({ id: esim.id, target: "esim", request: esim.request, label: esim.planLabel ?? esim.iccid }); }}><Check /> Erledigt</Button>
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

    </div>
    <div hidden={view !== "nummern"}>
    <h4 className="mt-5 flex items-center gap-2 text-sm font-semibold"><Phone className="size-4 text-primary" aria-hidden="true" /> SMS Nummern ({customer.numbers.length})</h4>
    {customer.numbers.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Noch keine Nummer eingetragen.</p>}
    <ul className="mt-2 space-y-2">
      {customer.numbers.map((number) => <li key={number.id} className="rounded-lg border border-border bg-card p-3">
        <p className="break-all font-mono text-sm">{number.phoneNumber}</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Tarif</dt><dd className="break-words">{number.planLabel ?? "–"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd>{day(number.validUntil)}</dd></div>
        </dl>
        {number.note && <p className="mt-2 break-words text-sm text-muted-foreground">{number.note}</p>}
        {number.request && <div role="status" className="mt-3 rounded-lg border border-highlight/40 bg-highlight/10 p-3 text-sm">
          <p className="font-semibold">Kundenwunsch: {customerRequestLabel(number.request)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Angefragt {formatEsimDate(number.requestedAt)}</p>
          <Button className="mt-2" size="sm" variant="outline" onClick={() => { if (number.request) setWish({ id: number.id, target: "number", request: number.request, label: number.phoneNumber }); }}><Check /> Erledigt</Button>
        </div>}
        <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => onRemove({ kind: "number", id: number.id, label: number.phoneNumber })}><Trash2 /> Eintrag löschen</Button></div>
      </li>)}
    </ul>
    {addingNumber ? <CustomerNumberForm customer={customer} numbers={numbers} error={numbersError} pending={addNumber.isPending} onSave={(input) => addNumber.mutate(input)} onCancel={() => setAddingNumber(false)} /> : <Button className="mt-3" size="sm" variant="outline" onClick={() => setAddingNumber(true)}><Plus /> Nummer zuordnen / eintragen</Button>}
    </div>
    <WishDoneDialog wish={wish} creditCents={customer.creditCents} onClose={() => setWish(null)} />
  </article>;
}
