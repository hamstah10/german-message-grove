import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, Save, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setServiceVerifyLinkFn } from "@/lib/admin.functions";
import { parseExternalLink } from "@/lib/sms-rules";

import { useAdminAction } from "./use-admin-action";

/** Where the owner stores the address the "Service Verify" menu entry opens. */
export function VerifyLinkTab({ url }: { url: string | null }) {
  const setLink = useServerFn(setServiceVerifyLinkFn);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useAdminAction((value: string) => setLink({ data: { url: value } }), {
    success: "Link gespeichert.",
  });
  const remove = useAdminAction(() => setLink({ data: { url: null } }), {
    success: "Link entfernt.",
  });
  const busy = save.isPending || remove.isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("url") ?? "");
    const link = parseExternalLink(value);
    if (!link.ok) {
      setProblem(link.error);
      return;
    }
    setProblem(null);
    save.mutate(link.url);
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Service Verify</h1>
      <div className="max-w-2xl space-y-5 rounded-lg border border-border bg-card p-4 sm:p-6">
        <p className="text-sm text-ink-soft">
          Einzelne Bestätigungscodes (WhatsApp, Telegram …) lassen sich nur direkt bei Temp Number
          kaufen. Hinterlege hier die Adresse der Service-Verify-Seite, dann öffnet der Menüpunkt
          sie in einem neuen Tab.
        </p>

        {url && (
          <Button asChild>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink /> Service Verify öffnen
            </a>
          </Button>
        )}

        <form key={url ?? ""} onSubmit={handleSubmit} className="space-y-2" noValidate>
          <Label htmlFor="verify-url">Adresse der Service-Verify-Seite</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="verify-url"
              name="url"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://…"
              defaultValue={url ?? ""}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? "verify-url-problem" : undefined}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant={url ? "outline" : "default"} disabled={busy}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Speichern
            </Button>
          </div>
          {problem && (
            <p id="verify-url-problem" role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Öffne Service Verify bei Temp Number und kopiere die Adresse aus der Adresszeile deines
            Browsers.
          </p>
        </form>

        {url && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => remove.mutate(undefined)}
          >
            {remove.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} Link entfernen
          </Button>
        )}
      </div>
    </div>
  );
}
