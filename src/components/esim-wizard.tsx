import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Infinity as InfinityIcon, Package, RotateCcw } from "lucide-react";
import { Flag } from "@/components/flag";
import { Button } from "@/components/ui/button";
import { ESIM_REGION_NAMES, ESIM_REGIONS, filterEsimPlans, volumeLabel, type EsimPlan, type EsimRegion } from "@/lib/esim-rules";
import { formatMoney } from "@/lib/sms-rules";

/** The wizard's choices live in the URL search of /esim. */
export interface EsimSearch {
  ziel?: string;
  art?: string;
  tarif?: string;
}

type Kind = "paket" | "flat";
const KINDS: { key: Kind; title: string; text: string; icon: typeof Package }[] = [
  { key: "paket", title: "Datenpaket", text: "Festes Datenvolumen, z. B. 1 GB, 3 GB oder 10 GB.", icon: Package },
  { key: "flat", title: "Unbegrenzt", text: "Surfen ohne Datenlimit, tageweise buchbar.", icon: InfinityIcon },
];
const STEP_LABELS = ["Reiseziel", "Tarifart", "Paket"];

const dayLabel = (days: number) => `${days} ${days === 1 ? "Tag" : "Tage"}`;
const price = (cents: number) => formatMoney(cents, "eur");
const cheapest = (plans: EsimPlan[]) => plans.reduce<number | null>((min, plan) => (min === null || plan.priceCents < min ? plan.priceCents : min), null);
const ofKind = (plans: EsimPlan[], kind: Kind) => plans.filter((plan) => (kind === "flat" ? plan.gb === null : plan.gb !== null));

const OPTION = "flex h-full w-full items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors";
const optionClass = (active: boolean) => active ? `${OPTION} border-primary bg-accent` : `${OPTION} border-border bg-card hover:border-primary/40`;
const iconClass = (active: boolean) => active
  ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"
  : "flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary";

function Step({ number, title, done, locked, hint, children }: { number: number; title: string; done: boolean; locked: boolean; hint: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`esim-step-${number}`} className={locked ? "opacity-60" : undefined}>
      <h3 id={`esim-step-${number}`} className="flex items-center gap-3 text-lg font-bold">
        <span className={done
          ? "flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          : "flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-primary text-sm text-primary"}>
          {done ? <Check className="size-4" aria-hidden="true" /> : number}
        </span>
        {title}
      </h3>
      <div className="mt-4">{locked ? <p className="text-sm text-muted-foreground">{hint}</p> : children}</div>
    </section>
  );
}

export function EsimWizard({ plans, demo, bookable, search }: { plans: EsimPlan[]; demo: boolean; bookable: boolean; search: EsimSearch }) {
  const regions = ESIM_REGIONS.filter((entry) => plans.some((plan) => plan.region === entry));
  const region: EsimRegion | undefined = regions.find((entry) => entry === search.ziel);
  const regionPlans = region ? filterEsimPlans(plans, { region, volume: "all", days: "all" }) : [];
  const kinds = KINDS.filter((entry) => ofKind(regionPlans, entry.key).length > 0);
  const kind = kinds.find((entry) => entry.key === search.art);
  const options = kind ? ofKind(regionPlans, kind.key) : [];
  const selected = options.find((plan) => plan.id === search.tarif);
  const activeStep = selected ? 3 : kind ? 2 : region ? 1 : 0;

  const summary: [string, string][] = [
    ["Reiseziel", region ? ESIM_REGION_NAMES[region] : "–"],
    ["Tarifart", kind ? kind.title : "–"],
    ["Datenvolumen", selected ? volumeLabel(selected.gb) : "–"],
    ["Laufzeit", selected ? dayLabel(selected.days) : "–"],
  ];

  return (
    <section id="tarife" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6" aria-labelledby="esim-wizard-title">
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-linear-to-br from-hero-from to-hero-to px-6 py-6 text-primary-foreground shadow-lift">
        <div className="min-w-0">
          <h2 id="esim-wizard-title" className="text-2xl font-extrabold">Deine eSIM in drei Schritten</h2>
          <p className="mt-1 text-sm text-primary-foreground/85">Reiseziel, Tarifart und Paket wählen – alles auf einer Seite.</p>
        </div>
        <ol className="flex w-full items-center justify-between gap-2 rounded-full bg-primary-foreground/10 px-3 py-2 text-xs font-semibold sm:w-fit sm:justify-start sm:gap-3 sm:px-4">
          {STEP_LABELS.map((label, index) => (
            <li key={label} aria-current={index === Math.min(activeStep, 2) ? "step" : undefined} className="flex items-center gap-1.5 whitespace-nowrap sm:gap-2">
              {index > 0 && <span className="hidden h-px w-8 bg-primary-foreground/30 sm:block" aria-hidden="true" />}
              <span className={index <= activeStep
                ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-background text-primary"
                : "flex size-6 shrink-0 items-center justify-center rounded-full border border-primary-foreground/50"}>
                {index < activeStep ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
              </span>
              <span className={index <= activeStep ? "" : "text-primary-foreground/70"}>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      {demo && (
        <p role="note" className="mt-5 rounded-md border border-border bg-secondary/60 px-4 py-3 text-sm text-ink-soft">
          <strong className="font-semibold text-foreground">Vorschau:</strong> Tarife und Preise sind Beispielwerte. Die endgültigen Preise folgen zum Start der Buchung.
        </p>
      )}

      {regions.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-border bg-card p-6 text-center text-ink-soft">Zurzeit sind keine eSIM-Tarife verfügbar. Bitte versuche es später erneut.</p>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="min-w-0 space-y-8 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
            <Step number={1} title="Wohin geht die Reise?" done={Boolean(region)} locked={false} hint="">
              <ul className="grid gap-3 sm:grid-cols-2" aria-label="Reiseziel wählen">
                {regions.map((entry) => {
                  const active = entry === region;
                  const from = cheapest(plans.filter((plan) => plan.region === entry));
                  return (
                    <li key={entry}>
                      <Link to="/esim" search={{ ziel: entry, ...(kind ? { art: kind.key } : {}) }} resetScroll={false} replace aria-current={active ? "true" : undefined} className={optionClass(active)}>
                        <span className={iconClass(active)}>
                          <Flag code={entry} className="h-5 w-7" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{ESIM_REGION_NAMES[entry]}</span>
                          <span className="mt-0.5 block text-sm text-ink-soft">{entry === "eu" ? "Ein Paket für viele europäische Länder." : "Mobiles Internet in ganz Deutschland."}</span>
                          {from !== null && <span className="mt-1 block text-sm font-semibold text-primary">ab {price(from)}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Step>

            <Step number={2} title="Welche Tarifart passt zu dir?" done={Boolean(kind)} locked={!region} hint="Wähle zuerst dein Reiseziel.">
              <ul className="grid gap-3 sm:grid-cols-2" aria-label="Tarifart wählen">
                {kinds.map((entry) => {
                  const active = entry.key === kind?.key;
                  const from = cheapest(ofKind(regionPlans, entry.key));
                  return (
                    <li key={entry.key}>
                      <Link to="/esim" search={{ ...(region ? { ziel: region } : {}), art: entry.key }} resetScroll={false} replace aria-current={active ? "true" : undefined} className={optionClass(active)}>
                        <span className={iconClass(active)}><entry.icon className="size-5" aria-hidden="true" /></span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{entry.title}</span>
                          <span className="mt-0.5 block text-sm text-ink-soft">{entry.text}</span>
                          {from !== null && <span className="mt-1 block text-sm font-semibold text-primary">ab {price(from)}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Step>

            <Step number={3} title={kind?.key === "flat" ? "Wie viele Tage brauchst du?" : "Wie viel Datenvolumen brauchst du?"} done={Boolean(selected)} locked={!kind} hint="Wähle zuerst eine Tarifart.">
              <ul className={kind?.key === "flat" ? "grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6" : "grid grid-cols-2 gap-3 sm:grid-cols-3"} aria-label="Paket wählen">
                {options.map((plan) => {
                  const active = plan.id === selected?.id;
                  return (
                    <li key={plan.id}>
                      <Link
                        to="/esim"
                        search={{ ...(region ? { ziel: region } : {}), ...(kind ? { art: kind.key } : {}), tarif: plan.id }}
                        resetScroll={false}
                        replace
                        aria-current={active ? "true" : undefined}
                        className={active
                          ? "flex h-full flex-col rounded-xl border-2 border-primary bg-accent px-3 py-3 text-center"
                          : "flex h-full flex-col rounded-xl border-2 border-border bg-card px-3 py-3 text-center transition-colors hover:border-primary/40"}
                      >
                        {plan.gb === null ? (
                          <span className="font-display text-base font-bold">{dayLabel(plan.days)}</span>
                        ) : (
                          <>
                            <span className="font-display text-xl font-bold">{volumeLabel(plan.gb)}</span>
                            <span className="text-xs text-muted-foreground">{dayLabel(plan.days)} gültig</span>
                          </>
                        )}
                        <span className="mt-1 text-sm font-semibold tabular-nums text-primary">{price(plan.priceCents)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Step>
          </div>

          <aside className="rounded-2xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20" aria-labelledby="esim-summary-title">
            <h3 id="esim-summary-title" className="text-lg font-bold">Deine Auswahl</h3>
            <dl className="mt-4 space-y-3 text-sm">
              {summary.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-border pt-4">
              <span className="font-semibold">Preis</span>
              <span className="font-display text-3xl font-extrabold tabular-nums">{selected ? price(selected.priceCents) : "–"}</span>
            </div>
            {bookable && selected ? (
              <Button asChild className="mt-5 h-11 w-full">
                <Link to="/esim/kaufen" search={{ tarif: selected.id }}>Jetzt buchen</Link>
              </Button>
            ) : (
              <Button className="mt-5 h-11 w-full" disabled>{bookable ? "Jetzt buchen" : "Bald buchbar"}</Button>
            )}
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {!selected ? "Wähle links dein Paket aus." : bookable ? "Weiter zur Kasse. Ohne Kundenkonto." : "Die Buchung startet in Kürze."}
            </p>
            {region && (
              <Link to="/esim" search={{}} resetScroll={false} replace className="mt-4 flex items-center justify-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
                <RotateCcw className="size-4" aria-hidden="true" /> Auswahl zurücksetzen
              </Link>
            )}
          </aside>
        </div>
      )}

      <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
        Preise inkl. gesetzlicher Umsatzsteuer, soweit sie anfällt. Bei unbegrenzten Tarifen können
        Fair-Use- und Geschwindigkeitsregeln gelten.
      </p>
    </section>
  );
}
