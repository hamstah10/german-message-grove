import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link2, Loader2, RefreshCw, Smartphone, Unlink } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OwnCustomer } from "@/lib/esim-account";
import { parseCustomerCredit } from "@/lib/customer-credit";
import { formatDateTime } from "@/lib/format";
import {
  installfuxName,
  TOPUP_MAX_MONTHS,
  type InstallfuxCustomer,
  type InstallfuxSim,
  type InstallfuxTopupInput,
} from "@/lib/installfux";
import {
  getInstallfuxCustomersFn,
  setInstallfuxLinkFn,
  syncInstallfuxCustomersFn,
  topupInstallfuxSimFn,
} from "@/lib/installfux.functions";
import { formatMoney } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

type TopupTarget = { sim: InstallfuxSim; customer: string; device: string };

const simTitle = (sim: InstallfuxSim) =>
  [sim.carrier || (sim.esim ? "eSIM" : "SIM"), sim.plan].filter(Boolean).join(" · ");

/** A shop customer's phones, SIMs and numbers from the same customer in installFUX, read live; top-ups are booked there. */
export function CustomerInstallfux({ customer, customers }: { customer: OwnCustomer; customers: OwnCustomer[] }) {
  const load = useServerFn(getInstallfuxCustomersFn);
  const linkFn = useServerFn(setInstallfuxLinkFn);
  const query = useQuery({ queryKey: ["admin", "installfux"], queryFn: () => load(), refetchOnWindowFocus: false });
  const [target, setTarget] = useState<TopupTarget | null>(null);
  const link = useAdminAction((installfuxId: string | null) => linkFn({ data: { customerId: customer.id, installfuxId } }), {
    success: "Verknüpfung gespeichert.",
  });

  const remote = query.data?.customers ?? [];
  const linked = remote.find((entry) => entry.id === customer.installfuxId);
  const takenIds = new Set(customers.flatMap((entry) => (entry.installfuxId ? [entry.installfuxId] : [])));
  const free = remote.filter((entry) => !takenIds.has(entry.id));
  const problem = query.isError ? "Die Daten konnten nicht geladen werden. Bitte versuche es erneut." : (query.data?.error ?? null);

  function handleLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get("installfuxId") ?? "");
    if (id) link.mutate(id);
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6" aria-labelledby="installfux-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="installfux-heading" className="text-lg font-semibold">Geräte & SIMs</h2>
          <p className="text-xs text-muted-foreground">Live aus installFUX auf deinem Mac, im Shop wird davon nichts gespeichert.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            {query.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />} Aktualisieren
          </Button>
          {customer.installfuxId && (
            <Button variant="ghost" size="sm" onClick={() => link.mutate(null)} disabled={link.isPending}>
              <Unlink /> Verknüpfung lösen
            </Button>
          )}
        </div>
      </div>

      {query.isLoading && <Loader2 className="size-5 animate-spin text-ink-soft" />}
      {problem && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{problem}</p>}

      {query.data && !problem && customer.installfuxId && !linked && (
        <p role="status" className="text-sm text-ink-soft">Der verknüpfte Kunde wurde in installFUX nicht mehr gefunden.</p>
      )}
      {linked && <Devices customer={linked} onTopup={setTarget} />}

      {query.data && !problem && !customer.installfuxId && (
        free.length === 0 ? (
          <p className="text-sm text-ink-soft">Noch nicht verknüpft, und in installFUX gibt es keinen freien Kunden dafür.</p>
        ) : (
          <form onSubmit={handleLink} className="space-y-2">
            <Label htmlFor="installfux-pick">Mit diesem Kunden in installFUX verknüpfen</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select id="installfux-pick" name="installfuxId" required defaultValue="" className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm">
                <option value="" disabled>Bitte wählen …</option>
                {free.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {[installfuxName(entry) || "Ohne Namen", entry.phone].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
              <Button type="submit" disabled={link.isPending}><Link2 /> Verknüpfen</Button>
            </div>
          </form>
        )
      )}

      <Dialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent>
          {target && <TopupForm key={target.sim.id} target={target} onClose={() => setTarget(null)} />}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Links all installFUX customers to the shop's customers and adds the ones the shop does not have yet. */
export function InstallfuxSyncButton() {
  const syncFn = useServerFn(syncInstallfuxCustomersFn);
  const queryClient = useQueryClient();
  const sync = useMutation({
    mutationFn: () => syncFn(),
    onSuccess: (result) => {
      if (!result.ok) return void toast.error(result.error);
      const parts = [`${result.linked} verknüpft`, `${result.created} neu angelegt`];
      if (result.unclear.length) parts.push(`nicht eindeutig: ${result.unclear.join(", ")}`);
      toast.success(`Abgleich mit installFUX: ${parts.join(", ")}.`);
    },
    onError: () => toast.error("Der Abgleich ist fehlgeschlagen. Bitte versuche es erneut."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
  return (
    <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending}>
      {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Mit installFUX abgleichen
    </Button>
  );
}

function Devices({
  customer,
  onTopup,
}: {
  customer: InstallfuxCustomer;
  onTopup: (target: TopupTarget) => void;
}) {
  const name = installfuxName(customer) || "Ohne Namen";
  return (
    <div className="space-y-4">
      {customer.openAmount > 0 && (
        <p className="text-sm font-medium text-destructive">
          Offen in installFUX: {formatMoney(Math.round(customer.openAmount * 100), "EUR")}
        </p>
      )}
      {customer.devices.length === 0 && <p className="text-sm text-ink-soft">Keine Geräte hinterlegt.</p>}
      <div className="space-y-4">
        {customer.devices.map((device) => (
          <div key={device.id} className="rounded-md border border-border p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <Smartphone className="size-4 shrink-0 text-primary" />
              <p className="min-w-0 font-medium break-words">
                {device.name || "Gerät"}
                {device.model && <span className="font-normal text-ink-soft"> · {device.model}</span>}
              </p>
            </div>

            <ul className="mt-3 divide-y divide-border">
              {device.sims.map((sim) => (
                <li key={sim.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium break-words">
                      {simTitle(sim)}
                      {!sim.active && <span className="font-normal text-ink-soft"> (inaktiv)</span>}
                    </p>
                    <p className="break-words text-ink-soft">
                      {[
                        sim.number,
                        sim.region,
                        sim.validUntil ? `gültig bis ${formatDateTime(sim.validUntil)}` : "kein Ablaufdatum",
                        sim.prepaid
                          ? `Guthaben ${formatMoney(Math.round(sim.balance * 100), sim.currency || "EUR")}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => onTopup({ sim, customer: name, device: device.name || "Gerät" })}
                  >
                    Aufladung buchen
                  </Button>
                </li>
              ))}
              {device.vpns.map((vpn) => (
                <li key={vpn.id} className="py-2.5 text-sm">
                  <p className="font-medium">VPN · {[vpn.provider, vpn.plan].filter(Boolean).join(" · ")}</p>
                  <p className="text-ink-soft">
                    {vpn.validUntil ? `gültig bis ${formatDateTime(vpn.validUntil)}` : "kein Ablaufdatum"}
                  </p>
                </li>
              ))}
            </ul>

            {device.messengers.some((entry) => entry.number || entry.username || entry.accountId) && (
              <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                {device.messengers
                  .filter((entry) => entry.number || entry.username || entry.accountId)
                  .map((entry) => (
                    <li key={entry.service} className="rounded-md bg-muted px-2 py-1 break-all">
                      <span className="font-medium">{entry.service}</span>{" "}
                      {[entry.number, entry.username, entry.accountId].filter(Boolean).join(" · ")}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function TopupForm({ target, onClose }: { target: TopupTarget; onClose: () => void }) {
  const topup = useServerFn(topupInstallfuxSimFn);
  const [mode, setMode] = useState<"months" | "date">("months");
  const [problem, setProblem] = useState<string | null>(null);
  const book = useAdminAction((input: InstallfuxTopupInput) => topup({ data: input }), {
    success: "Aufladung in installFUX gebucht.",
    onDone: onClose,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amountCents = parseCustomerCredit(String(form.get("amount") ?? ""));
    if (amountCents === null || amountCents > 1_000_000) return setProblem("Bitte einen Betrag in Euro eingeben.");
    const base = { simId: target.sim.id, amountCents, paid: form.get("paid") === "on" };
    if (mode === "date") {
      const validUntil = String(form.get("validUntil") ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) return setProblem("Bitte ein Ablaufdatum wählen.");
      setProblem(null);
      return book.mutate({ ...base, validUntil });
    }
    const months = Number(form.get("months"));
    if (!Number.isInteger(months) || months < 1 || months > TOPUP_MAX_MONTHS) {
      return setProblem(`Bitte 1 bis ${TOPUP_MAX_MONTHS} Monate angeben.`);
    }
    setProblem(null);
    book.mutate({ ...base, months });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <DialogHeader>
        <DialogTitle>Aufladung buchen</DialogTitle>
        <DialogDescription>
          {target.customer} · {target.device} · {simTitle(target.sim)}. Bisher{" "}
          {target.sim.validUntil ? `gültig bis ${formatDateTime(target.sim.validUntil)}` : "ohne Ablaufdatum"}. Die
          Buchung setzt in installFUX das neue Ablaufdatum und legt dort die Buchung „Aufladung“ an.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-2">
        <Label htmlFor="topup-amount">Betrag in Euro</Label>
        <Input id="topup-amount" name="amount" inputMode="decimal" placeholder="15" autoComplete="off" required />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Neues Ablaufdatum</legend>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={mode === "months" ? "default" : "outline"} onClick={() => setMode("months")}>
            Monate dazu
          </Button>
          <Button type="button" size="sm" variant={mode === "date" ? "default" : "outline"} onClick={() => setMode("date")}>
            Festes Datum
          </Button>
        </div>
        {mode === "months" ? (
          <Input name="months" type="number" min={1} max={TOPUP_MAX_MONTHS} defaultValue={1} aria-label="Monate ab bisherigem Ablaufdatum" />
        ) : (
          <Input name="validUntil" type="date" aria-label="Neues Ablaufdatum" />
        )}
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="paid" className="size-4 accent-primary" /> Bereits bezahlt
      </label>

      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={book.isPending}>
          Abbrechen
        </Button>
        <Button type="submit" disabled={book.isPending}>
          {book.isPending && <Loader2 className="animate-spin" />} Aufladung buchen
        </Button>
      </DialogFooter>
    </form>
  );
}
