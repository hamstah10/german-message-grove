import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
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
import { canRequestEsimChange, customerRequestLabel, esimStatus, formatEsimDate, formatEsimMb, type CustomerRequest, type ProfileEsim } from "@/lib/esim-account";
import { requestCustomerEsimChangeFn, withdrawCustomerEsimRequestFn } from "@/lib/esim.functions";
import { customerProfileQuery } from "@/lib/shop-queries";

const title = "Dein Profil – smsFUX";
const description = "Privater Zugang zu deinen eSIMs bei smsFUX.";

export const Route = createFileRoute("/k/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(customerProfileQuery(params.token)),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      // Private page: keep it out of search engines and never leak the address to other sites.
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
  errorComponent: ProfileError,
  notFoundComponent: () => <Panel title="Link ungültig" text="Dieser Link ist nicht gültig." />,
});

function Panel({ title: heading, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-semibold">{heading}</h1>
      <p className="mt-3 text-ink-soft">{text}</p>
      {children}
    </div>
  );
}

function ProfileError({ reset }: ErrorComponentProps) {
  return (
    <Panel title="Die Seite konnte nicht geladen werden" text="Bitte versuche es gleich noch einmal. Dein Link bleibt gültig.">
      <Button className="mt-6" onClick={() => reset()}>Erneut versuchen</Button>
    </Panel>
  );
}

const day = (value: string | null) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString("de-DE", { dateStyle: "medium" }) : "Nicht hinterlegt");

type Wish = { esim: ProfileEsim; request: CustomerRequest };

function ProfilePage() {
  const { token } = Route.useParams();
  const queryClient = useQueryClient();
  const query = useSuspenseQuery(customerProfileQuery(token));
  const requestFn = useServerFn(requestCustomerEsimChangeFn);
  const withdrawFn = useServerFn(withdrawCustomerEsimRequestFn);
  const [wish, setWish] = useState<Wish | null>(null);
  const settle = (message: string) => ({
    onSuccess: (result: { ok: true } | { ok: false; error: string }) => {
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(message);
      setWish(null);
    },
    onError: () => { toast.error("Das hat nicht geklappt. Bitte versuche es erneut."); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["customer-profile", token] }),
  });
  const request = useMutation({ mutationFn: (input: Wish) => requestFn({ data: { token, simId: input.esim.id, request: input.request } }), ...settle("Dein Wunsch ist angekommen.") });
  const withdraw = useMutation({ mutationFn: (simId: string) => withdrawFn({ data: { token, simId } }), ...settle("Dein Wunsch wurde zurückgezogen.") });
  const view = query.data;

  if (view.state === "not_found") return <Panel title="Link ungültig" text="Zu diesem Link gibt es kein Profil. Bitte prüfe, ob du ihn vollständig kopiert hast, oder bitte um einen neuen Link." />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Dein Profil</p>
          <h1 className="mt-1 break-words text-3xl font-bold">{view.name}</h1>
        </div>
        <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          <RefreshCw className={query.isFetching ? "animate-spin motion-reduce:animate-none" : undefined} /> Aktualisieren
        </Button>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Wer diesen Link hat, sieht dein Profil. Gib ihn nicht weiter.</p>

      <h2 className="mt-8 text-xl font-semibold">Deine eSIMs</h2>
      {view.esims.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Für dich ist noch keine eSIM hinterlegt.</p>}
      <ul className="mt-4 space-y-4">
        {view.esims.map((esim) => (
          <li key={esim.id}>
            <article className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label={`eSIM ${esim.iccid}`}>
              <h3 className="break-words text-lg font-semibold">{esim.planLabel ?? "eSIM"}</h3>
              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">ICCID {esim.iccid}</p>
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
                <div className="min-w-0"><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd className="mt-1 font-medium">{esim.live?.expiresAt ? formatEsimDate(esim.live.expiresAt) : day(esim.validUntil)}</dd></div>
                {esim.live && <>
                  <div className="min-w-0"><dt className="text-xs text-muted-foreground">Status</dt><dd className="mt-1 font-medium">{esimStatus(esim.live.status)}</dd></div>
                  <div className="min-w-0"><dt className="text-xs text-muted-foreground">Verbleibendes Datenvolumen</dt><dd className="mt-1 font-medium">{formatEsimMb(esim.live.leftMb)}</dd></div>
                </>}
              </dl>

              {esim.request ? (
                <div role="status" className="mt-5 rounded-xl bg-secondary p-4 text-sm">
                  <p className="font-semibold">{customerRequestLabel(esim.request)} angefragt{esim.requestedAt ? ` am ${formatEsimDate(esim.requestedAt)}` : ""}</p>
                  <p className="mt-1 leading-relaxed text-muted-foreground">Wir kümmern uns darum und melden uns bei dir. Bis dahin ändert sich an deiner eSIM nichts.</p>
                  <Button className="mt-3" size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate(esim.id)}>Wunsch zurückziehen</Button>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button disabled={!canRequestEsimChange(esim.request)} onClick={() => setWish({ esim, request: "extend" })}>Verlängern</Button>
                  <Button variant="outline" disabled={!canRequestEsimChange(esim.request)} onClick={() => setWish({ esim, request: "cancel" })}>Kündigen</Button>
                </div>
              )}
            </article>
          </li>
        ))}
      </ul>

      <p className="mt-8 text-sm text-muted-foreground">
        Du brauchst ein weiteres Datenpaket? <Link to="/esim" className="font-medium text-primary underline-offset-4 hover:underline">eSIM-Tarife ansehen</Link>
      </p>

      <AlertDialog open={wish !== null} onOpenChange={(open) => { if (!open) setWish(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{wish?.request === "cancel" ? "Kündigung anfragen?" : "Verlängerung anfragen?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {wish?.request === "cancel"
                ? "Wir erhalten deinen Kündigungswunsch und melden uns bei dir. Deine eSIM bleibt bis dahin unverändert."
                : "Wir erhalten deinen Wunsch und melden uns mit dem Angebot für die Verlängerung. Es wird jetzt nichts gebucht oder berechnet."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction disabled={request.isPending} onClick={(event) => { event.preventDefault(); if (wish) request.mutate(wish); }}>
              {wish?.request === "cancel" ? "Kündigung anfragen" : "Verlängerung anfragen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
