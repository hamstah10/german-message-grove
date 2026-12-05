import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminNumber } from "@/lib/admin.server";
import { activeCustomerNumbers, customerNumberFields } from "@/lib/customer-number-selection";
import { countryLabel, formatDateTime } from "@/lib/format";
import { ownNumberSchema, type OwnCustomer, type OwnNumberInput } from "@/lib/esim-account";

export function CustomerNumberForm({ customer, numbers, error, pending, onSave, onCancel }: {
  customer: OwnCustomer; numbers: AdminNumber[]; error: string | null; pending: boolean;
  onSave: (input: OwnNumberInput) => void; onCancel: () => void;
}) {
  const [mode, setMode] = useState<"existing" | "manual">("existing");
  const [selectedId, setSelectedId] = useState("");
  const active = activeCustomerNumbers(numbers);
  const selected = active.find((number) => String(number.id) === selectedId);
  const selectedFields = selected ? customerNumberFields(selected) : null;
  const field = (name: string) => `customer-number-${customer.id}-${name}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "existing" && (!selectedFields || error)) { toast.error("Bitte eine aktive Nummer auswählen."); return; }
    const fields = new FormData(event.currentTarget);
    const parsed = ownNumberSchema.safeParse({ customerId: customer.id, ...(mode === "existing" ? selectedFields : { phoneNumber: fields.get("phoneNumber"), planLabel: fields.get("planLabel"), validUntil: fields.get("validUntil") }), note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    onSave(parsed.data);
  }

  return <form onSubmit={submit} className="mt-3 grid min-w-0 gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2" aria-label={`Nummer für ${customer.name} eintragen`}>
    <div className="flex flex-wrap gap-2 sm:col-span-2" aria-label="Nummernquelle">
      <Button type="button" size="sm" variant={mode === "existing" ? "default" : "outline"} aria-pressed={mode === "existing"} onClick={() => setMode("existing")}>Aus Meine Nummern</Button>
      <Button type="button" size="sm" variant={mode === "manual" ? "default" : "outline"} aria-pressed={mode === "manual"} onClick={() => setMode("manual")}>Manuell eintragen</Button>
    </div>
    {mode === "existing" ? <>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("existing")}>Aktive Nummer</Label>
        <select id={field("existing")} required value={selectedId} onChange={(event) => setSelectedId(event.target.value)} disabled={!!error || active.length === 0} className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="">Nummer auswählen …</option>
          {active.map((number) => <option key={number.id} value={String(number.id)}>{number.phoneNumber} · {countryLabel(number.countryCode, number.countryName)} · {number.numberType}</option>)}
        </select>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive sm:col-span-2">Die aktiven Nummern konnten nicht geladen werden. Bitte aktualisiere die Seite.</p> : active.length === 0 ? <p role="status" className="text-sm text-muted-foreground sm:col-span-2">Keine aktiven Nummern in „Meine Nummern“ vorhanden.</p> : null}
      {selected && <dl className="grid grid-cols-1 gap-3 rounded-lg bg-secondary/50 p-3 text-sm sm:col-span-2 sm:grid-cols-2"><div className="min-w-0"><dt className="text-xs text-muted-foreground">Tarif</dt><dd className="break-words">{selectedFields?.planLabel}</dd></div><div><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd>{formatDateTime(selected.expiresAt)}</dd></div></dl>}
    </> : <>
      <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("phone")}>Telefonnummer</Label><Input id={field("phone")} name="phoneNumber" required inputMode="tel" maxLength={30} placeholder="z. B. +44 7700 900123" autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("plan")}>Tarif (optional)</Label><Input id={field("plan")} name="planLabel" maxLength={120} autoComplete="off" /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor={field("until")}>Gültig bis (optional)</Label><Input id={field("until")} name="validUntil" type="date" /></div>
    </>}
    <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor={field("note")}>Notiz (optional)</Label><Input id={field("note")} name="note" maxLength={2000} autoComplete="off" /></div>
    <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" size="sm" disabled={pending || (mode === "existing" && (!selected || !!error))}>{mode === "existing" ? "Nummer zuordnen" : "Nummer speichern"}</Button><Button type="button" size="sm" variant="ghost" onClick={onCancel}>Abbrechen</Button></div>
  </form>;
}