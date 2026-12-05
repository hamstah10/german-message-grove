import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, Wallet } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { cn } from "@/lib/utils";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { canPlaceCustomerOrder, canRequestEsimChange, customerOrderKindLabel, customerOrderSchema, customerRequestLabel, esimStatus, formatEsimDate, formatEsimMb, type CustomerOrderInput, type CustomerOrderKind, type CustomerRequest, type CustomerRequestTarget } from "@/lib/esim-account";
import { canAddTopup, parsePaysafeCode, parseTopupAmount, type TopupInput } from "@/lib/customer-credit";
import type { ProfileTopup } from "@/lib/esim-account";
import { addCustomerTopupFn, withdrawCustomerTopupFn, placeCustomerOrderFn, requestCustomerEsimChangeFn, withdrawCustomerEsimRequestFn, withdrawCustomerOrderFn } from "@/lib/esim.functions";
import { ESIM_REGION_NAMES, ESIM_REGIONS, volumeLabel } from "@/lib/esim-rules";
import { countryLabel } from "@/lib/format";
import { catalogQuery, customerProfileQuery, esimCatalogueQuery } from "@/lib/shop-queries";
import { durationLabel, formatMoney, numberTypeLabel } from "@/lib/sms-rules";

const title = "Dein Profil – smsFUX";
const description = "Privater Zugang zu deinen eSIMs und SMS Nummern bei smsFUX.";

export const Route = createFileRoute("/k/$token")({
  loader: async ({ context, params }) => {
    // The catalogues only fill the order form; when one fails the profile still opens.
    const [, offers, esim] = await Promise.all([
      context.queryClient.ensureQueryData(customerProfileQuery(params.token)),
      context.queryClient.ensureQueryData(catalogQuery).catch(() => null),
      context.queryClient.ensureQueryData(esimCatalogueQuery).catch(() => null),
    ]);
    return { offers, esim };
  },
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

type Wish = { target: CustomerRequestTarget; id: string; request: CustomerRequest };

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
  const request = useMutation({ mutationFn: (input: Wish) => requestFn({ data: { token, simId: input.id, request: input.request, target: input.target } }), ...settle("Dein Wunsch ist angekommen.") });
  const withdrawOrderFn = useServerFn(withdrawCustomerOrderFn);
  const withdrawOrder = useMutation({ mutationFn: (orderId: string) => withdrawOrderFn({ data: { token, orderId } }), ...settle("Dein Auftrag wurde zurückgezogen.") });
  const withdraw = useMutation({ mutationFn: (input: { id: string; target: CustomerRequestTarget }) => withdrawFn({ data: { token, simId: input.id, target: input.target } }), ...settle("Dein Wunsch wurde zurückgezogen.") });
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

      <CreditSection token={token} creditCents={view.creditCents} topups={view.topups} />

      <h2 className="mt-10 text-xl font-semibold">Deine eSIMs</h2>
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
                  <Button className="mt-3" size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate({ id: esim.id, target: "esim" })}>Wunsch zurückziehen</Button>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button disabled={!canRequestEsimChange(esim.request)} onClick={() => setWish({ target: "esim", id: esim.id, request: "extend" })}>Verlängern</Button>
                  <Button variant="outline" disabled={!canRequestEsimChange(esim.request)} onClick={() => setWish({ target: "esim", id: esim.id, request: "cancel" })}>Kündigen</Button>
                </div>
              )}
            </article>
          </li>
        ))}
      </ul>

      <h2 className="mt-10 text-xl font-semibold">Deine SMS Nummern</h2>
      {view.numbers.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Für dich ist noch keine Nummer hinterlegt.</p>}
      <ul className="mt-4 space-y-4">
        {view.numbers.map((number) => (
          <li key={number.id}>
            <article className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label={`SMS Nummer ${number.phoneNumber}`}>
              <h3 className="break-words text-lg font-semibold">{number.planLabel ?? "SMS Nummer"}</h3>
              <p className="mt-1 break-all font-mono text-sm">{number.phoneNumber}</p>
              <dl className="mt-4 text-sm"><div className="min-w-0"><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd className="mt-1 font-medium">{day(number.validUntil)}</dd></div></dl>
              {number.request ? (
                <div role="status" className="mt-5 rounded-xl bg-secondary p-4 text-sm">
                  <p className="font-semibold">{customerRequestLabel(number.request)} angefragt{number.requestedAt ? ` am ${formatEsimDate(number.requestedAt)}` : ""}</p>
                  <p className="mt-1 leading-relaxed text-muted-foreground">Wir kümmern uns darum und melden uns bei dir. Bis dahin ändert sich an deiner Nummer nichts.</p>
                  <Button className="mt-3" size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate({ id: number.id, target: "number" })}>Wunsch zurückziehen</Button>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button disabled={!canRequestEsimChange(number.request)} onClick={() => setWish({ target: "number", id: number.id, request: "extend" })}>Verlängern</Button>
                  <Button variant="outline" disabled={!canRequestEsimChange(number.request)} onClick={() => setWish({ target: "number", id: number.id, request: "cancel" })}>Kündigen</Button>
                </div>
              )}
            </article>
          </li>
        ))}
      </ul>

      {view.orders.length > 0 && <>
        <h2 className="mt-10 text-xl font-semibold">Deine Aufträge</h2>
        <ul className="mt-4 space-y-3" aria-label="Deine Aufträge">
          {view.orders.map((order) => (
            <li key={order.id} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <p className="text-xs text-muted-foreground">{customerOrderKindLabel(order.kind)} · beauftragt am {formatEsimDate(order.createdAt)}</p>
              <p className="mt-1 break-words font-semibold">{order.itemLabel}</p>
              {order.priceCents !== null && <p className="mt-1 text-sm tabular-nums">{formatMoney(order.priceCents, "eur")}</p>}
              {order.note && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">„{order.note}“</p>}
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Wir kümmern uns darum und melden uns bei dir.</p>
              <Button className="mt-3" size="sm" variant="outline" disabled={withdrawOrder.isPending} onClick={() => withdrawOrder.mutate(order.id)}>Auftrag zurückziehen</Button>
            </li>
          ))}
        </ul>
      </>}

      <OrderForm token={token} openOrders={view.orders.length} />

      <AlertDialog open={wish !== null} onOpenChange={(open) => { if (!open) setWish(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{wish?.request === "cancel" ? "Kündigung anfragen?" : "Verlängerung anfragen?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {wish?.request === "cancel"
                ? "Wir erhalten deinen Kündigungswunsch und melden uns bei dir. Bis dahin bleibt alles unverändert."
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

/** Shows the customer's credit and takes a paysafe code. The code is only stored for the owner; nothing is redeemed or credited here. */
function CreditSection({ token, creditCents, topups }: { token: string; creditCents: number; topups: ProfileTopup[] }) {
  const queryClient = useQueryClient();
  const addFn = useServerFn(addCustomerTopupFn);
  const withdrawFn = useServerFn(withdrawCustomerTopupFn);
  const form = useRef<HTMLFormElement>(null);
  const settle = (message: string, done?: () => void) => ({
    onSuccess: (result: { ok: true } | { ok: false; error: string }) => {
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(message);
      done?.();
    },
    onError: () => { toast.error("Das hat nicht geklappt. Bitte versuche es erneut."); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["customer-profile", token] }),
  });
  const add = useMutation({ mutationFn: (input: TopupInput) => addFn({ data: input }), ...settle("Dein Code ist angekommen.", () => form.current?.reset()) });
  const withdraw = useMutation({ mutationFn: (topupId: string) => withdrawFn({ data: { token, topupId } }), ...settle("Die Aufladung wurde zurückgezogen.") });
  const full = !canAddTopup(topups.length);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const code = parsePaysafeCode(String(fields.get("code") ?? ""));
    if (!code) { toast.error("Bitte den 16-stelligen Paysafe-Code eingeben."); return; }
    const amountCents = parseTopupAmount(String(fields.get("amount") ?? ""));
    if (amountCents === null) { toast.error("Bitte den Wert des Codes in Euro eingeben (1 bis 1.000 €)."); return; }
    add.mutate({ token, code, amountCents });
  };

  return (
    <section className="mt-8" aria-labelledby="credit-heading">
      <h2 id="credit-heading" className="text-xl font-semibold">Dein Guthaben</h2>
      <div className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="size-4 text-primary" aria-hidden="true" /> Aktuelles Guthaben</p>
        <p className="mt-1 text-3xl font-bold tabular-nums text-primary" aria-label="Aktuelles Guthaben">{formatMoney(creditCents, "eur")}</p>

        {topups.length > 0 && (
          <ul className="mt-5 space-y-2" aria-label="Eingereichte Aufladungen">
            {topups.map((topup) => (
              <li key={topup.id} role="status" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-secondary p-4 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{formatMoney(topup.amountCents, "eur")} · wird geprüft</p>
                  <p className="mt-1 text-muted-foreground">Code endet auf {topup.codeEnd} · eingereicht am {formatEsimDate(topup.createdAt)}</p>
                </div>
                <Button size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate(topup.id)}>Zurückziehen</Button>
              </li>
            ))}
          </ul>
        )}

        <form ref={form} onSubmit={submit} method="post" className="mt-5 space-y-4 border-t border-border pt-5" aria-label="Guthaben mit Paysafe-Code aufladen">
          <h3 className="font-semibold">Mit Paysafe-Code aufladen</h3>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="topup-code">Paysafe-Code (16 Ziffern)</Label>
              <Input id="topup-code" name="code" inputMode="numeric" autoComplete="off" required maxLength={19} placeholder="0000 0000 0000 0000" className="font-mono" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="topup-amount">Wert des Codes (€)</Label>
              <Input id="topup-amount" name="amount" inputMode="decimal" autoComplete="off" required placeholder="z. B. 25" />
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">Dein Code geht an uns und wird von Hand geprüft. Das Guthaben erscheint hier, sobald wir ihn eingelöst haben – nicht sofort.</p>
          {full && <p role="status" className="text-sm text-muted-foreground">Du hast bereits mehrere Aufladungen eingereicht. Bitte warte, bis wir sie geprüft haben.</p>}
          <Button type="submit" disabled={add.isPending || full}>Code einreichen</Button>
        </form>
      </div>
    </section>
  );
}

const selectClass = "h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm";

/** Lets the customer order a new eSIM package or SMS number. The order is only sent to the owner; nothing is bought or charged here. */
function OrderForm({ token, openOrders }: { token: string; openOrders: number }) {
  const queryClient = useQueryClient();
  const { offers, esim } = Route.useLoaderData();
  const placeFn = useServerFn(placeCustomerOrderFn);
  const form = useRef<HTMLFormElement>(null);
  const place = useMutation({
    mutationFn: (input: CustomerOrderInput) => placeFn({ data: input }),
    onSuccess: (result) => {
      if (!result.ok) { toast.error(result.error); return; }
      toast.success("Dein Auftrag ist angekommen.");
      form.current?.reset();
    },
    onError: () => { toast.error("Das hat nicht geklappt. Bitte versuche es erneut."); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["customer-profile", token] }),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    // The choice lives in the form itself (radio + one list per product), so it also works before the page is interactive.
    const kind = fields.get("kind");
    const parsed = customerOrderSchema.safeParse({ token, kind, itemId: fields.get(`itemId-${String(kind)}`) ?? "", note: fields.get("note") });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Bitte die Angaben prüfen."); return; }
    place.mutate(parsed.data);
  };

  // SMS numbers grouped by country, eSIM packages by destination.
  const countries = new Map<string, { name: string; options: { id: string; text: string }[] }>();
  for (const offer of offers ?? []) {
    const group = countries.get(offer.countryCode) ?? { name: countryLabel(offer.countryCode, offer.countryName), options: [] };
    group.options.push({ id: offer.id, text: `${numberTypeLabel(offer.numberType)} · ${durationLabel(offer.duration)} · ${formatMoney(offer.priceCents, offer.currency)}` });
    countries.set(offer.countryCode, group);
  }
  const plans = esim?.plans ?? [];
  // Example tariffs have no real price yet, so none is shown.
  const showPrice = esim ? !esim.demo : false;
  const lists: Record<CustomerOrderKind, { label: string; groups: { name: string; options: { id: string; text: string }[] }[] }> = {
    esim: {
      label: "Paket",
      groups: ESIM_REGIONS.map((region) => ({
        name: ESIM_REGION_NAMES[region],
        options: plans.filter((plan) => plan.region === region).map((plan) => ({
          id: plan.id,
          text: `${volumeLabel(plan.gb)} · ${plan.days} ${plan.days === 1 ? "Tag" : "Tage"}${showPrice ? ` · ${formatMoney(plan.priceCents, "eur")}` : ""}`,
        })),
      })).filter((group) => group.options.length > 0),
    },
    sms_number: { label: "Nummer", groups: [...countries.values()].sort((a, b) => a.name.localeCompare(b.name, "de")) },
  };
  const kinds = ["esim", "sms_number"] as const;
  const full = !canPlaceCustomerOrder(openOrders);

  return (
    <section className="mt-10" aria-labelledby="order-heading">
      <h2 id="order-heading" className="text-xl font-semibold">Neu beauftragen</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Wähle ein neues eSIM-Paket oder eine SMS Nummer. Dein Auftrag geht an uns, wir melden uns bei dir – jetzt wird nichts gebucht oder berechnet.</p>
      <form ref={form} onSubmit={submit} className="group mt-4 space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Neuen Auftrag senden">
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">Was möchtest du beauftragen?</legend>
          {kinds.map((entry) => (
            <label key={entry} className="cursor-pointer">
              <input type="radio" name="kind" value={entry} id={entry === "esim" ? "order-kind-esim" : "order-kind-sms"} defaultChecked={entry === "esim"} className="peer sr-only" />
              <span className="flex h-11 items-center justify-center rounded-[10px] border border-input bg-background px-3 text-sm font-medium transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">{customerOrderKindLabel(entry)}</span>
            </label>
          ))}
        </fieldset>
        {kinds.map((entry) => (
          <div key={entry} className={cn("hidden min-w-0 space-y-1.5", entry === "esim" ? "group-has-[#order-kind-esim:checked]:block" : "group-has-[#order-kind-sms:checked]:block")}>
            <Label htmlFor={`order-item-${entry}`}>{lists[entry].label}</Label>
            {lists[entry].groups.length > 0 ? (
              <select id={`order-item-${entry}`} name={`itemId-${entry}`} defaultValue="" className={selectClass}>
                <option value="" disabled>Bitte auswählen</option>
                {lists[entry].groups.map((group) => (
                  <optgroup key={group.name} label={group.name}>
                    {group.options.map((option) => <option key={option.id} value={option.id}>{option.text}</option>)}
                  </optgroup>
                ))}
              </select>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">Die Auswahl ist gerade nicht verfügbar. Bitte versuche es später noch einmal.</p>
            )}
            {entry === "esim" && esim?.demo && lists.esim.groups.length > 0 && <p className="text-xs text-muted-foreground">Den Preis nennen wir dir, bevor etwas gebucht wird.</p>}
          </div>
        ))}
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="order-note">Nachricht an uns (optional)</Label>
          <Textarea id="order-note" name="note" maxLength={1000} rows={3} placeholder="z. B. ab wann du es brauchst" />
        </div>
        {full && <p role="status" className="text-sm text-muted-foreground">Du hast bereits viele offene Aufträge. Bitte warte, bis wir sie bearbeitet haben.</p>}
        <Button type="submit" disabled={place.isPending || full}>Auftrag senden</Button>
      </form>
    </section>
  );
}
