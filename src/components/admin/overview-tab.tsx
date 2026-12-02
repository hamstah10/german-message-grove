import { StatusBadge } from "@/components/status-badge";
import type { AdminDashboard } from "@/lib/admin.server";
import { formatDateTime, formatUsd } from "@/lib/format";

const SOON_MS = 3 * 24 * 60 * 60 * 1000;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-card">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function OverviewTab({ data }: { data: AdminDashboard }) {
  const now = Date.now();
  const active = data.numbers.filter((number) => number.status === "active");
  const expiringSoon = active.filter(
    (number) => new Date(number.expiresAt).getTime() - now < SOON_MS,
  );
  const paidOrders = data.orders.filter((order) => order.paymentStatus === "paid");
  const problems = data.orders.filter((order) => order.fulfillmentStatus === "needs_review");

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Guthaben bei Temp Number"
          value={data.balance ? formatUsd(data.balance.amount) : "–"}
          {...(data.balanceError ? { hint: data.balanceError } : {})}
        />
        <Stat label="Aktive Nummern" value={String(active.length)} />
        <Stat
          label="Laufen bald ab"
          value={String(expiringSoon.length)}
          hint="in den nächsten 3 Tagen"
        />
        <Stat
          label="Bezahlte Bestellungen"
          value={String(paidOrders.length)}
          hint={`${data.offers.filter((offer) => offer.active).length} aktive Angebote`}
        />
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold">Braucht deine Aufmerksamkeit</h2>
        {problems.length === 0 && expiringSoon.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Alles in Ordnung – nichts zu tun.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {problems.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <span className="min-w-0">
                  <span className="font-medium">{order.buyerEmail}</span> · {order.countryName} –{" "}
                  {order.errorMessage ?? "Bereitstellung offen"}
                </span>
                <StatusBadge tone="bad">Prüfung nötig</StatusBadge>
              </li>
            ))}
            {expiringSoon.map((number) => (
              <li
                key={number.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <span className="min-w-0">
                  <span className="font-mono">{number.phoneNumber}</span> läuft ab am{" "}
                  {formatDateTime(number.expiresAt)}
                </span>
                <StatusBadge tone="wait">Läuft bald ab</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
