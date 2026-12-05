import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { QueryErrorResetBoundary, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, MessageSquareText, RotateCcw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Flag } from "@/components/flag";
import { ServiceLogo } from "@/components/service-logo";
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
  return <Button variant="outline" onClick={onClick} className={`h-auto min-h-16 w-full justify-start whitespace-normal rounded-xl p-4 text-left ${selected ? "border-primary bg-accent" : "hover:border-primary/50"}`}><span className="flex min-w-0 flex-1 items-center gap-3">{children}</span><ArrowRight className="shrink-0 text-primary" aria-hidden="true" /></Button>;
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

function EsimAdvice({ restart }: { restart: () => void }) {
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
      {compatible === false && <p role="status" className="rounded-xl bg-secondary p-4 text-sm leading-relaxed">Prüfe beim Gerätehersteller, ob dein Modell eSIM unterstützt. Ohne kompatibles Gerät kannst du eine eSIM nicht nutzen.</p>}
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
      <p role="note" className="rounded-xl bg-secondary p-3 text-sm">{data.demo ? "Vorschau: Tarife und Preise sind Beispielwerte. Die Buchung ist noch nicht verfügbar." : "Die eSIM-Buchung startet in Kürze."}</p>
      <Button asChild className="h-11 w-full rounded-xl"><Link to="/esim" search={{ ziel: region, art: plan.gb === null ? "flat" : "paket", tarif: plan.id }}>Paket ansehen <ArrowRight /></Link></Button>
    </> : <p role="status" className="text-sm text-muted-foreground">Für diese Auswahl ist gerade kein Paket verfügbar. Gehe zurück und passe deine Auswahl an.</p>)}
    {data.plans.length === 0 && <p role="status" className="text-sm text-muted-foreground">Zurzeit sind keine eSIM-Angebote verfügbar.</p>}
  </Frame>;
}

const OTP_SERVICES = ["WhatsApp", "Telegram", "Google / Gmail", "Instagram", "Facebook", "Discord", "TikTok", "Amazon", "Signal", "Anderer Dienst"];

function SmsAdvice({ restart, exit }: { restart: () => void; exit: () => void }) {
  const { data: offers } = useSuspenseQuery(catalogQuery);
  const [step, setStep] = useState(1);
  const [service, setService] = useState("");
  const [country, setCountry] = useState("");
  const [type, setType] = useState("");
  const [duration, setDuration] = useState("");
  const countries = [...new Set(offers.map((o) => o.countryCode))].sort((a, b) => countryLabel(a, a).localeCompare(countryLabel(b, b), "de"));
  const types = [...new Set(offers.filter((o) => o.countryCode === country).map((o) => o.numberType))];
  const durations = DURATIONS.filter((d) => offers.some((o) => o.countryCode === country && o.numberType === type && o.duration === d));
  const offer = adviseSms(offers, country, type, duration);
  const titles = ["", "Für welchen Dienst brauchst du einen SMS-Code?", "Aus welchem Land soll deine Nummer sein?", "Welchen Nummerntyp brauchst du?", "Wie lange brauchst du deine Nummer?", "Deine passende SMS Nummer"];
  return <Frame step={step} total={5} title={titles[step] ?? "Deine SMS Nummer"} back={() => step === 1 ? exit() : setStep(step - 1)} restart={restart}>
    {step === 1 && <>
      <p className="text-sm leading-relaxed text-muted-foreground">OTP sind einmalige Bestätigungscodes per SMS, etwa für eine Anmeldung oder Verifizierung. Mit einer privaten Mietnummer kannst du solche Codes während deiner Laufzeit empfangen.</p>
      <div className="grid gap-2 sm:grid-cols-2">{OTP_SERVICES.map((name) => <Choice key={name} selected={service === name} onClick={() => { setService(name); setStep(2); }}><ServiceLogo name={name} /><span>{name}</span></Choice>)}</div>
      <p className="text-xs leading-relaxed text-muted-foreground">Beispiele für SMS-Verifizierung, keine garantierte Dienstfreigabe. Hier mietest du eine Nummer – du kaufst keinen einzelnen, dienstspezifischen OTP-Code.</p>
    </>}
    {step === 2 && <><p className="text-sm text-muted-foreground">{service === "Anderer Dienst" ? "Dein Dienst" : service}: Das Land bestimmt die Vorwahl deiner Nummer, nicht deinen Aufenthaltsort. Prüfe, welche Länder der Dienst akzeptiert.</p><div className="grid gap-2 sm:grid-cols-2">{countries.map((c) => <Choice key={c} selected={country === c} onClick={() => { setCountry(c); setType(""); setDuration(""); setStep(3); }}><Flag code={c} className="h-6 w-8" />{countryLabel(c, offers.find((o) => o.countryCode === c)?.countryName ?? c)}</Choice>)}</div></>}
    {step === 3 && <><p className="text-sm leading-relaxed text-muted-foreground">Für SMS-Verifizierungen bei {service === "Anderer Dienst" ? "deinem Dienst" : service} ist eine Mobilfunknummer (Non-VoIP) häufig die passendere Wahl, besonders wenn virtuelle Internetnummern abgelehnt werden.</p>{types.map((t) => <Choice key={t} selected={type === t} onClick={() => { setType(t); setDuration(""); setStep(4); }}><span><span className="block font-semibold">{numberTypeLabel(t)}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{t === "non_voip" ? "Mobilfunknummer für Dienste, die VoIP ablehnen." : "Virtuelle Internetnummer – prüfe, ob dein Dienst sie akzeptiert."}</span></span></Choice>)}<p className="text-xs leading-relaxed text-muted-foreground">Die Annahme hängt vom Dienst, Land und der jeweiligen Nummer ab. Eine erfolgreiche Verifizierung ist nicht garantiert.</p></>}
    {step === 4 && <><p className="text-sm leading-relaxed text-muted-foreground">Für ein Konto, das du behalten möchtest, brauchst du auch später Zugriff auf seine Wiederherstellung. Eine Mietnummer steht dir nur während ihrer Laufzeit zur Verfügung.</p>{durations.map((d) => { const option = adviseSms(offers, country, type, d); return <Choice key={d} selected={duration === d} onClick={() => { setDuration(d); setStep(5); }}><span className="flex flex-1 flex-wrap items-center justify-between gap-2"><span>{durationLabel(d)}</span>{option && <span className="font-semibold text-primary">{formatMoney(option.priceCents, option.currency)}</span>}</span></Choice>; })}</>}
    {step === 5 && (offer ? <>
      <p className="text-sm font-semibold text-primary">SMS-Verifizierung · {service}</p>
      <div className="flex items-center gap-3"><Flag code={country} className="h-6 w-8" /><span className="font-semibold">{countryLabel(country, offer.countryName)}</span></div>
      <p className="text-xl font-bold">{numberTypeLabel(type)} · {durationLabel(duration)}</p>
      <p className="text-3xl font-extrabold text-primary">{formatMoney(offer.priceCents, offer.currency)}</p>
      <p className="text-sm leading-relaxed text-muted-foreground">Einmaliger Mietpreis, kein Abo und kein Einzelcode-Kauf. Nach bestätigter Zahlung erhältst du deinen privaten Link zur Nummer und zu den eingehenden SMS. Kein SMS-Versand und keine Anrufe.</p>
      <p className="text-sm leading-relaxed text-muted-foreground">Fordere bei {service === "Anderer Dienst" ? "deinem Dienst" : service} die Bestätigung per SMS an. Der eingehende Code erscheint in deinem privaten Posteingang. Die Zustellung und Annahme der Nummer sind nicht garantiert.</p>
      <Button asChild className="h-11 w-full rounded-xl sm:w-auto"><Link to="/angebote" search={{ land: country.toLowerCase(), schritt: "tarif", typ: type, tarif: duration }}>Angebot ansehen <ArrowRight /></Link></Button>
    </> : <p role="status" className="text-sm text-muted-foreground">Dieses Angebot ist nicht mehr verfügbar. Bitte wähle eine andere Laufzeit.</p>)}
    {offers.length === 0 && <p role="status" className="text-sm text-muted-foreground">Zurzeit sind keine SMS-Nummern im Angebot.</p>}
  </Frame>;
}

/** `only` pins the advisor to one product (its own page): restart begins that product again, and going back from the first step returns to the advisor's start page. */
export function ProductAdvisor({ only }: { only?: Product } = {}) {
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(only ?? null);
  const [run, setRun] = useState(0);
  const exit = only ? () => void navigate({ to: "/berater" }) : () => setProduct(null);
  const restart = only ? () => setRun((n) => n + 1) : exit;
  return <section aria-label="Produktberatung" className="min-w-0 space-y-5">
    {!product ? <div className="swap-in"><p className="text-xs font-semibold uppercase text-primary">Dein Vorhaben</p><h2 className="mt-2 text-2xl font-bold">Was möchtest du machen?</h2><div className="mt-6 grid gap-3">
      <Choice onClick={() => setProduct("sms")}><MessageSquareText className="size-6 text-primary" /><span><span className="block font-semibold">SMS-Codes / OTP empfangen</span><span className="mt-1 block text-sm text-muted-foreground">Zum Beispiel für WhatsApp, Telegram oder Google – mit privater SMS Nummer.</span></span></Choice>
      <Choice onClick={() => setProduct("esim")}><Smartphone className="size-6 text-primary" /><span><span className="block font-semibold">Mobiles Internet nutzen</span><span className="mt-1 block text-sm text-muted-foreground">eSIM für Deutschland oder Europa</span></span></Choice>
    </div></div> : <QueryErrorResetBoundary>{({ reset }) => <AdvisorError key={`${product}-${run}`} onRetry={reset}><Suspense fallback={<div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />Angebote werden geladen …</div>}>{product === "sms" ? <SmsAdvice restart={restart} exit={exit} /> : <EsimAdvice restart={restart} />}</Suspense></AdvisorError>}</QueryErrorResetBoundary>}
  </section>;
}
