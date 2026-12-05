import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { creditAfterDeduction, parseCustomerCredit, type SettleWishInput } from "@/lib/customer-credit";
import { customerRequestLabel, type CustomerRequest, type CustomerRequestTarget } from "@/lib/esim-account";
import { settleCustomerWishFn } from "@/lib/esim.functions";
import { formatMoney } from "@/lib/sms-rules";

export type OpenWish = { id: string; target: CustomerRequestTarget; request: CustomerRequest; label: string };

/** Closing an extend or cancel wish: the owner names the amount, which is taken from the customer's credit. */
export function WishDoneDialog({ wish, creditCents, onClose }: { wish: OpenWish | null; creditCents: number; onClose: () => void }) {
  return <Dialog open={wish !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent>{wish && <WishDoneForm key={wish.id} wish={wish} creditCents={creditCents} onClose={onClose} />}</DialogContent>
  </Dialog>;
}

function WishDoneForm({ wish, creditCents, onClose }: { wish: OpenWish; creditCents: number; onClose: () => void }) {
  // A cancellation usually costs nothing; an extension has no stored price, so the owner types it.
  const [text, setText] = useState(wish.request === "cancel" ? "0" : "");
  const settleFn = useServerFn(settleCustomerWishFn);
  const settle = useAdminAction((input: SettleWishInput) => settleFn({ data: input }), { success: "Wunsch erledigt, Guthaben aktualisiert.", onDone: onClose });
  const amount = parseCustomerCredit(text);
  const rest = amount === null ? null : creditAfterDeduction(creditCents, amount);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (amount === null || rest === null) return;
    settle.mutate({ id: wish.id, target: wish.target, amountCents: amount });
  };
  return <form onSubmit={submit} className="space-y-4" aria-label="Wunsch erledigen">
    <DialogHeader>
      <DialogTitle>{customerRequestLabel(wish.request)} erledigen</DialogTitle>
      <DialogDescription className="break-words">{wish.target === "esim" ? "eSIM" : "SMS Nummer"} {wish.label}. Der Betrag wird sofort vom Kundenguthaben abgezogen; beim Anbieter ändert sich dadurch nichts.</DialogDescription>
    </DialogHeader>
    <div className="space-y-1.5">
      <Label htmlFor="wish-amount">Betrag abziehen (€)</Label>
      <Input id="wish-amount" inputMode="decimal" required autoComplete="off" placeholder="z. B. 10" value={text} onChange={(event) => setText(event.target.value)} />
    </div>
    <dl className="grid grid-cols-2 gap-3 rounded-lg bg-secondary/50 p-3 text-sm">
      <div><dt className="text-xs text-muted-foreground">Guthaben jetzt</dt><dd className="font-semibold">{formatMoney(creditCents, "eur")}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Guthaben danach</dt><dd className="font-semibold text-primary" aria-label="Guthaben danach">{rest === null ? "–" : formatMoney(rest, "eur")}</dd></div>
    </dl>
    {text.trim() !== "" && amount === null && <p role="alert" className="text-sm text-destructive">Bitte einen gültigen Eurobetrag ab 0 eingeben.</p>}
    {amount !== null && rest === null && <p role="alert" className="text-sm text-destructive">Das Guthaben reicht dafür nicht. Erhöhe zuerst das Guthaben oder ziehe weniger ab.</p>}
    <DialogFooter>
      <Button type="button" variant="ghost" disabled={settle.isPending} onClick={onClose}>Abbrechen</Button>
      <Button type="submit" disabled={settle.isPending || rest === null}><Check /> Erledigt &amp; abziehen</Button>
    </DialogFooter>
  </form>;
}
