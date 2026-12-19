import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { esimLookupSchema, esimStatus, formatEsimDate, formatEsimMb, type EsimInfo, type EsimLookup } from "@/lib/esim-account";
import { getAdminEsimOrders, lookupAdminEsim, lookupAdminFirstyEsim } from "@/lib/esim.functions";
import type { EsimVariant, ProviderId } from "@/lib/esim-providers/types";

import { ProviderBadge, ProviderFilter, SandboxWarning } from "./provider-badge";

type FirstyLookup = { kind: "firsty"; profileReference: string; esimReference: string; variant: EsimVariant | null };
import { formatMoney } from "@/lib/sms-rules";

/** With `locked`, the section belongs to one provider and the provider filter is hidden. */
export function EsimAccounts({ provider, locked = false }: { provider: ProviderId | undefined; locked?: boolean }) {
  const load = useServerFn(getAdminEsimOrders);
  const lookup = useServerFn(lookupAdminEsim);
  const lookupFirsty = useServerFn(lookupAdminFirstyEsim);
  const orders = useQuery({ queryKey: ["admin", "esim-orders"], queryFn: () => load(), refetchOnWindowFocus: false });
  const details = useMutation({
    mutationFn: (input: EsimLookup | FirstyLookup) => input.kind === "firsty"
      ? lookupFirsty({ data: { profileReference: input.profileReference, esimReference: input.esimReference, variant: input.variant } })
      : lookup({ data: input }),
  });
  const [kind, setKind] = useState<EsimLookup["kind"]>("customer");
  const [validation, setValidation] = useState<string | null>(null);
  const data = orders.data;
  const result = details.data;
  const open = (input: EsimLookup | FirstyLookup) => { setValidation(null); details.mutate(input); };
  const shownOrders = data?.ok ? data.orders.filter((order) => !provider || order.provider === provider) : [];

  return <section className="min-w-0 space-y-5" aria-labelledby="esim-accounts-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="esim-accounts-heading" className="text-2xl font-bold sm:text-3xl">Partnerkonto</h1>
      <Button variant="outline" size="icon" aria-label="eSIM-Bestellungen aktualisieren" title="Aktualisieren" disabled={orders.isFetching} onClick={() => void orders.refetch()}><RefreshCw className={orders.isFetching ? "animate-spin motion-reduce:animate-none" : ""} /></Button>
    </div>
    <p className="text-sm leading-relaxed text-muted-foreground">Was dein eSIM-Partner zu Kunden und eSIMs meldet. Deine eigene Kundendatenbank findest du im Menü unter „Kunden“.</p>
    {data?.ok && data.demo && <p className="rounded-lg border border-highlight/40 bg-highlight/10 p-4 text-sm">Beispieldaten – keine echten Kunden oder Käufe. Nach Verbindung des Zugangsschlüssels werden die Daten deines Partnerkontos abgerufen.</p>}
    <form className="space-y-3 rounded-lg border border-border bg-card p-5" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const parsed = esimLookupSchema.safeParse({ kind, value: form.get("kennung") });
      if (!parsed.success) { setValidation(parsed.error.issues[0]?.message ?? "Bitte die Kennung prüfen."); return; }
      open(parsed.data);
    }}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Abfrageart">
        <Button type="button" variant={kind === "customer" ? "default" : "outline"} aria-pressed={kind === "customer"} onClick={() => { setKind("customer"); setValidation(null); }}>Kunden-ID</Button>
        <Button type="button" variant={kind === "esim" ? "default" : "outline"} aria-pressed={kind === "esim"} onClick={() => { setKind("esim"); setValidation(null); }}>eSIM / ICCID</Button>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input key={kind} name="kennung" aria-label={kind === "customer" ? "Kunden-ID suchen" : "ICCID suchen"} placeholder={kind === "customer" ? "Kunden-ID, z. B. 1001" : "18–22-stellige ICCID"} inputMode="numeric" maxLength={22} required className="min-w-0 flex-1" />
        <Button type="submit" disabled={details.isPending}><Search /> Abfragen</Button>
      </div>
      {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
    </form>
    <p className="text-sm leading-relaxed text-muted-foreground">ICCID ist die Kennung der eSIM, nicht ihre Telefonnummer. Eine vom Partner gemeldete MSISDN kann nach der Installation erscheinen; sie macht ein Datenpaket nicht zur SMS- oder Telefonie-Leistung.</p>
    {orders.isPending && <p role="status" className="text-sm text-muted-foreground">eSIM-Bestellungen werden geladen …</p>}
    {(orders.isError || (data && !data.ok)) && <p role="alert" className="text-sm text-destructive">{data && !data.ok ? data.error : "Die Bestellübersicht konnte nicht geladen werden."}</p>}
    {data?.ok && <>
      <h2 className="text-xl font-semibold">Bestellungen im Partnerkonto</h2>
      {data.truncated && <p className="text-sm text-muted-foreground">Die neuesten 200 Einträge werden angezeigt. Weitere Kunden und eSIMs kannst du oben direkt abfragen.</p>}
      {!locked && <ProviderFilter id="esim-accounts-provider" value={provider} />}
      {data.firstyDemo && provider !== "legacy" && <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">Firsty ist noch nicht verbunden; von dort werden keine Bestellungen angezeigt.</p>}
      {data.failedProviders.length > 0 && <p role="alert" className="rounded-lg border border-destructive/30 bg-card p-4 text-sm text-destructive">Nicht abrufbar: {data.failedProviders.map((entry) => (entry === "legacy" ? "Legacy" : "Firsty")).join(", ")}. Die Liste ist deshalb unvollständig.</p>}
      {shownOrders.some((order) => order.variant === "sandbox") && <SandboxWarning />}
      {shownOrders.length === 0 ? <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">{provider ? "Keine eSIM-Bestellungen für diesen Provider." : "Noch keine eSIM-Bestellungen im Partnerkonto."}</p> : <div className="stack-table-wrap rounded-lg border border-border bg-card p-4">
        <Table className="stack-table"><TableHeader><TableRow><TableHead>Provider</TableHead><TableHead>Kunde</TableHead><TableHead>ICCID</TableHead><TableHead>Tarif-ID</TableHead><TableHead>Einkauf</TableHead><TableHead>Erstellt</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
          <TableBody>{shownOrders.map((order) => <TableRow key={`${order.provider}-${order.id}`}>
            <TableCell data-label="Provider"><ProviderBadge provider={order.provider} variant={order.variant} /></TableCell>
            <TableCell data-label="Kunde">{order.user_id ?? "Ohne Kunden-ID"}</TableCell>
            <TableCell data-label="ICCID" className="break-all font-mono text-xs">{order.iccid}</TableCell>
            <TableCell data-label="Tarif-ID" className="break-all">{order.plan_id ?? "–"}</TableCell>
            <TableCell data-label="Einkauf">{order.provider === "firsty" ? "–" : formatMoney(Math.round(order.cost_eur * 100), "eur")}</TableCell>
            <TableCell data-label="Erstellt">{formatEsimDate(order.created_at)}</TableCell>
            <TableCell data-label="Details" className="stack-actions"><div className="flex flex-wrap gap-2">
              {order.provider === "legacy" && order.user_id && <Button size="sm" variant="outline" disabled={details.isPending} onClick={() => open({ kind: "customer", value: order.user_id ?? "" })}>Kunde ansehen</Button>}
              {order.provider === "legacy"
                ? <Button size="sm" variant="outline" disabled={details.isPending} onClick={() => open({ kind: "esim", value: order.iccid })}>eSIM ansehen</Button>
                : order.user_id && <Button size="sm" variant="outline" disabled={details.isPending} onClick={() => open({ kind: "firsty", profileReference: order.user_id ?? "", esimReference: order.id, variant: order.variant })}>eSIM ansehen</Button>}
            </div></TableCell>
          </TableRow>)}</TableBody></Table>
      </div>}
    </>}
    {details.isPending && <p role="status" className="text-sm text-muted-foreground">Angaben werden abgerufen …</p>}
    {(details.isError || (result && !result.ok)) && <p role="alert" className="text-sm text-destructive">{result && !result.ok ? result.error : "Die Abfrage konnte nicht geladen werden."}</p>}
    {!details.isPending && !details.isError && result?.ok && <div className="space-y-4 border-t border-border pt-5" aria-label="Abfrageergebnis">
      {result.demo && <p className="text-sm font-semibold text-highlight">Beispiel – keine echte eSIM</p>}
      {result.kind === "customer" ? <>
        <h2 className="text-xl font-semibold">Kunde {result.customer.id}</h2>
        <dl className="grid gap-3 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-3">
          <Field label="E-Mail" value={result.customer.email} />
          <Field label="Erstellt" value={formatEsimDate(result.customer.created_at)} />
          <Field label="eSIM-Ersetzungen" value={String(result.customer.esim_change_count)} />
        </dl>
        {result.customer.esims.length === 0 && <p className="text-sm text-muted-foreground">Diesem Kunden sind noch keine eSIMs zugeordnet.</p>}
        <div className="grid gap-4 xl:grid-cols-2">{result.customer.esims.map((esim) => <EsimDetails key={esim.iccid} esim={esim} refresh={() => open({ kind: "esim", value: esim.iccid })} />)}</div>
      </> : <EsimDetails esim={result.esim} {...(result.warning ? { warning: true } : {})} refresh={() => { if (details.variables) open(details.variables); }} />}
    </div>}
  </section>;
}

function Field({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>;
}

export function EsimDetails({ esim, refresh, warning = false }: { esim: EsimInfo; refresh: () => void; warning?: boolean }) {
  return <article className="min-w-0 rounded-xl border border-border bg-card p-4">
    {warning && <SandboxWarning className="mb-4" />}
    <div className="mb-4 flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold">eSIM</h3><p className="mt-1 break-all font-mono text-sm">{esim.iccid}</p></div><Button variant="ghost" size="icon" onClick={refresh} aria-label={`eSIM ${esim.iccid} aktualisieren`} title="Details aktualisieren"><RefreshCw /></Button></div>
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <Field label="Kunden-ID" value={esim.user_id ?? "Nicht gemeldet"} />
      <Field label="Status" value={esimStatus(esim.status_qr)} />
      <Field label="Nummer (MSISDN)" value={esim.msisdn ?? "Noch nicht zugeteilt / gemeldet"} />
      <Field label="Aktive Tarif-ID" value={esim.active_plan_id ?? "Noch kein aktiver Tarif"} />
      <Field label="Aktiviert" value={formatEsimDate(esim.plan_activated_at)} />
      <Field label="Gültig bis" value={formatEsimDate(esim.plan_expired_at)} />
      <Field label="Datenpaket" value={formatEsimMb(esim.data_package_mb)} />
      <Field label="Verbraucht" value={formatEsimMb(esim.data_used_mb)} />
      <Field label="Verbleibend" value={formatEsimMb(esim.data_left_mb)} />
    </dl>
  </article>;
}