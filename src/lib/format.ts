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
