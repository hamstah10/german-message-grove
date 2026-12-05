import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Save, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminAction } from "./use-admin-action";
import { parseCustomerCredit, type CustomerCreditInput } from "@/lib/customer-credit";
import { setCustomerCreditFn } from "@/lib/esim.functions";
import { formatMoney } from "@/lib/sms-rules";

export function CustomerCredit({ customerId, creditCents }: { customerId: string; creditCents: number }) {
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
  return <section aria-label="Kundenguthaben" className="border-b border-border pb-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-sm font-semibold"><Wallet className="size-4 text-primary" />Kundenguthaben</h2><p className="mt-1 text-2xl font-bold text-primary" aria-label="Gespeichertes Guthaben">{formatMoney(creditCents, "eur")}</p></div>{!editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Guthaben ändern</Button>}</div>
    {editing && <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3" aria-label="Kundenguthaben bearbeiten"><div className="min-w-0 flex-1 basis-48 space-y-1.5"><Label htmlFor={`customer-credit-${customerId}`}>Neuer Guthabenstand (€)</Label><Input id={`customer-credit-${customerId}`} name="credit" inputMode="decimal" required autoComplete="off" defaultValue={(creditCents / 100).toFixed(2).replace(".", ",")} /></div><Button type="submit" size="sm" disabled={save.isPending}><Save /> Speichern</Button><Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => setEditing(false)}><X /> Abbrechen</Button></form>}
  </section>;
}