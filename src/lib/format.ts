import { usdToEur } from "./sms-rules";

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "–";
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function formatUsd(amount: number | null | undefined): string {
  if (amount == null) return "–";
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "USD" }).format(amount);
}

/**
 * A dollar amount from Temp Number shown in euros at today's rate ("ca. 6,47 €"); in dollars
 * when no rate is known, so a wrong currency sign is never shown.
 */
export function formatProviderEur(usd: number | null | undefined, rate: number | null): string {
  if (usd == null) return "–";
  if (rate == null) return formatUsd(usd);
  const euros = usdToEur(usd, rate);
  return `ca.\u00a0${new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(euros)}`;
}

/** "noch 3 Tage", "noch 5 Std.", "abgelaufen" */
export function formatRemaining(iso: string | null | undefined, now: Date): string {
  if (!iso) return "–";
  const ms = new Date(iso).getTime() - now.getTime();
  if (Number.isNaN(ms)) return "–";
  if (ms <= 0) return "abgelaufen";
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `noch ${Math.max(minutes, 1)} Min.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `noch ${hours} Std.`;
  return `noch ${Math.floor(hours / 24)} Tage`;
}

/** German country name for an ISO code ("US" -> "Vereinigte Staaten"); the given name when the code is unknown. */
export function countryLabel(code: string | null | undefined, fallback: string): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return fallback;
  try {
    return new Intl.DisplayNames(["de"], { type: "region" }).of(code.toUpperCase()) ?? fallback;
  } catch {
    return fallback;
  }
}
