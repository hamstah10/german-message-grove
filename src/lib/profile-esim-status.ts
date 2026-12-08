import type { ProfileEsim } from "@/lib/esim-account";

/** Date-only validity includes the whole named day in Germany. */
function timestamp(value: string | null, endOfDay = false): number | null {
  if (!value) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const noon = new Date(`${value}T12:00:00Z`);
  if (dateOnly && Number.isNaN(noon.getTime())) return null;
  const summerTime = dateOnly && new Intl.DateTimeFormat("en", { timeZone: "Europe/Berlin", timeZoneName: "shortOffset" })
    .formatToParts(noon).some((part) => part.type === "timeZoneName" && part.value === "GMT+2");
  const offset = summerTime ? "+02:00" : "+01:00";
  const normalized = dateOnly
    ? `${value}T${endOfDay ? "23:59:59.999" : "00:00:00"}${offset}`
    : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(" ", "T") + "Z" : value;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? null : parsed;
}

export function profileEsimStatus(esim: ProfileEsim, now = Date.now()) {
  const liveExpiry = timestamp(esim.live?.expiresAt ?? null);
  const expiry = liveExpiry ?? timestamp(esim.validUntil, true);
  const remainingDays = expiry === null ? null : Math.max(0, Math.ceil((expiry - now) / 86_400_000));
  const status = esim.live?.status?.toLowerCase() ?? "";
  const activatedAt = timestamp(esim.live?.activatedAt ?? null);
  const activation = status === "disabled" ? "Deaktiviert"
    : status === "deleted" ? "Gelöscht"
    : ["enabled", "activated", "active"].includes(status) || (activatedAt !== null && activatedAt <= now) ? "Aktiviert"
    : ["released", "installed", "created", "downloaded"].includes(status) ? "Noch nicht aktiviert"
    : "Nicht bekannt";
  return {
    activation,
    expiry: liveExpiry !== null ? esim.live?.expiresAt ?? null : esim.validUntil,
    liveExpiry: liveExpiry !== null,
    validity: remainingDays === null ? "Gültigkeit nicht bekannt" : remainingDays === 0 ? "Abgelaufen" : `Noch ${remainingDays} ${remainingDays === 1 ? "Tag" : "Tage"} gültig`,
  };
}