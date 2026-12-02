import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, LogOut, RefreshCw } from "lucide-react";

import { NumbersTab } from "@/components/admin/numbers-tab";
import { OffersTab } from "@/components/admin/offers-tab";
import { OrdersTab } from "@/components/admin/orders-tab";
import { OverviewTab } from "@/components/admin/overview-tab";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { getAdminDashboard } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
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
  const reviewCount =
    data?.orders.filter((order) => order.fulfillmentStatus === "needs_review").length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-semibold">Verwaltung</h1>
          <p className="truncate text-sm text-muted-foreground">Angemeldet als {user.email}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={dashboardQuery.isFetching}
            onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin"] })}
          >
            <RefreshCw className={dashboardQuery.isFetching ? "animate-spin" : undefined} />
            <span className="hidden sm:inline">Aktualisieren</span>
          </Button>
          {signOutButton}
        </div>
      </div>

      {dashboardQuery.isLoading && (
        <div className="flex justify-center py-24">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {dashboardQuery.isError && (
        <p role="alert" className="mt-6 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die Daten konnten nicht geladen werden. Bitte aktualisiere die Seite.
        </p>
      )}

      {data && (
        <Tabs defaultValue="overview" className="mt-6">
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="overview">Übersicht</TabsTrigger>
            <TabsTrigger value="orders">
              Bestellungen{reviewCount > 0 ? ` (${reviewCount} offen)` : ""}
            </TabsTrigger>
            <TabsTrigger value="numbers">Nummern</TabsTrigger>
            <TabsTrigger value="offers">Angebote</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-5">
            <OverviewTab data={data} />
          </TabsContent>
          <TabsContent value="orders" className="mt-5">
            <OrdersTab orders={data.orders} />
          </TabsContent>
          <TabsContent value="numbers" className="mt-5">
            <NumbersTab numbers={data.numbers} error={data.numbersError} />
          </TabsContent>
          <TabsContent value="offers" className="mt-5">
            <OffersTab offers={data.offers} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
