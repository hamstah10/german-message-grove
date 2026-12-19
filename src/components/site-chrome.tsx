import { Link, useRouterState } from "@tanstack/react-router";
import { AtSign, Compass, LockKeyhole, Mail, Menu, MessageSquareText, Network, Smartphone } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { OPERATOR } from "@/lib/legal";

import { BrandLogo } from "@/components/brand-mark";

const HEADER_ITEMS = [
  { to: "/esim", label: "eSIM", icon: Smartphone, product: "esim" },
  { to: "/angebote", label: "SMS Nummer", icon: MessageSquareText, product: "sms_number" },
  { to: "/alias-email", label: "Alias E-Mail", icon: AtSign },
  { to: "/proxy", label: "Proxy", icon: Network },
  { to: "/secrets", label: "Secrets", icon: LockKeyhole },
  { to: "/berater", label: "Berater", icon: Compass },
] as const;

function HeaderLinks({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  return HEADER_ITEMS.map((item) => (
    <Button key={item.to} variant={item.to === "/berater" ? "default" : "ghost"} asChild size={!mobile && item.to === "/berater" ? "icon" : "default"} className={mobile ? "h-12 w-full justify-start gap-3 px-3 text-base" : item.to === "/berater" ? "ml-2 size-11 [&_svg]:size-5" : "gap-2 text-ink-soft"}>
      <Link to={item.to} aria-label={item.label} title={item.label} onClick={() => {
        if ("product" in item) window.__lovableEvents?.track?.("project.product_clicked", { product: item.product, placement: "header" });
        onNavigate?.();
      }} activeProps={{ className: item.to === "/berater" ? "bg-primary/90 text-primary-foreground" : "bg-secondary text-primary" }}>
        <item.icon className="size-5 shrink-0" aria-hidden="true" /> {mobile || item.to !== "/berater" ? item.label : null}
      </Link>
    </Button>
  ));
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center" aria-label="smsFUX Startseite">
          <BrandLogo className="h-6 w-auto max-w-full text-brand sm:h-7" />
        </Link>
        <nav aria-label="Hauptmenü" className="hidden items-center gap-1 lg:flex">
          <HeaderLinks />
        </nav>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="size-11 shrink-0 text-primary lg:hidden" aria-label="Menü öffnen" title="Menü öffnen"><Menu className="size-6" aria-hidden="true" /></Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[min(22rem,90vw)] overflow-y-auto" aria-describedby={undefined}>
            <SheetHeader className="text-left"><SheetTitle>Menü</SheetTitle></SheetHeader>
            <nav aria-label="Mobiles Hauptmenü" className="mt-8 space-y-2"><HeaderLinks mobile onNavigate={() => setOpen(false)} /></nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

export function AdvisorLink() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname !== "/" && pathname !== "/esim" && pathname !== "/angebote" && pathname !== "/alias-email") return null;
  return <Button asChild size="icon" className="fixed bottom-4 right-4 z-40 size-12 rounded-full shadow-lift sm:bottom-6 sm:right-6 [&_svg]:size-5"><Link to="/berater" aria-label="Berater öffnen" title="Berater öffnen"><Compass aria-hidden="true" /></Link></Button>;
}

const FOOTER_LINK = "text-primary-foreground/80 underline-offset-4 hover:text-primary-foreground hover:underline";
const FOOTER_HEADING = "text-xs font-semibold uppercase tracking-wide text-highlight";

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <Link to="/" className="inline-flex items-center">
            <BrandLogo className="h-7 w-auto text-primary-foreground" />
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-primary-foreground/80">
            SMS Nummer für eingehende SMS, eSIM für mobiles Internet, Alias E-Mail für E-Mails auf Zeit und Secrets für vertrauliche Einmal-Links – auch als Whitelabel-Abo mit eigener Domain.
          </p>
        </div>

        <nav aria-label="Angebot">
          <h2 className={FOOTER_HEADING}>Angebot</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/angebote" onClick={() => window.__lovableEvents?.track?.("project.product_clicked", { product: "sms_number", placement: "footer" })} className={FOOTER_LINK}>SMS Nummer</Link></li>
            <li><Link to="/esim" onClick={() => window.__lovableEvents?.track?.("project.product_clicked", { product: "esim", placement: "footer" })} className={FOOTER_LINK}>eSIM</Link></li>
            <li><Link to="/alias-email" className={FOOTER_LINK}>Alias E-Mail</Link></li>
            <li><Link to="/proxy" className={FOOTER_LINK}>Proxy</Link></li>
            <li><Link to="/secrets" className={FOOTER_LINK}>smsFUX Secrets</Link></li>
            <li><Link to="/berater" className={FOOTER_LINK}>Berater für SMS & eSIM</Link></li>
          </ul>
        </nav>

        <nav aria-label="Rechtliches">
          <h2 className={FOOTER_HEADING}>Rechtliches</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/regeln" className={FOOTER_LINK}>Nutzungsregeln</Link></li>
            <li><Link to="/impressum" className={FOOTER_LINK}>Impressum</Link></li>
            <li><Link to="/datenschutz" className={FOOTER_LINK}>Datenschutz</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className={FOOTER_HEADING}>Kontakt</h2>
          <address className="mt-4 space-y-2.5 text-sm not-italic text-primary-foreground/80">
            <p>{OPERATOR.name}</p>
            {OPERATOR.email && (
              <a href={`mailto:${OPERATOR.email}`} className={`${FOOTER_LINK} flex min-w-0 items-center gap-2`}>
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-all">{OPERATOR.email}</span>
              </a>
            )}
          </address>
        </div>
      </div>

      <div className="border-t border-primary-foreground/15">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-primary-foreground/70 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {OPERATOR.name} · smsFUX</p>
          <Link to="/admin" className="underline-offset-4 hover:text-primary-foreground hover:underline">Betreiber-Login</Link>
        </div>
      </div>
    </footer>
  );
}
