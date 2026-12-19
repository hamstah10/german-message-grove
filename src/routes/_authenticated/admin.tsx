import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AtSign,
  ExternalLink,
  Home,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  Menu,
  MessageSquareText,
  Network,
  Phone,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import { useState } from "react";

import { AliasTab } from "@/components/admin/alias-tab";
import { BuyTab } from "@/components/admin/buy-tab";
import { DashboardHome } from "@/components/admin/dashboard-home";
import { CustomersTab } from "@/components/admin/customers-tab";
import { EsimAccounts } from "@/components/admin/esim-accounts";
import { EsimAssistant } from "@/components/admin/esim-assistant";
import { EsimSales } from "@/components/admin/esim-sales";
import { EsimTab } from "@/components/admin/esim-tab";
import { EmailTab } from "@/components/admin/email-tab";
import { InboxTab } from "@/components/admin/inbox-tab";
import { NumbersTab } from "@/components/admin/numbers-tab";
import { OffersTab } from "@/components/admin/offers-tab";
import { OrdersTab } from "@/components/admin/orders-tab";
import { ProxyTab } from "@/components/admin/proxy-tab";
import { VerifyLinkTab } from "@/components/admin/verify-link-tab";
import { WhitelabelTab } from "@/components/admin/whitelabel-tab";
import { BrandLogo } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { getAdminDashboard } from "@/lib/admin.functions";
import { formatProviderEur } from "@/lib/format";

const SECTIONS = [
  { key: "dashboard", label: "Dashboard", group: "Arbeitsbereich", icon: Home },
  { key: "kaufen", label: "Nummer kaufen", group: "Arbeitsbereich", icon: ShoppingCart },
  { key: "verify", label: "Service Verify", group: "Arbeitsbereich", icon: ShieldCheck },
  { key: "nummern", label: "Meine Nummern", group: "Nummern", icon: Phone },
  { key: "posteingang", label: "SMS-Posteingang", group: "Nummern", icon: MessageSquareText },
  { key: "email", label: "Private E-Mail", group: "Nummern", icon: Mail },
  { key: "bestellungen", label: "Bestellungen", group: "Shop", icon: Receipt },
  { key: "angebote", label: "Angebote", group: "Shop", icon: Tag },
  { key: "kunden", label: "Kunden", group: "Kunden", icon: Users },
  { key: "esim", label: "Tarife & Preise", group: "eSIM · Legacy", icon: Smartphone },
  { key: "esim-bestellungen", label: "Verkäufe", group: "eSIM · Legacy", icon: Receipt },
  { key: "esim-kunden", label: "Partnerkonto", group: "eSIM · Legacy", icon: Search },
  { key: "esim-assistent", label: "Fragen-Assistent", group: "eSIM · Legacy", icon: Sparkles },
  { key: "firsty", label: "Tarife & Bestellen", group: "eSIM · Firsty", icon: Smartphone },
  { key: "firsty-bestellungen", label: "Verkäufe", group: "eSIM · Firsty", icon: Receipt },
  { key: "firsty-konto", label: "Partnerkonto", group: "eSIM · Firsty", icon: Search },
  { key: "proxy", label: "Tarife & Kaufen", group: "Proxy · T7Proxy", icon: Network },
  { key: "proxy-bestellungen", label: "Bestellungen", group: "Proxy · T7Proxy", icon: Receipt },
  { key: "proxy-konto", label: "Guthaben", group: "Proxy · T7Proxy", icon: Wallet },
  { key: "email-aliases", label: "E-Mail-Aliases", group: "Alias E-Mail", icon: AtSign },
  { key: "whitelabel", label: "Whitelabel-Anfragen", group: "Secrets", icon: LockKeyhole },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"];

interface AdminSearch {
  bereich?: string;
  nummer?: number;
  kunde?: string;
  ansicht?: string;
  alias?: string;
  /** Owner-only filter of the eSIM lists. */
  provider?: "legacy" | "firsty";
}

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (search: Record<string, unknown>): AdminSearch => {
    const bereich = search["bereich"];
    const nummer = Number(search["nummer"]);
    return {
      ...(typeof bereich === "string" && SECTIONS.some((entry) => entry.key === bereich)
        ? { bereich }
        : {}),
      ...(Number.isInteger(nummer) && nummer > 0 ? { nummer } : {}),
      ...(typeof search["kunde"] === "string" ? { kunde: search["kunde"] } : {}),
      ...(typeof search["ansicht"] === "string" ? { ansicht: search["ansicht"] } : {}),
      ...(search["provider"] === "legacy" || search["provider"] === "firsty" ? { provider: search["provider"] } : {}),
      ...(typeof search["alias"] === "string" && /^[0-9a-f-]{36}$/i.test(search["alias"]) ? { alias: search["alias"] } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Verwaltung – smsFUX" },
      { name: "description", content: "Guthaben, Angebote, Bestellungen und Nummern verwalten." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Verwaltung – smsFUX" },
      { property: "og:description", content: "Verwaltungsbereich des Betreibers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const loadDashboard = useServerFn(getAdminDashboard);
  const [menuOpen, setMenuOpen] = useState(false);

  // Read an existing role only; visiting this page never grants ownership.
  const roleQuery = useQuery({
    queryKey: ["admin-role", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: user.id,
        _role: "admin",
      });
      if (error) throw error;
      return data === true;
    },
    staleTime: Infinity,
  });

  const dashboardQuery = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: () => loadDashboard(),
    enabled: roleQuery.data === true,
  });

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const signOutButton = (
    <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
      <LogOut /> Abmelden
    </Button>
  );

  if (roleQuery.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="size-6 animate-spin text-ink-soft" />
      </div>
    );
  }

  if (roleQuery.data !== true) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-3xl font-semibold">Kein Zugriff</h1>
        <p className="mt-3 text-ink-soft">
          {roleQuery.isError
            ? "Dein Zugriff konnte nicht geprüft werden. Bitte lade die Seite neu."
            : `Das Konto ${user.email} ist nicht der Betreiber dieses Shops.`}
        </p>
        <div className="mt-6 flex justify-center">{signOutButton}</div>
      </div>
    );
  }

  const data = dashboardQuery.data;
  const section: SectionKey =
    SECTIONS.find((entry) => entry.key === search.bereich)?.key ?? "dashboard";
  const current = SECTIONS.find((entry) => entry.key === section);
  const reviewCount =
    data?.orders.filter((order) => order.fulfillmentStatus === "needs_review").length ?? 0;
  const groups = [...new Set(SECTIONS.map((entry) => entry.group))];

  const brand = (
    <>
      <span className="min-w-0">
        <BrandLogo className="block h-6 w-auto max-w-full text-brand" />
        <span className="mt-1 block text-[0.65rem] font-bold uppercase tracking-widest text-primary">
          Dashboard
        </span>
      </span>
    </>
  );
  const linkClass = (active: boolean) =>
    active
      ? "flex items-center gap-2.5 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-primary lg:py-2"
      : "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-secondary hover:text-foreground lg:py-2";
  // The same list sits in the desktop sidebar and in the menu on phones and tablets.
  const sectionLinks = (onPick?: () => void) => (
    <nav aria-label="Verwaltung" className="px-3 pb-3">
      {groups.map((group) => (
        <div key={group} className="mb-4">
          <p className="px-2 pb-1.5 text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground">
            {group}
          </p>
          {SECTIONS.filter((entry) => entry.group === group).map((entry) => {
            const active = entry.key === section;
            // With a stored address the entry opens Temp Number directly; the cog leads to the setting.
            if (entry.key === "verify" && data?.serviceVerifyUrl) {
              return (
                <div key={entry.key} className="flex items-center gap-1">
                  <a
                    href={data.serviceVerifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass(false)} min-w-0 flex-1`}
                    {...(onPick ? { onClick: onPick } : {})}
                  >
                    <entry.icon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                    <ExternalLink className="size-3.5 shrink-0" />
                  </a>
                  <Link
                    to="/admin"
                    search={{ bereich: entry.key }}
                    aria-label="Service-Verify-Link ändern"
                    aria-current={active ? "page" : undefined}
                    className={`${linkClass(active)} shrink-0 px-2.5`}
                    {...(onPick ? { onClick: onPick } : {})}
                  >
                    <Settings className="size-4" />
                  </Link>
                </div>
              );
            }
            return (
              <Link
                key={entry.key}
                to="/admin"
                search={entry.key === "dashboard" ? {} : { bereich: entry.key }}
                aria-current={active ? "page" : undefined}
                className={linkClass(active)}
                {...(onPick ? { onClick: onPick } : {})}
              >
                <entry.icon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                {entry.key === "bestellungen" && reviewCount > 0 && (
                  <span className="rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">
                    {reviewCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
      <Link to="/" className={linkClass(false)}>
        <ExternalLink className="size-4 shrink-0" /> Zum Shop
      </Link>
    </nav>
  );
  const account = (
    <div className="flex items-center gap-2 border-t border-border p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
        {(user.email ?? "?").charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{user.email}</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Abmelden"
        onClick={() => void handleSignOut()}
      >
        <LogOut />
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="hidden min-w-0 border-r border-border bg-card lg:block">
        <div className="sticky top-0 flex max-h-screen flex-col">
          <Link to="/admin" className="flex items-center gap-2.5 px-4 py-4">
            {brand}
          </Link>
          <div className="min-h-0 flex-1 overflow-y-auto">{sectionLinks()}</div>
          {account}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-card px-3 py-2.5 sm:gap-3 sm:px-6 lg:static lg:px-8 lg:py-3">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="shrink-0 lg:hidden"
                aria-label="Menü öffnen"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-[18rem] max-w-[85vw] flex-col gap-0 p-0">
              <SheetTitle className="sr-only">Verwaltung</SheetTitle>
              <SheetDescription className="sr-only">Bereiche der Verwaltung</SheetDescription>
              <div className="flex items-center gap-2.5 px-4 py-4">{brand}</div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {sectionLinks(() => setMenuOpen(false))}
              </div>
              {account}
            </SheetContent>
          </Sheet>
          <p className="min-w-0 flex-1 truncate font-semibold">{current ? ((current.group.startsWith("eSIM") || current.group.startsWith("Proxy")) ? `${current.group} · ${current.label}` : current.label) : "Dashboard"}</p>
          <div className="flex shrink-0 items-center gap-2">
            {data?.balance && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-2.5 py-1.5 text-sm font-semibold sm:gap-2 sm:px-3">
                <Wallet className="size-4 text-primary" /> {formatProviderEur(data.balance.amount, data.usdToEur)}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              aria-label="Aktualisieren"
              disabled={dashboardQuery.isFetching}
              onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin"] })}
            >
              <RefreshCw className={dashboardQuery.isFetching ? "animate-spin" : undefined} />
              <span className="hidden sm:inline">Aktualisieren</span>
            </Button>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          {dashboardQuery.isLoading && (
            <div className="flex justify-center py-24">
              <Loader2 className="size-6 animate-spin text-ink-soft" />
            </div>
          )}
          {dashboardQuery.isError && (
            <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
              Die Daten konnten nicht geladen werden. Bitte aktualisiere die Seite.
            </p>
          )}
          {data && section === "dashboard" && <DashboardHome data={data} />}
          {data && section === "kaufen" && <BuyTab balanceUsd={data.balance?.amount ?? null} rate={data.usdToEur} />}
          {data && section === "verify" && <VerifyLinkTab url={data.serviceVerifyUrl} />}
          {data && section === "nummern" && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold sm:text-3xl">Deine Nummern</h1>
              <NumbersTab numbers={data.numbers} error={data.numbersError} />
            </div>
          )}
          {data && section === "posteingang" && (
            <InboxTab
              numbers={data.numbers}
              error={data.numbersError}
              selectedNumberId={search.nummer ?? null}
            />
          )}
          {data && section === "email" && (
            <EmailTab
              numbers={data.numbers}
              error={data.numbersError}
              selectedNumberId={search.nummer ?? null}
            />
          )}
          {data && section === "bestellungen" && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold sm:text-3xl">Bestellungen</h1>
              <OrdersTab orders={data.orders} rate={data.usdToEur} />
            </div>
          )}
          {data && section === "esim" && <EsimTab provider="legacy" />}
          {data && section === "esim-bestellungen" && <EsimSales provider="legacy" locked />}
          {data && section === "firsty" && <EsimTab provider="firsty" />}
          {data && section === "firsty-bestellungen" && <EsimSales provider="firsty" locked />}
          {data && section === "firsty-konto" && <EsimAccounts provider="firsty" locked />}
          {data && section === "proxy" && <ProxyTab view="tarife" />}
          {data && section === "proxy-bestellungen" && <ProxyTab view="bestellungen" />}
          {data && section === "proxy-konto" && <ProxyTab view="konto" />}
          {data && section === "kunden" && <CustomersTab selectedId={search.kunde} view={search.ansicht} orders={data.orders} numbers={data.numbers} numbersError={data.numbersError} />}
          {data && section === "esim-kunden" && <EsimAccounts provider="legacy" locked />}
          {data && section === "esim-assistent" && <EsimAssistant />}
          {data && section === "email-aliases" && <AliasTab aliasId={search.alias ?? null} />}
          {data && section === "whitelabel" && <WhitelabelTab />}
          {data && section === "angebote" && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold sm:text-3xl">Angebote</h1>
              <OffersTab offers={data.offers} rate={data.usdToEur} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
