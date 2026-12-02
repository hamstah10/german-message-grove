import { cn } from "@/lib/utils";

type Tone = "good" | "wait" | "bad" | "neutral";

const TONES: Record<Tone, string> = {
  good: "bg-signal-soft text-signal-strong border-signal/40",
  wait: "bg-warning-soft text-warning border-warning/30",
  bad: "bg-destructive/10 text-destructive border-destructive/30",
  neutral: "bg-secondary text-muted-foreground border-border",
};

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TONES[tone],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

export function paymentBadge(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "paid":
      return { tone: "good", label: "Bezahlt" };
    case "failed":
      return { tone: "bad", label: "Fehlgeschlagen" };
    case "expired":
      return { tone: "neutral", label: "Abgebrochen" };
    default:
      return { tone: "wait", label: "Offen" };
  }
}

export function fulfillmentBadge(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "ready":
      return { tone: "good", label: "Bereit" };
    case "provisioning":
      return { tone: "wait", label: "Wird bereitgestellt" };
    case "needs_review":
      return { tone: "bad", label: "Prüfung nötig" };
    case "cancelled":
      return { tone: "neutral", label: "Storniert" };
    default:
      return { tone: "neutral", label: "–" };
  }
}

export function numberStatusBadge(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "active":
      return { tone: "good", label: "Aktiv" };
    case "expired":
      return { tone: "neutral", label: "Abgelaufen" };
    case "cancelled":
    case "refunded":
      return { tone: "neutral", label: "Storniert" };
    default:
      return { tone: "neutral", label: status };
  }
}
