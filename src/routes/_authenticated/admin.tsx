import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ExternalLink,
  Home,
  Loader2,
  LogOut,
  Mail,
  MessageSquareText,
  Phone,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Tag,
  Wallet,
} from "lucide-react";

import { BuyTab } from "@/components/admin/buy-tab";
import { DashboardHome } from "@/components/admin/dashboard-home";
import { EmailTab } from "@/components/admin/email-tab";
import { InboxTab } from "@/components/admin/inbox-tab";
import { NumbersTab } from "@/components/admin/numbers-tab";
import { OffersTab } from "@/components/admin/offers-tab";
import { OrdersTab } from "@/components/admin/orders-tab";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getAdminDashboard } from "@/lib/admin.functions";
import { formatUsd } from "@/lib/format";

const SECTIONS = [
  { key: "dashboard", label: "Dashboard", group: "Arbeitsbereich", icon: Home },
  { key: "kaufen", label: "Nummer kaufen", group: "Arbeitsbereich", icon: ShoppingCart },
  { key: "nummern", label: "Meine Nummern", group: "Nummern", icon: Phone },
  { key: "posteingang", label: "SMS-Posteingang", group: "Nummern", icon: MessageSquareText },
  { key: "email", label: "Private E-Mail", group: "Nummern", icon: Mail },
  { key: "bestellungen", label: "Bestellungen", group: "Shop", icon: Receipt },
  { key: "angebote", label: "Angebote", group: "Shop", icon: Tag },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"];

interface AdminSearch {
  bereich?: string;
  nummer?: number;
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
    };
  },
  head: () => ({
    meta: [
      { title: "Verwaltung – SMS Desk" },
      { name: "description", content: "Guthaben, Angebote, Bestellungen und Nummern verwalten." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Verwaltung – SMS Desk" },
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

  // The first account to sign in becomes the owner; everyone after only learns they are not.
  const roleQuery = useQuery({
    queryKey: ["admin-role", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("claim_first_admin");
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

  return (
    <div className="grid min-h-screen lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="min-w-0 border-b border-border bg-card lg:border-b-0 lg:border-r">
        <div className="lg:sticky lg:top-0">
          <Link to="/admin" className="flex items-center gap-2.5 px-4 py-4">
            <BrandMark className="size-9 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate font-display font-extrabold leading-tight">
                SMS Desk
              </span>
              <span className="block text-[0.65rem] font-bold uppercase tracking-widest text-primary">
                Dashboard
              </span>
            </span>
          </Link>
          <nav
            aria-label="Verwaltung"
            className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:gap-0 lg:overflow-visible"
          >
            {groups.map((group) => (
              <div key={group} className="flex gap-1 lg:mb-4 lg:flex-col">
                <p className="hidden px-2 pb-1.5 text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground lg:block">
                  {group}
                </p>
                {SECTIONS.filter((entry) => entry.group === group).map((entry) => {
                  const active = entry.key === section;
                  return (
                    <Link
                      key={entry.key}
                      to="/admin"
                      search={entry.key === "dashboard" ? {} : { bereich: entry.key }}
                      aria-current={active ? "page" : undefined}
                      className={
                        active
                          ? "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-primary"
                          : "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-soft hover:bg-secondary hover:text-foreground"
                      }
                    >
                      <entry.icon className="size-4" />
                      {entry.label}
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
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-soft hover:bg-secondary hover:text-foreground"
            >
              <ExternalLink className="size-4" /> Zum Shop
            </Link>
          </nav>
          <div className="hidden items-center gap-2 border-t border-border p-3 lg:flex">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
              {(user.email ?? "?").charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {user.email}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Abmelden"
              onClick={() => void handleSignOut()}
            >
              <LogOut />
            </Button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-card px-4 py-3 sm:px-8">
          <p className="truncate font-semibold">{current?.label ?? "Dashboard"}</p>
          <div className="flex shrink-0 items-center gap-2">
            {data?.balance && (
              <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm font-semibold">
                <Wallet className="size-4 text-primary" /> {formatUsd(data.balance.amount)}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={dashboardQuery.isFetching}
              onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin"] })}
            >
              <RefreshCw className={dashboardQuery.isFetching ? "animate-spin" : undefined} />
              <span className="hidden sm:inline">Aktualisieren</span>
            </Button>
            <span className="lg:hidden">{signOutButton}</span>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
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
          {data && section === "kaufen" && <BuyTab balanceUsd={data.balance?.amount ?? null} />}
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
              <OrdersTab orders={data.orders} />
            </div>
          )}
          {data && section === "angebote" && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold sm:text-3xl">Angebote</h1>
              <OffersTab offers={data.offers} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
