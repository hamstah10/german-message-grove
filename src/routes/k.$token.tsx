import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AtSign,
  CalendarDays,
  Clock3,
  Database,
  MessageSquareText,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { cn } from "@/lib/utils";
import { profileEsimStatus } from "@/lib/profile-esim-status";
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
import { AliasMailbox } from "@/components/alias-mailbox";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { canPlaceCustomerOrder, canRequestEsimChange, customerOrderKindLabel, customerOrderSchema, customerRequestLabel, formatEsimDate, formatEsimMb, type CustomerOrderInput, type CustomerOrderKind, type CustomerRequest, type CustomerRequestTarget } from "@/lib/esim-account";
import type { ProfileAlias } from "@/lib/alias-email";
import { getProfileAliasInboxFn, getProfileAliasMailFn } from "@/lib/alias-email.functions";
import { formatDateTime } from "@/lib/format";
import { canAddTopup, parsePaysafeCode, parseTopupAmount, type TopupInput } from "@/lib/customer-credit";
import type { ProfileTopup } from "@/lib/esim-account";
import { addCustomerTopupFn, withdrawCustomerTopupFn, placeCustomerOrderFn, requestCustomerEsimChangeFn, withdrawCustomerEsimRequestFn, withdrawCustomerOrderFn } from "@/lib/esim.functions";
import { ESIM_REGION_NAMES, ESIM_REGIONS, volumeLabel } from "@/lib/esim-rules";
import { countryLabel } from "@/lib/format";
import { catalogQuery, customerProfileQuery, esimCatalogueQuery } from "@/lib/shop-queries";
import { durationLabel, formatMoney, numberTypeLabel } from "@/lib/sms-rules";

const title = "Dein Profil – smsFUX";
const description = "Privater Zugang zu deinen SMS Nummern, eSIMs und Alias-E-Mail-Postfächern bei smsFUX.";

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

function SectionHeading({ icon: Icon, title: heading, description, count }: { icon: LucideIcon; title: string; description: string; count?: number }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">{heading}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      {count !== undefined && <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">{count}</span>}
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-border bg-card px-5 py-6 text-sm text-muted-foreground">{children}</p>;
}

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

  const stats = [
    { label: "Guthaben", value: formatMoney(view.creditCents, "eur") },
    { label: "eSIMs", value: String(view.esims.length) },
    { label: "SMS Nummern", value: String(view.numbers.length) },
    { label: "Offene Aufträge", value: String(view.orders.length) },
  ];

  return (
    <div>
      <section className="hero-stage relative border-b border-primary/20 bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div aria-hidden="true" className="absolute -right-24 -top-28 size-80 rounded-full bg-primary-foreground/10 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-32 left-1/4 size-72 rounded-full bg-highlight/15 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em]">
                <ShieldCheck className="size-4" aria-hidden="true" /> Privater Kundenbereich
              </p>
              <p className="mt-5 text-sm text-primary-foreground/70">Willkommen bei smsFUX</p>
              <h1 className="mt-1 break-words text-3xl font-bold sm:text-4xl">Hallo, {view.name}.</h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-primary-foreground/75 sm:text-base">Hier hast du deine eSIMs, SMS Nummern, dein Guthaben und alle Aufträge im Blick.</p>
            </div>
            <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()} className="w-fit shrink-0 border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground">
              <RefreshCw className={query.isFetching ? "animate-spin motion-reduce:animate-none" : undefined} /> Aktualisieren
            </Button>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-primary-foreground/15 bg-primary-foreground/10 px-4 py-4 backdrop-blur-sm sm:px-5">
                <dt className="text-xs font-medium text-primary-foreground/70">{stat.label}</dt>
                <dd className="mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl">{stat.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-primary-foreground/65"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />Wer diesen Link hat, sieht dein Profil. Gib ihn nicht weiter.</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:px-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(20rem,0.85fr)]">
        <CreditSection token={token} creditCents={view.creditCents} topups={view.topups} />

        <div className="min-w-0 space-y-10 xl:col-start-1 xl:row-start-1 xl:row-span-2">
          <section aria-labelledby="esims-heading">
            <div id="esims-heading"><SectionHeading icon={Smartphone} title="Deine eSIMs" description="Laufzeit, Status und Datenvolumen deiner hinterlegten eSIMs." count={view.esims.length} /></div>
            {view.esims.length === 0 ? <div className="mt-4"><EmptyState>Für dich ist noch keine eSIM hinterlegt.</EmptyState></div> : (
              <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                {view.esims.map((esim) => {
                  const lifecycle = profileEsimStatus(esim);
                  return (
                  <li key={esim.id} className="min-w-0">
                    <article className="lift flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-card sm:p-6" aria-label={`eSIM ${esim.iccid}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">eSIM</p>
                          <h3 className="mt-1 break-words text-lg font-semibold">{esim.planLabel ?? "eSIM"}</h3>
                        </div>
                        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">{lifecycle.activation}</span>
                      </div>
                      <div className="mt-4 rounded-lg bg-muted/70 px-3 py-2.5">
                        <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">ICCID</p>
                        <p className="mt-1 break-all font-mono text-xs">{esim.iccid}</p>
                      </div>
                      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                        <div className="min-w-0">
                          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" aria-hidden="true" />Gültig bis</dt>
                          <dd className="mt-1.5 font-medium">{lifecycle.expiry ? (lifecycle.liveExpiry ? formatEsimDate(lifecycle.expiry) : day(lifecycle.expiry)) : "Nicht bekannt"}</dd>
                          <dd className="mt-1 text-xs text-muted-foreground">{lifecycle.validity}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Smartphone className="size-3.5" aria-hidden="true" />Aktivierung</dt>
                          <dd className="mt-1.5 font-medium">{lifecycle.activation}</dd>
                          {esim.live?.activatedAt && <dd className="mt-1 text-xs text-muted-foreground">Aktiviert am {formatEsimDate(esim.live.activatedAt)}</dd>}
                        </div>
                        {esim.live && <div className="min-w-0">
                          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Database className="size-3.5" aria-hidden="true" />Datenvolumen</dt>
                          <dd className="mt-1.5 font-medium">{formatEsimMb(esim.live.leftMb)} <span className="font-normal text-muted-foreground">übrig</span></dd>
                        </div>}
                      </dl>
                      {!esim.live && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Aktivierung und aktuelle Laufzeit sind derzeit nicht abrufbar. Ein hinterlegtes Gültigkeitsdatum wird angezeigt, sofern vorhanden.</p>}

                      <div className="mt-auto pt-5">
                        {esim.request ? (
                          <div role="status" className="rounded-lg border border-primary/10 bg-secondary p-4 text-sm">
                            <p className="font-semibold">{customerRequestLabel(esim.request)} angefragt{esim.requestedAt ? ` am ${formatEsimDate(esim.requestedAt)}` : ""}</p>
                            <p className="mt-1 leading-relaxed text-muted-foreground">Wir kümmern uns darum und melden uns bei dir. Bis dahin ändert sich an deiner eSIM nichts.</p>
                            <Button className="mt-3" size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate({ id: esim.id, target: "esim" })}>Wunsch zurückziehen</Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                            <Button size="sm" disabled={!canRequestEsimChange(esim.request)} onClick={() => setWish({ target: "esim", id: esim.id, request: "extend" })}>Verlängern</Button>
                            <Button size="sm" variant="outline" disabled={!canRequestEsimChange(esim.request)} onClick={() => setWish({ target: "esim", id: esim.id, request: "cancel" })}>Kündigen</Button>
                          </div>
                        )}
                      </div>
                    </article>
                  </li>
                );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="numbers-heading">
            <div id="numbers-heading"><SectionHeading icon={MessageSquareText} title="Deine SMS Nummern" description="Deine hinterlegten Nummern und ihre Laufzeiten." count={view.numbers.length} /></div>
            {view.numbers.length === 0 ? <div className="mt-4"><EmptyState>Für dich ist noch keine Nummer hinterlegt.</EmptyState></div> : (
              <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                {view.numbers.map((number) => (
                  <li key={number.id} className="min-w-0">
                    <article className="lift flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-card sm:p-6" aria-label={`SMS Nummer ${number.phoneNumber}`}>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">SMS Nummer</p>
                      <h3 className="mt-1 break-words text-lg font-semibold">{number.planLabel ?? "SMS Nummer"}</h3>
                      <div className="mt-4 rounded-lg bg-muted/70 px-3 py-2.5">
                        <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">Rufnummer</p>
                        <p className="mt-1 break-all font-mono text-sm font-medium">{number.phoneNumber}</p>
                      </div>
                      <dl className="mt-5 text-sm"><div className="min-w-0"><dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" aria-hidden="true" />Gültig bis</dt><dd className="mt-1.5 font-medium">{day(number.validUntil)}</dd></div></dl>
                      <div className="mt-auto pt-5">
                        {number.request ? (
                          <div role="status" className="rounded-lg border border-primary/10 bg-secondary p-4 text-sm">
                            <p className="font-semibold">{customerRequestLabel(number.request)} angefragt{number.requestedAt ? ` am ${formatEsimDate(number.requestedAt)}` : ""}</p>
                            <p className="mt-1 leading-relaxed text-muted-foreground">Wir kümmern uns darum und melden uns bei dir. Bis dahin ändert sich an deiner Nummer nichts.</p>
                            <Button className="mt-3" size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate({ id: number.id, target: "number" })}>Wunsch zurückziehen</Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                            <Button size="sm" disabled={!canRequestEsimChange(number.request)} onClick={() => setWish({ target: "number", id: number.id, request: "extend" })}>Verlängern</Button>
                            <Button size="sm" variant="outline" disabled={!canRequestEsimChange(number.request)} onClick={() => setWish({ target: "number", id: number.id, request: "cancel" })}>Kündigen</Button>
                          </div>
                        )}
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {view.aliases.length > 0 && <AliasSection token={token} aliases={view.aliases} />}

          {view.orders.length > 0 && <section aria-labelledby="orders-heading">
            <div id="orders-heading"><SectionHeading icon={Clock3} title="Deine Aufträge" description="Diese neuen Aufträge werden gerade von uns bearbeitet." count={view.orders.length} /></div>
            <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2" aria-label="Deine Aufträge">
              {view.orders.map((order) => (
                <li key={order.id} className="rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
                  <p className="text-xs font-medium text-primary">{customerOrderKindLabel(order.kind)}</p>
                  <p className="mt-2 break-words font-semibold">{order.itemLabel}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">beauftragt am {formatEsimDate(order.createdAt)}</span>
                    {order.priceCents !== null && <span className="font-semibold tabular-nums">{formatMoney(order.priceCents, "eur")}</span>}
                  </div>
                  {order.note && <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-muted/70 p-3 text-sm text-muted-foreground">„{order.note}“</p>}
                  <div className="mt-4 border-t border-border pt-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">Wir kümmern uns darum und melden uns bei dir.</p>
                    <Button className="mt-3" size="sm" variant="outline" disabled={withdrawOrder.isPending} onClick={() => withdrawOrder.mutate(order.id)}>Auftrag zurückziehen</Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>}
        </div>

        <OrderForm token={token} openOrders={view.orders.length} />
      </div>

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
function AliasSection({ token, aliases }: { token: string; aliases: ProfileAlias[] }) {
  const loadInbox = useServerFn(getProfileAliasInboxFn);
  const loadMail = useServerFn(getProfileAliasMailFn);
  // Mail is only fetched for the address whose inbox is open.
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section aria-labelledby="aliases-heading">
      <div id="aliases-heading"><SectionHeading icon={AtSign} title="Deine Alias E-Mails" description="Adressen auf Zeit, die nur empfangen. E-Mails liest du direkt hier." count={aliases.length} /></div>
      <ul className="mt-5 space-y-4">
        {aliases.map((alias) => (
          <li key={alias.id} className="min-w-0">
            <article className="rounded-xl border border-border bg-card p-5 shadow-card sm:p-6" aria-label={`Alias E-Mail ${alias.address}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Alias E-Mail</p>
                  <p className="mt-1 break-all font-mono text-sm font-medium">{alias.address}</p>
                </div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", alias.isExpired ? "bg-secondary text-muted-foreground" : "bg-signal-soft text-signal-strong")}>
                  {alias.isExpired ? "Abgelaufen" : "Aktiv"}
                </span>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground"><CalendarDays className="size-3.5" aria-hidden="true" />{alias.validUntil ? `Gültig bis ${formatDateTime(alias.validUntil)}` : "Unbegrenzt gültig"}</p>
              {!alias.isExpired && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
                  <Button size="sm" aria-expanded={openId === alias.id} onClick={() => setOpenId(openId === alias.id ? null : alias.id)}>
                    {openId === alias.id ? "Posteingang schließen" : "Posteingang öffnen"}
                  </Button>
                  <CopyButton value={alias.address} label="Adresse kopieren" variant="outline" size="sm">Kopieren</CopyButton>
                </div>
              )}
              {openId === alias.id && !alias.isExpired && (
                <div className="mt-4">
                  <AliasMailbox
                    queryKey={["customer-alias", token, alias.id]}
                    loadInbox={() => loadInbox({ data: { token, aliasId: alias.id } })}
                    loadMail={(messageId) => loadMail({ data: { token, aliasId: alias.id, messageId } })}
                  />
                </div>
              )}
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
    <section className="min-w-0 xl:col-start-2 xl:row-start-1" aria-labelledby="credit-heading">
      <div id="credit-heading"><SectionHeading icon={Wallet} title="Guthaben & Aufladung" description="Dein aktueller Stand und eingereichte Codes." /></div>
      <div className="mt-4 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div className="rounded-lg bg-linear-to-br from-secondary to-accent p-4">
          <p className="text-xs font-medium text-muted-foreground">Aktuelles Guthaben</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-primary" aria-label="Aktuelles Guthaben">{formatMoney(creditCents, "eur")}</p>
        </div>

        {topups.length > 0 && (
          <ul className="mt-5 space-y-2" aria-label="Eingereichte Aufladungen">
            {topups.map((topup) => (
              <li key={topup.id} role="status" className="rounded-lg border border-border bg-muted/50 p-4 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{formatMoney(topup.amountCents, "eur")}</p>
                    <p className="mt-1 text-xs font-medium text-warning">Wird geprüft</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate(topup.id)}>Zurückziehen</Button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Code endet auf {topup.codeEnd}<br />eingereicht am {formatEsimDate(topup.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}

        <form ref={form} onSubmit={submit} method="post" className="mt-5 space-y-4 border-t border-border pt-5" aria-label="Guthaben mit Paysafe-Code aufladen">
          <h3 className="font-semibold">Mit Paysafe-Code aufladen</h3>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:grid-cols-1 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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
          <Button type="submit" className="w-full" disabled={add.isPending || full}>Code einreichen</Button>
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
    <section className="min-w-0 xl:col-start-2 xl:row-start-2" aria-labelledby="order-heading">
      <div id="order-heading"><SectionHeading icon={Plus} title="Neu beauftragen" description="Ein weiteres Paket oder eine neue Nummer anfragen." /></div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Dein Auftrag geht an uns, wir melden uns bei dir – jetzt wird nichts gebucht oder berechnet.</p>
      <form ref={form} onSubmit={submit} className="group mt-4 space-y-4 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6" aria-label="Neuen Auftrag senden">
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
        <Button type="submit" className="w-full" disabled={place.isPending || full}>Auftrag senden</Button>
      </form>
    </section>
  );
}
