import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Mail } from "lucide-react";
import { useState } from "react";

import { Flag } from "@/components/flag";
import { numberStatusBadge, StatusBadge } from "@/components/status-badge";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cancelNumberFn, renewNumberFn } from "@/lib/admin.functions";
import type { AdminNumber } from "@/lib/admin.server";
import { countryLabel, formatDateTime } from "@/lib/format";
import {
  CANCEL_CLOSES_AFTER_MINUTES,
  durationLabel,
  numberTypeLabel,
  RENEW_PACKAGES,
  type RenewPackage,
} from "@/lib/sms-rules";
import { useAdminAction } from "./use-admin-action";

// One id per opened dialog: repeating the same click can never charge or refund twice.
interface PendingAction {
  number: AdminNumber;
  actionId: string;
}

export function NumbersTab({ numbers, error }: { numbers: AdminNumber[]; error: string | null }) {
  const [renewing, setRenewing] = useState<PendingAction | null>(null);
  const [renewPackage, setRenewPackage] = useState<RenewPackage>("oneMonth");
  const [cancelling, setCancelling] = useState<PendingAction | null>(null);
  const [showActive, setShowActive] = useState(true);

  const renew = useAdminAction(useServerFn(renewNumberFn), { success: "Nummer verlängert" });
  const cancel = useAdminAction(useServerFn(cancelNumberFn), {
    success: "Nummer storniert, Betrag erstattet",
  });

  if (error) {
    return (
      <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
        Die Nummern konnten nicht geladen werden: {error}
      </p>
    );
  }
  if (numbers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-input bg-card p-10 text-center">
        <h2 className="text-lg font-semibold">Noch keine Nummern</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Hier erscheinen alle Nummern aus deinem Temp-Number-Konto.
        </p>
      </div>
    );
  }

  const activeCount = numbers.filter((number) => number.status === "active").length;
  const shown = numbers.filter((number) => (number.status === "active") === showActive);

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-card">
      <div className="mb-4 inline-flex rounded-lg border border-border bg-secondary p-1 text-sm font-semibold">
        {(
          [
            [true, "Aktiv", activeCount],
            [false, "Inaktiv", numbers.length - activeCount],
          ] as const
        ).map(([value, label, count]) => (
          <button
            key={label}
            type="button"
            aria-pressed={showActive === value}
            onClick={() => setShowActive(value)}
            className={
              showActive === value
                ? "rounded-md bg-card px-4 py-1.5 text-primary shadow-card"
                : "rounded-md px-4 py-1.5 text-ink-soft hover:text-foreground"
            }
          >
            {label} <span className="ml-1 text-xs text-muted-foreground">{count}</span>
          </button>
        ))}
      </div>
      <p className="mb-3 text-sm text-ink-soft">
        Alle Nummern deines Temp-Number-Kontos. Eine Stornierung mit Erstattung ist nur 15 bis{" "}
        {CANCEL_CLOSES_AFTER_MINUTES} Minuten nach dem Kauf möglich, solange keine SMS angekommen
        ist.
      </p>
      <div className="stack-table-wrap overflow-x-auto">
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead>Nummer</TableHead>
              <TableHead>Land</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Gültig bis</TableHead>
              <TableHead>Käufer</TableHead>
              <TableHead className="text-right">Aktionen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((number) => {
              const badge = numberStatusBadge(number.status);
              return (
                <TableRow key={number.id}>
                  <TableCell data-label="Nummer" className="whitespace-nowrap font-mono">
                    {number.phoneNumber}
                  </TableCell>
                  <TableCell data-label="Land">
                    <p className="flex items-center gap-2">
                      {number.countryCode && <Flag code={number.countryCode} />}
                      {countryLabel(number.countryCode, number.countryName)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {numberTypeLabel(number.numberType)}
                    </p>
                  </TableCell>
                  <TableCell data-label="Status">
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                  </TableCell>
                  <TableCell data-label="Gültig bis" className="whitespace-nowrap">
                    {formatDateTime(number.expiresAt)}
                  </TableCell>
                  <TableCell data-label="Käufer" className="max-w-44 @3xl:truncate">
                    {number.buyerEmail ?? (
                      <span className="text-muted-foreground">nicht aus dem Shop</span>
                    )}
                  </TableCell>
                  <TableCell className="stack-actions">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="secondary" asChild>
                        <Link to="/admin" search={{ bereich: "posteingang", nummer: number.id }}>
                          <Mail /> SMS ansehen
                        </Link>
                      </Button>
                      {number.status === "active" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRenewing({ number, actionId: crypto.randomUUID() })}
                          >
                            Verlängern
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setCancelling({ number, actionId: crypto.randomUUID() })}
                          >
                            Stornieren
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={renewing !== null} onOpenChange={(open) => !open && setRenewing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nummer verlängern</DialogTitle>
            <DialogDescription>
              Die neue Laufzeit wird an das aktuelle Ablaufdatum von{" "}
              <span className="font-mono">{renewing?.number.phoneNumber}</span> angehängt. Dein
              Guthaben bei Temp Number wird zum aktuellen Preis belastet.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="renew-package">Verlängern um</Label>
            <select
              id="renew-package"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={renewPackage}
              onChange={(event) => setRenewPackage(event.target.value as RenewPackage)}
            >
              {RENEW_PACKAGES.map((entry) => (
                <option key={entry} value={entry}>
                  {durationLabel(entry)}
                </option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenewing(null)}>
              Abbrechen
            </Button>
            <Button
              disabled={renew.isPending}
              onClick={() => {
                if (renewing) {
                  renew.mutate({
                    data: {
                      numberId: renewing.number.id,
                      renewPackage,
                      actionId: renewing.actionId,
                    },
                  });
                }
                setRenewing(null);
              }}
            >
              Kostenpflichtig verlängern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={cancelling !== null} onOpenChange={(open) => !open && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nummer stornieren?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{cancelling?.number.phoneNumber}</span> wird freigegeben
              und der Einkaufspreis deinem Temp-Number-Guthaben gutgeschrieben. Der Käufer verliert
              die Nummer; seine Zahlung musst du separat im Zahlungsbereich erstatten.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (cancelling) {
                  cancel.mutate({
                    data: { numberId: cancelling.number.id, actionId: cancelling.actionId },
                  });
                }
                setCancelling(null);
              }}
            >
              Stornieren
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
