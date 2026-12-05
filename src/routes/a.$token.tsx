import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";

import { AliasMailbox } from "@/components/alias-mailbox";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { aliasDurationLabel, type AliasLinkState } from "@/lib/alias-email";
import { getPrivateAliasInboxFn, getPrivateAliasMailFn } from "@/lib/alias-email.functions";
import { formatDateTime } from "@/lib/format";
import { privateAliasQuery } from "@/lib/shop-queries";

export const Route = createFileRoute("/a/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(privateAliasQuery(params.token)),
  head: () => ({
    meta: [
      { title: "Deine Alias E-Mail – smsFUX" },
      { name: "description", content: "Privater Zugang zu deiner Alias-Adresse und ihrem Posteingang." },
      // Private page: keep it out of search engines and never leak the address to other sites.
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Deine Alias E-Mail – smsFUX" },
      { property: "og:description", content: "Privater Zugang zu deiner Alias-Adresse und ihrem Posteingang." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivateAliasPage,
  errorComponent: PrivateError,
  notFoundComponent: () => <Panel title="Link ungültig" text="Dieser Link ist nicht gültig." />,
});

function Panel({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-3 text-ink-soft">{text}</p>
      {children}
    </div>
  );
}

function PrivateError({ reset }: ErrorComponentProps) {
  return (
    <Panel title="Die Seite konnte nicht geladen werden" text="Bitte versuche es gleich noch einmal. Dein Link bleibt gültig.">
      <Button className="mt-6" onClick={() => reset()}>Erneut versuchen</Button>
    </Panel>
  );
}

const WAITING: ReadonlySet<AliasLinkState> = new Set(["awaiting_payment", "provisioning"]);
const NOTICES: Partial<Record<AliasLinkState, { title: string; text: string }>> = {
  not_found: { title: "Link ungültig", text: "Dieser Link ist nicht gültig." },
  revoked: { title: "Link gesperrt", text: "Dieser Link wurde gesperrt. Bitte melde dich bei uns." },
  payment_failed: { title: "Zahlung nicht abgeschlossen", text: "Für diese Bestellung ist keine Zahlung eingegangen. Du kannst jederzeit neu buchen." },
  needs_review: { title: "Wir prüfen deine Bestellung", text: "Deine Zahlung ist da, die Adresse konnte aber noch nicht eingerichtet werden. Wir kümmern uns darum – dein Link bleibt gültig." },
  expired: { title: "Laufzeit beendet", text: "Diese Alias-Adresse ist abgelaufen und empfängt keine E-Mails mehr." },
};

function PrivateAliasPage() {
  const { token } = Route.useParams();
  const loadInbox = useServerFn(getPrivateAliasInboxFn);
  const loadMail = useServerFn(getPrivateAliasMailFn);
  // While the payment or the setup is still running the page asks again by itself; a running address is re-checked so its end shows up.
  const query = useSuspenseQuery({
    ...privateAliasQuery(token),
    refetchInterval: (current) => (current.state.data && WAITING.has(current.state.data.state) ? 5_000 : current.state.data?.state === "ready" ? 60_000 : false),
  });
  const view = query.data;

  if (WAITING.has(view.state)) {
    return (
      <Panel
        title={view.state === "awaiting_payment" ? "Wir warten auf deine Zahlung" : "Deine Adresse wird eingerichtet"}
        text={view.state === "awaiting_payment" ? "Sobald Rampex die Zahlung bestätigt, erscheint hier deine Alias-Adresse. Die Seite aktualisiert sich von selbst." : "Die Zahlung ist da. Deine Adresse erscheint gleich hier."}
      >
        <Loader2 className="mx-auto mt-6 size-6 animate-spin text-primary" aria-hidden="true" />
      </Panel>
    );
  }
  const notice = NOTICES[view.state];
  if (notice || !view.address) {
    return (
      <Panel title={notice?.title ?? "Link ungültig"} text={notice?.text ?? "Dieser Link ist nicht gültig."}>
        <Link to="/alias-email" className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Zu Alias E-Mail</Link>
      </Panel>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Alias E-Mail{view.durationHours ? ` · ${aliasDurationLabel(view.durationHours)}` : ""}</p>
      <h1 className="mt-1 text-3xl font-bold">Deine Adresse</h1>
      <div className="mt-5 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <p className="min-w-0 break-all font-mono text-lg font-semibold">{view.address}</p>
          <CopyButton value={view.address} label="Adresse kopieren" variant="outline" size="sm" className="shrink-0">Kopieren</CopyButton>
        </div>
        <p className="mt-3 text-sm text-ink-soft">
          Empfängt E-Mails bis <span className="font-semibold text-foreground">{view.validUntil ? formatDateTime(view.validUntil) : "–"}</span>. Versenden ist nicht möglich.
        </p>
        <p className="mt-1 text-sm text-ink-soft">Speichere diese Seite: Nur über diesen Link kommst du zu deinem Posteingang.</p>
      </div>
      <div className="mt-6">
        <AliasMailbox queryKey={["private-alias", token]} loadInbox={() => loadInbox({ data: { token } })} loadMail={(messageId) => loadMail({ data: { token, messageId } })} />
      </div>
    </div>
  );
}
