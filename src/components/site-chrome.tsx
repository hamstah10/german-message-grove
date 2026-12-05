import { Link } from "@tanstack/react-router";
import { MessageSquareText, ScrollText, Smartphone } from "lucide-react";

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
            className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-ink-soft hover:bg-secondary hover:text-foreground sm:px-3"
            activeProps={{ className: "bg-secondary text-foreground" }}
          >
            <Smartphone className="size-4 shrink-0" aria-hidden="true" />
            eSIM
          </Link>
          <Link
            to="/"
            hash="angebote"
            className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-ink-soft hover:bg-secondary hover:text-foreground sm:px-3"
          >
            <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />
            Angebote
          </Link>
          <Link
            to="/regeln"
            className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-ink-soft hover:bg-secondary hover:text-foreground sm:px-3"
            activeProps={{ className: "bg-secondary text-foreground" }}
          >
            <ScrollText className="size-4 shrink-0" aria-hidden="true" />
            Regeln
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>smsFUX – virtuelle Nummern zum Empfangen von SMS. Kein SMS-Versand.</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <Link to="/esim" className="underline-offset-4 hover:text-foreground hover:underline">
            eSIM
          </Link>
          <Link to="/regeln" className="underline-offset-4 hover:text-foreground hover:underline">
            Nutzungsregeln
          </Link>
          <Link
            to="/impressum"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Impressum
          </Link>
          <Link
            to="/datenschutz"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Datenschutz
          </Link>
          <Link to="/admin" className="underline-offset-4 hover:text-foreground hover:underline">
            Betreiber-Login
          </Link>
        </div>
      </div>
    </footer>
  );
}
