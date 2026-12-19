import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Gauge, Globe2, KeyRound, Network } from "lucide-react";

import { ProxyBooking } from "@/components/proxy-booking";
import { proxyShopQuery } from "@/lib/shop-queries";

const title = "Private Proxys – Datacenter, ISP, Mobil und Residential | smsFUX";
const description =
  "Private Proxys von smsFUX: eigene IPs in vielen Ländern, HTTP und SOCKS5, sofort nach der Zahlung einsatzbereit. Ohne Kundenkonto, Zugang über deinen privaten Link.";

export const Route = createFileRoute("/proxy")({
  validateSearch: (search: Record<string, unknown>): { tarif?: number } => {
    const tarif = Number(search["tarif"]);
    return Number.isInteger(tarif) && tarif > 0 ? { tarif } : {};
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(proxyShopQuery),
  errorComponent: () => (
    <p role="alert" className="mx-auto max-w-xl px-4 py-24 text-center text-ink-soft">
      Die Seite konnte nicht geladen werden. Bitte lade sie neu.
    </p>
  ),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProxyPage,
});

const benefits = [
  { icon: Globe2, title: "Viele Länder", text: "Wähle das Land, aus dem deine IP kommen soll." },
  {
    icon: Network,
    title: "HTTP und SOCKS5",
    text: "Jeder Proxy hat einen Port für HTTP(S) und einen für SOCKS5.",
  },
  {
    icon: KeyRound,
    title: "Eigener Zugang",
    text: "Host, Port, Login und Passwort stehen nach der Zahlung auf deinem privaten Link.",
  },
  {
    icon: Gauge,
    title: "Sofort startklar",
    text: "Die meisten Proxys sind wenige Minuten nach der Zahlung bereit.",
  },
];

function ProxyPage() {
  const { tarif } = Route.useSearch();
  const { data: shop } = useSuspenseQuery(proxyShopQuery);

  return (
    <>
      <section className="relative overflow-hidden hero-stage bg-linear-to-br from-hero-from to-hero-to text-primary-foreground">
        <div
          className="pointer-events-none absolute -right-24 -top-40 size-80 rounded-full bg-highlight/25 blur-3xl"
          aria-hidden="true"
        />
        <header className="stagger relative mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
            <Network className="size-3.5" aria-hidden="true" /> Neu · Proxys
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            Private Proxys. <span className="text-highlight">Deine eigene IP.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-primary-foreground/85">
            Datacenter, Static ISP, Mobil und Residential – mit Login, HTTP und SOCKS5, ohne
            Kundenkonto.
          </p>
          {shop.bookable && (
            <a
              href="#buchen"
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-background px-5 py-3 text-sm font-semibold text-primary shadow-card transition-colors hover:bg-accent"
            >
              Proxy wählen <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          )}
        </header>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map(({ icon: Icon, title: heading, text }) => (
            <li
              key={heading}
              className="reveal rounded-2xl border border-border bg-card p-5 shadow-card"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-3 font-bold">{heading}</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="buchen" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6">
        <ProxyBooking offers={shop.offers} bookable={shop.bookable} selected={tarif ?? null} />
      </section>
    </>
  );
}
