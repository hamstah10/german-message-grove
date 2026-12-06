import { useNavigate } from "@tanstack/react-router";

import type { EsimVariant, ProviderId } from "@/lib/esim-providers/types";
import { FIRSTY_SANDBOX_WARNING, FIRSTY_TOPUP_URL } from "@/lib/esim-rules";

/** Provider names are shown only here, in the owner's area; the shop never names a provider. */
export function providerLabel(provider: ProviderId, variant?: EsimVariant | null): string {
  return provider === "legacy" ? "Legacy" : variant ? `Firsty · ${variant}` : "Firsty";
}

export function ProviderBadge({ provider, variant }: { provider: ProviderId; variant?: EsimVariant | null }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${provider === "firsty" ? "border-highlight/50 bg-highlight/10 text-foreground" : "border-border bg-secondary text-muted-foreground"}`}>
      {providerLabel(provider, variant)}
    </span>
  );
}

/** Filter above an owner table; the choice lives in the URL search (`provider`). */
export function ProviderFilter({ value, id }: { value: ProviderId | undefined; id: string }) {
  const navigate = useNavigate({ from: "/admin" });
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
      <label htmlFor={id} className="text-sm font-medium">Provider</label>
      <select
        id={id}
        value={value ?? "all"}
        className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        onChange={(event) => {
          const next = event.target.value;
          void navigate({
            to: ".",
            search: (prev) => {
              const { provider: _previous, ...rest } = prev;
              return next === "legacy" || next === "firsty" ? { ...rest, provider: next } : rest;
            },
          });
        }}
      >
        <option value="all">Alle</option>
        <option value="legacy">Legacy</option>
        <option value="firsty">Firsty</option>
      </select>
    </div>
  );
}

/** The sandbox warning with the top-up address as a link. */
export function SandboxWarning({ className = "" }: { className?: string }) {
  const [text] = FIRSTY_SANDBOX_WARNING.split(FIRSTY_TOPUP_URL);
  return (
    <p role="note" className={`rounded-lg border border-highlight/40 bg-highlight/10 p-3 text-sm leading-relaxed ${className}`}>
      {text}
      <a href={FIRSTY_TOPUP_URL} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline">{FIRSTY_TOPUP_URL}</a>
    </p>
  );
}

/** Variant choice for an order at the second provider; `travel_ota` stays locked until real eSIMs are allowed. */
export function VariantSelect({ id, value, onChange, liveAllowed }: { id: string; value: EsimVariant; onChange: (value: EsimVariant) => void; liveAllowed: boolean }) {
  return (
    <div className="space-y-1.5 text-left">
      <label htmlFor={id} className="text-sm font-medium text-foreground">eSIM-Variante</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value === "travel_ota" ? "travel_ota" : "sandbox")} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">
        <option value="sandbox">sandbox</option>
        <option value="travel_ota" disabled={!liveAllowed}>travel_ota{liveAllowed ? "" : " (gesperrt)"}</option>
      </select>
      {!liveAllowed && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          travel_ota ist in dieser Umgebung gesperrt. Für echte eSIMs zuerst Guthaben aufladen:{" "}
          <a href={FIRSTY_TOPUP_URL} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">{FIRSTY_TOPUP_URL}</a>
        </p>
      )}
    </div>
  );
}
