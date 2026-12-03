import { CARD_PAYMENTS_ENABLED } from "@/lib/sms-rules";
const clientToken: string | undefined = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"];

export function PaymentTestModeBanner() {
  // The banner only speaks about card payments; with cards off, every payment is real.
  if (!CARD_PAYMENTS_ENABLED) return null;
  if (!clientToken) {
    return (
      <div className="w-full border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
        Echte Zahlungen sind noch nicht eingerichtet. Schließe die Live-Schaltung im Zahlungsbereich
        ab.
      </div>
    );
  }
  if (clientToken.startsWith("pk_test_")) {
    return (
      <div className="w-full border-b border-warning/30 bg-warning-soft px-4 py-2 text-center text-sm text-foreground">
        Testmodus: Zahlungen in dieser Vorschau sind nicht echt und kaufen keine Nummer.{" "}
        <a
          href="https://docs.lovable.dev/features/payments#test-and-live-environments"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline"
        >
          Mehr erfahren
        </a>
      </div>
    );
  }
  return null;
}
