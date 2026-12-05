import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Pencil, Save, Trash2, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminAction } from "./use-admin-action";
import { formatPaysafeCode, parseCustomerCredit, parseTopupAmount, topupRedemptionState, type BookTopupInput, type CustomerCreditInput } from "@/lib/customer-credit";
import { bookCustomerTopupFn, clearCustomerTopupFn, deleteTopupIncomeFn, markCustomerTopupRedeemedFn, setCustomerCreditFn } from "@/lib/esim.functions";
import { CopyButton } from "@/components/copy-button";
import { formatMoney } from "@/lib/sms-rules";
import { customerRequestLabel, formatEsimDate, type CreditEntry, type CustomerTopup, type TopupIncome } from "@/lib/esim-account";

export function CustomerCredit({ customerId, creditCents, entries, topups, income }: { customerId: string; creditCents: number; entries: CreditEntry[]; topups: CustomerTopup[]; income: TopupIncome[] }) {
  const topupDoneFn = useServerFn(clearCustomerTopupFn);
  const topupDone = useAdminAction((id: string) => topupDoneFn({ data: { id } }), { success: "Aufladung verworfen." });
  const bookFn = useServerFn(bookCustomerTopupFn);
  const book = useAdminAction((input: BookTopupInput) => bookFn({ data: input }), { success: "Aufladung als Einnahme gebucht." });
  const redeemFn = useServerFn(markCustomerTopupRedeemedFn);
  const redeem = useAdminAction((id: string) => redeemFn({ data: { id } }), { success: "Code als eingelöst markiert." });
  const unbookFn = useServerFn(deleteTopupIncomeFn);
  const unbook = useAdminAction((id: string) => unbookFn({ data: { id } }), { success: "Buchung gelöscht." });
  function bookTopup(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const amountCents = parseTopupAmount(String(new FormData(event.currentTarget).get("amount") ?? ""));
    if (amountCents === null) { toast.error("Bitte den Buchungsbetrag in Euro eingeben (1 bis 1.000 €)."); return; }
    book.mutate({ id, amountCents });
  }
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
      <p className="mt-1 text-xs text-muted-foreground">Vom Kunden im Profil eingereicht. Buchen und Einlösen sind getrennt. Der Code bleibt nach der Buchung sichtbar, bis du ihn ausdrücklich als eingelöst markierst. Das Kundenguthaben änderst du weiterhin von Hand.</p>
      <ul className="mt-2 divide-y divide-border text-sm" aria-label="Eingereichte Paysafe-Codes">{topups.map((topup) => <li key={topup.id} className="space-y-2 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted-foreground">Paysafe-Code</p><p className="mt-1 break-words font-mono text-base font-semibold text-primary" aria-label="Vollständiger Paysafe-Code">{formatPaysafeCode(topup.code)}</p><p className="mt-1 text-xs text-muted-foreground">{formatMoney(topup.amountCents, "eur")} angegeben · {formatEsimDate(topup.createdAt)}</p></div><CopyButton value={topup.code} label="Paysafe-Code kopieren" /></div>
        <form onSubmit={(event) => bookTopup(event, topup.id)} className="flex flex-wrap items-end gap-2" aria-label={`Aufladung mit Code-Ende ${topup.code.slice(-4)} buchen`}>
          <div className="w-32 space-y-1.5"><Label htmlFor={`topup-amount-${topup.id}`}>Buchungsbetrag (€)</Label><Input id={`topup-amount-${topup.id}`} name="amount" inputMode="decimal" required autoComplete="off" className="bg-card" defaultValue={(topup.amountCents / 100).toFixed(2).replace(".", ",").replace(",00", "")} /></div>
          <Button type="submit" size="sm" disabled={book.isPending || topupDone.isPending}><Check /> Als Einnahme buchen</Button>
          <Button type="button" size="sm" variant="ghost" disabled={book.isPending || topupDone.isPending} onClick={() => topupDone.mutate(topup.id)}><X /> Verwerfen</Button>
        </form>
      </li>)}</ul>
    </div>}
    {income.length > 0 && <div className="mt-4"><h3 className="text-xs font-semibold text-muted-foreground">Gebuchte Aufladungen</h3><ul className="mt-2 divide-y divide-border text-sm" aria-label="Gebuchte Aufladungen">{income.map((entry) => {
      const state = topupRedemptionState(entry);
      return <li key={entry.id} className="space-y-2 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">{entry.code ? formatPaysafeCode(entry.code) : `Paysafe-Code, endet auf ${entry.codeEnd}`}</p>
            <p className="text-xs text-muted-foreground">Gebucht {formatEsimDate(entry.bookedAt)} · {state === "redeemed" ? `Eingelöst ${formatEsimDate(entry.redeemedAt)}` : state === "pending" ? "Noch nicht als eingelöst markiert" : "Einlösestatus unbekannt · Code früher gelöscht"}</p>
            {entry.statedCents !== entry.amountCents && <p className="text-xs text-muted-foreground">Angegeben waren {formatMoney(entry.statedCents, "eur")}</p>}
          </div>
          <p className="font-semibold text-signal-strong">+{formatMoney(entry.amountCents, "eur")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {entry.code && <><CopyButton value={entry.code} label="Paysafe-Code kopieren" /><Button size="sm" variant="outline" disabled={redeem.isPending} onClick={() => { if (window.confirm("Hast du diesen Code selbst eingelöst? Der vollständige Code wird danach gelöscht. Die Buchung und das Kundenguthaben bleiben unverändert.")) redeem.mutate(entry.id); }}><Check /> Als eingelöst markieren</Button></>}
          <Button size="icon" variant="ghost" title="Buchung löschen" aria-label={`Buchung über ${formatMoney(entry.amountCents, "eur")} löschen`} disabled={unbook.isPending} onClick={() => { if (window.confirm("Buchung löschen? Auch ein noch gespeicherter Code wird entfernt. Das Kundenguthaben bleibt unverändert.")) unbook.mutate(entry.id); }}><Trash2 /></Button>
        </div>
      </li>;
    })}</ul></div>}
    {entries.length > 0 && <div className="mt-4"><h3 className="text-xs font-semibold text-muted-foreground">Abbuchungen</h3><ul className="mt-2 divide-y divide-border text-sm" aria-label="Abbuchungen vom Guthaben">{entries.map((entry) => <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2"><div className="min-w-0"><p className="break-words font-medium">{customerRequestLabel(entry.request)} · {entry.target === "esim" ? "eSIM" : "SMS Nummer"} {entry.itemLabel}</p><p className="text-xs text-muted-foreground">{formatEsimDate(entry.createdAt)} · danach {formatMoney(entry.balanceAfterCents, "eur")}</p></div><p className="font-semibold text-destructive">−{formatMoney(entry.amountCents, "eur")}</p></li>)}</ul></div>}
  </section>;
}