import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { QueryErrorResetBoundary, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Compass, LoaderCircle, MessageSquareText, RotateCcw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Flag } from "@/components/flag";
import { catalogQuery, esimCatalogueQuery } from "@/lib/shop-queries";
import { countryLabel } from "@/lib/format";
import { durationLabel, formatMoney, numberTypeLabel, DURATIONS } from "@/lib/sms-rules";
import { ESIM_REGION_NAMES, ESIM_REGIONS, volumeLabel, type EsimRegion } from "@/lib/esim-rules";
import { adviseEsim, adviseSms } from "@/lib/advisor-rules";

type Product = "sms" | "esim";

class AdvisorError extends Component<{ children: ReactNode; onRetry: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    if (!this.state.failed) return this.props.children;
    return <div className="py-8 text-center"><p className="text-sm text-muted-foreground">Die Angebote konnten gerade nicht geladen werden.</p><Button className="mt-4" onClick={() => { this.props.onRetry(); this.setState({ failed: false }); }}>Erneut versuchen</Button></div>;
  }
}

function Choice({ children, onClick, selected = false }: { children: ReactNode; onClick: () => void; selected?: boolean }) {
  return <Button variant="outline" onClick={onClick} className={`h-auto min-h-16 w-full justify-start whitespace-normal p-4 text-left ${selected ? "border-primary bg-accent" : "hover:border-primary/50"}`}><span className="flex min-w-0 flex-1 items-center gap-3">{children}</span><ArrowRight className="shrink-0 text-primary" aria-hidden="true" /></Button>;
}

function Frame({ step, total, title, subtitle, back, restart, children }: { step: number; total: number; title: string; subtitle?: string; back: () => void; restart: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  return <>
    <div className="flex items-center gap-1.5" aria-label={`Schritt ${step} von ${total}`}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-primary" : "bg-secondary"}`} />)}
    </div>
    <div className="swap-in" key={step}>
      <p className="mt-1 text-xs font-semibold uppercase text-primary">Schritt {step} von {total}</p>
      <h2 ref={heading} tabIndex={-1} className="mt-2 text-xl font-bold outline-none">{title}</h2>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
      <div className="mt-5 space-y-2.5">{children}</div>
    </div>
    <div className="flex justify-between gap-2 border-t border-border pt-3">
      <Button variant="ghost" onClick={back}><ArrowLeft /> Zurück</Button>
      <Button variant="ghost" size="icon" onClick={restart} aria-label="Beratung neu starten" title="Neu starten"><RotateCcw /></Button>
    </div>
  </>;
}

function EsimAdvice({ restart, done }: { restart: () => void; done: () => void }) {
  const { data } = useSuspenseQuery(esimCatalogueQuery);
  const [step, setStep] = useState(1);
  const [compatible, setCompatible] = useState<boolean | null>(null);
  const [region, setRegion] = useState<EsimRegion>("de");
  const [days, setDays] = useState(7);
  const [volume, setVolume] = useState<number | null>(1);
  const regional = data.plans.filter((p) => p.region === region);
  const lengths = [...new Set(regional.map((p) => p.days))].sort((a, b) => a - b);
  const volumes = [...new Set(regional.filter((p) => p.days >= days).map((p) => p.gb))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  const plan = adviseEsim(data.plans, region, days, volume);
  const titles = ["", "Ist dein Smartphone eSIM-fähig?", "Wo brauchst du mobiles Internet?", "Wie lange bist du unterwegs?", "Wie viel Datenvolumen möchtest du?", "Dein passendes eSIM-Paket"];
  return <Frame step={step} total={5} title={titles[step] ?? "Dein eSIM-Paket"} back={() => step === 1 ? restart() : setStep(step - 1)} restart={restart}>
    {step === 1 && <>
      <p className="text-sm leading-relaxed text-muted-foreground">Dein Gerät muss eSIM unterstützen und darf keine Anbietersperre haben.</p>
      <Choice selected={compatible === true} onClick={() => { setCompatible(true); setStep(2); }}><Check className="text-primary" /><span>Ja, mein Gerät ist kompatibel</span></Choice>
      <Choice selected={compatible === false} onClick={() => setCompatible(false)}><Smartphone className="text-primary" /><span>Nein oder ich bin nicht sicher</span></Choice>
      {compatible === false && <p role="status" className="rounded-md bg-secondary p-4 text-sm leading-relaxed">Prüfe beim Gerätehersteller, ob dein Modell eSIM unterstützt. Ohne kompatibles Gerät kannst du eine eSIM nicht nutzen.</p>}
    </>}
    {step === 2 && ESIM_REGIONS.filter((r) => data.plans.some((p) => p.region === r)).map((r) => <Choice key={r} selected={region === r} onClick={() => { setRegion(r); setStep(3); }}><Flag code={r} className="h-6 w-8" /><span><span className="block font-semibold">{ESIM_REGION_NAMES[r]}</span><span className="block text-xs text-muted-foreground">{r === "de" ? "Nur innerhalb Deutschlands" : "Länderübergreifendes Europa-Paket"}</span></span></Choice>)}
    {step === 3 && <><p className="text-sm text-muted-foreground">Wähle eine Laufzeit, die deine gesamte Reise abdeckt.</p><div className="grid grid-cols-2 gap-2">{lengths.map((d) => <Choice key={d} selected={days === d} onClick={() => { setDays(d); setStep(4); }}>{d} {d === 1 ? "Tag" : "Tage"}</Choice>)}</div></>}
    {step === 4 && <><p className="text-sm text-muted-foreground">Karten und Nachrichten brauchen weniger Daten als Videos oder ein Hotspot. Das Volumen gilt für das gesamte Paket.</p><div className="grid grid-cols-2 gap-2">{volumes.map((gb) => <Choice key={gb ?? "flat"} selected={volume === gb} onClick={() => { setVolume(gb); setStep(5); }}>{volumeLabel(gb)}</Choice>)}</div></>}
    {step === 5 && (plan ? <>
      <div className="flex items-center gap-3"><Flag code={region} className="h-6 w-8" /><span className="font-semibold">{ESIM_REGION_NAMES[region]}</span></div>
      <p className="text-3xl font-extrabold">{volumeLabel(plan.gb)}</p>
      <p className="text-sm text-muted-foreground">{plan.days} Tage gültig · mobiles Internet, keine SMS-Nummer</p>
      <p className="text-2xl font-bold text-primary">{formatMoney(plan.priceCents, "eur")}</p>
      <p className="text-sm leading-relaxed text-muted-foreground">Das günstigste passende Paket für deine Auswahl.</p>
      <p role="note" className="rounded-md bg-secondary p-3 text-sm">{data.demo ? "Vorschau: Tarife und Preise sind Beispielwerte. Die Buchung ist noch nicht verfügbar." : "Die eSIM-Buchung startet in Kürze."}</p>
      <Button asChild className="h-11 w-full"><Link to="/esim" search={{ ziel: region, art: plan.gb === null ? "flat" : "paket", tarif: plan.id }} onClick={done}>Paket ansehen <ArrowRight /></Link></Button>
    </> : <p role="status" className="text-sm text-muted-foreground">Für diese Auswahl ist gerade kein Paket verfügbar. Gehe zurück und passe deine Auswahl an.</p>)}
    {data.plans.length === 0 && <p role="status" className="text-sm text-muted-foreground">Zurzeit sind keine eSIM-Angebote verfügbar.</p>}
  </Frame>;
}

function SmsAdvice({ restart, done }: { restart: () => void; done: () => void }) {
  const { data: offers } = useSuspenseQuery(catalogQuery);
  const [step, setStep] = useState(1);
  const [country, setCountry] = useState("");
  const [type, setType] = useState("");
  const [duration, setDuration] = useState("");
  const countries = [...new Set(offers.map((o) => o.countryCode))].sort((a, b) => countryLabel(a, a).localeCompare(countryLabel(b, b), "de"));
  const types = [...new Set(offers.filter((o) => o.countryCode === country).map((o) => o.numberType))];
  const durations = DURATIONS.filter((d) => offers.some((o) => o.countryCode === country && o.numberType === type && o.duration === d));
  const offer = adviseSms(offers, country, type, duration);
  const titles = ["", "Aus welchem Land soll deine Nummer sein?", "Welchen Nummerntyp brauchst du?", "Wie lange brauchst du deine Nummer?", "Deine passende SMS Nummer"];
  return <Frame step={step} total={4} title={titles[step] ?? "Deine SMS Nummer"} back={() => step === 1 ? restart() : setStep(step - 1)} restart={restart}>
    {step === 1 && <><p className="text-sm text-muted-foreground">Das Land bestimmt die Vorwahl deiner Nummer, nicht deinen Aufenthaltsort.</p><div className="grid gap-2 sm:grid-cols-2">{countries.map((c) => <Choice key={c} selected={country === c} onClick={() => { setCountry(c); setType(""); setDuration(""); setStep(2); }}><Flag code={c} className="h-6 w-8" />{countryLabel(c, offers.find((o) => o.countryCode === c)?.countryName ?? c)}</Choice>)}</div></>}
    {step === 2 && <>{types.map((t) => <Choice key={t} selected={type === t} onClick={() => { setType(t); setDuration(""); setStep(3); }}><span><span className="block font-semibold">{numberTypeLabel(t)}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{t === "non_voip" ? "Mobilfunknummer, wenn ein Dienst VoIP nicht akzeptiert." : "Virtuelle Internetnummer – prüfe, ob dein Dienst sie akzeptiert."}</span></span></Choice>)}<p className="text-xs leading-relaxed text-muted-foreground">Die Annahme einer Nummer hängt vom jeweiligen Dienst ab und ist nicht garantiert.</p></>}
    {step === 3 && durations.map((d) => { const option = adviseSms(offers, country, type, d); return <Choice key={d} selected={duration === d} onClick={() => { setDuration(d); setStep(4); }}><span className="flex flex-1 flex-wrap items-center justify-between gap-2"><span>{durationLabel(d)}</span>{option && <span className="font-semibold text-primary">{formatMoney(option.priceCents, option.currency)}</span>}</span></Choice>; })}
    {step === 4 && (offer ? <>
      <div className="flex items-center gap-3"><Flag code={country} className="h-6 w-8" /><span className="font-semibold">{countryLabel(country, offer.countryName)}</span></div>
      <p className="text-xl font-bold">{numberTypeLabel(type)} · {durationLabel(duration)}</p>
      <p className="text-3xl font-extrabold text-primary">{formatMoney(offer.priceCents, offer.currency)}</p>
      <p className="text-sm leading-relaxed text-muted-foreground">Einmaliger Preis, kein Abo. Nach bestätigter Zahlung erhältst du deinen privaten Link zur Nummer und zu den eingehenden SMS. Kein SMS-Versand.</p>
      <Button asChild className="h-11 w-full"><Link to="/angebote" search={{ land: country.toLowerCase(), schritt: "tarif", typ: type, tarif: duration }} onClick={done}>Angebot ansehen <ArrowRight /></Link></Button>
    </> : <p role="status" className="text-sm text-muted-foreground">Dieses Angebot ist nicht mehr verfügbar. Bitte wähle eine andere Laufzeit.</p>)}
    {offers.length === 0 && <p role="status" className="text-sm text-muted-foreground">Zurzeit sind keine SMS-Nummern im Angebot.</p>}
  </Frame>;
}

export function ProductAdvisor() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const visible = pathname === "/" || pathname === "/esim" || pathname === "/angebote";
  if (!visible) return null;
  const restart = () => setProduct(null);
  const finish = () => { setOpen(false); restart(); };
  return <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) restart(); }}>
    <DialogTrigger asChild><Button className="fixed bottom-4 right-4 z-40 h-12 gap-2 rounded-full px-5 shadow-lift sm:bottom-6 sm:right-6" aria-label="Berater öffnen"><Compass className="size-5" />Berater</Button></DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg p-5 sm:p-6">
      <DialogHeader className="pr-6 text-left"><DialogTitle className="flex items-center gap-2 text-primary"><Compass className="size-5" />smsFUX Berater</DialogTitle><DialogDescription>Das passende Angebot für dich.</DialogDescription></DialogHeader>
      {!product ? <div className="swap-in"><h2 className="text-xl font-bold">Was möchtest du machen?</h2><div className="mt-5 space-y-3">
        <Choice onClick={() => setProduct("sms")}><MessageSquareText className="text-primary" /><span><span className="block font-semibold">SMS online empfangen</span><span className="block text-xs text-muted-foreground">Eigene Nummer mit privatem Posteingang</span></span></Choice>
        <Choice onClick={() => setProduct("esim")}><Smartphone className="text-primary" /><span><span className="block font-semibold">Mobiles Internet nutzen</span><span className="block text-xs text-muted-foreground">eSIM für Deutschland oder Europa</span></span></Choice>
      </div></div> : <QueryErrorResetBoundary>{({ reset }) => <AdvisorError key={product} onRetry={reset}><Suspense fallback={<div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />Angebote werden geladen …</div>}>{product === "sms" ? <SmsAdvice restart={restart} done={finish} /> : <EsimAdvice restart={restart} done={finish} />}</Suspense></AdvisorError>}</QueryErrorResetBoundary>}
    </DialogContent>
  </Dialog>;
}
