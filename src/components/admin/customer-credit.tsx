import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Pencil, Save, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminAction } from "./use-admin-action";
import { formatPaysafeCode, parseCustomerCredit, type CustomerCreditInput } from "@/lib/customer-credit";
import { clearCustomerTopupFn, setCustomerCreditFn } from "@/lib/esim.functions";
import { CodeChip } from "./code-chip";
import { formatMoney } from "@/lib/sms-rules";
import { customerRequestLabel, formatEsimDate, type CreditEntry, type CustomerTopup } from "@/lib/esim-account";

export function CustomerCredit({ customerId, creditCents, entries, topups }: { customerId: string; creditCents: number; entries: CreditEntry[]; topups: CustomerTopup[] }) {
  const topupDoneFn = useServerFn(clearCustomerTopupFn);
  const topupDone = useAdminAction((id: string) => topupDoneFn({ data: { id } }), { success: "Aufladung als erledigt markiert." });
  const [editing, setEditing] = useState(false);
  const saveFn = useServerFn(setCustomerCreditFn);
  const save = useAdminAction((input: CustomerCreditInput) => saveFn({ data: input }), { success: "Kundenguthaben gespeichert.", onDone: () => setEditing(false) });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("credit");
    const cents = typeof value === "string" ? parseCustomerCredit(value) : null;
    if (cents === null) { toast.error("Bitte einen gültigen Eurobetrag ab 0 mit höchstens zwei Nachkommastellen eingeben."); return; }
    save.mutate({ customerId, creditCents: cents });
  }
  return <section aria-label="Kundenguthaben" className="rounded-lg border border-border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-sm font-semibold"><Wallet className="size-4 text-primary" />Kundenguthaben</h2><p className="mt-1 text-2xl font-bold text-primary" aria-label="Gespeichertes Guthaben">{formatMoney(creditCents, "eur")}</p></div>{!editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Guthaben ändern</Button>}</div>
    {editing && <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3" aria-label="Kundenguthaben bearbeiten"><div className="min-w-0 flex-1 basis-48 space-y-1.5"><Label htmlFor={`customer-credit-${customerId}`}>Neuer Guthabenstand (€)</Label><Input id={`customer-credit-${customerId}`} name="credit" inputMode="decimal" required autoComplete="off" defaultValue={(creditCents / 100).toFixed(2).replace(".", ",")} /></div><Button type="submit" size="sm" disabled={save.isPending}><Save /> Speichern</Button><Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => setEditing(false)}><X /> Abbrechen</Button></form>}
    {topups.length > 0 && <div className="mt-4 rounded-lg border border-highlight/40 bg-highlight/10 p-3">
      <h3 className="text-sm font-semibold">Aufladungen per Paysafe-Code ({topups.length})</h3>
      <p className="mt-1 text-xs text-muted-foreground">Vom Kunden im Profil eingereicht. Der Betrag ist seine Angabe – prüfe den Code selbst und trage das Guthaben oben ein. „Erledigt“ löscht den gespeicherten Code.</p>
      <ul className="mt-2 divide-y divide-border text-sm" aria-label="Eingereichte Paysafe-Codes">{topups.map((topup) => <li key={topup.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
        <div className="min-w-0"><CodeChip code={formatPaysafeCode(topup.code)} /><p className="mt-1 text-xs text-muted-foreground">{formatMoney(topup.amountCents, "eur")} angegeben · {formatEsimDate(topup.createdAt)}</p></div>
        <Button size="sm" variant="outline" disabled={topupDone.isPending} onClick={() => topupDone.mutate(topup.id)}><Check /> Erledigt</Button>
      </li>)}</ul>
    </div>}
    {entries.length > 0 && <div className="mt-4"><h3 className="text-xs font-semibold text-muted-foreground">Abbuchungen</h3><ul className="mt-2 divide-y divide-border text-sm" aria-label="Abbuchungen vom Guthaben">{entries.map((entry) => <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2"><div className="min-w-0"><p className="break-words font-medium">{customerRequestLabel(entry.request)} · {entry.target === "esim" ? "eSIM" : "SMS Nummer"} {entry.itemLabel}</p><p className="text-xs text-muted-foreground">{formatEsimDate(entry.createdAt)} · danach {formatMoney(entry.balanceAfterCents, "eur")}</p></div><p className="font-semibold text-destructive">−{formatMoney(entry.amountCents, "eur")}</p></li>)}</ul></div>}
  </section>;
}