import { Link } from "@tanstack/react-router";
import { Mail, MessageSquareText, Smartphone } from "lucide-react";
import { OPERATOR } from "@/lib/legal";

import { BrandMark, BrandName } from "@/components/brand-mark";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <BrandMark className="size-8 shrink-0" />
          <BrandName className="truncate font-display text-xl font-extrabold tracking-tight" />
        </Link>
        <nav className="flex shrink-0 items-center gap-1 text-sm font-medium">
          <Link
            to="/esim"
            onClick={() =>
              window.__lovableEvents?.track?.("project.product_clicked", {
                product: "esim",
                placement: "header",
              })
            }
            className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-ink-soft hover:bg-secondary hover:text-foreground sm:px-3"
            activeProps={{ className: "bg-secondary text-foreground" }}
          >
            <Smartphone className="size-4 shrink-0" aria-hidden="true" />
            eSIM
          </Link>
          <Link
            to="/angebote"
            onClick={() =>
              window.__lovableEvents?.track?.("project.product_clicked", {
                product: "sms_number",
                placement: "header",
              })
            }
            className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-ink-soft hover:bg-secondary hover:text-foreground sm:px-3"
            activeProps={{ className: "bg-secondary text-foreground" }}
          >
            <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />
            SMS Nummer
          </Link>
        </nav>
      </div>
    </header>
  );
}

const FOOTER_LINK = "text-primary-foreground/80 underline-offset-4 hover:text-primary-foreground hover:underline";
const FOOTER_HEADING = "text-xs font-semibold uppercase tracking-wide text-highlight";

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark className="size-9 shrink-0" />
            <span className="font-display text-xl font-extrabold tracking-tight" aria-label="smsFUX">
              sms<span className="text-highlight">FUX</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-primary-foreground/80">
            Virtuelle Nummern zum Empfangen von SMS und eSIMs für mobiles Internet. Kein SMS-Versand.
          </p>
        </div>

        <nav aria-label="Angebot">
          <h2 className={FOOTER_HEADING}>Angebot</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/angebote" onClick={() => window.__lovableEvents?.track?.("project.product_clicked", { product: "sms_number", placement: "footer" })} className={FOOTER_LINK}>SMS Nummer</Link></li>
            <li><Link to="/esim" onClick={() => window.__lovableEvents?.track?.("project.product_clicked", { product: "esim", placement: "footer" })} className={FOOTER_LINK}>eSIM</Link></li>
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
