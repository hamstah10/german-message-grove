import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Neues Passwort – SMS Desk" },
      { name: "description", content: "Neues Passwort für den Betreiber-Zugang festlegen." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Neues Passwort – SMS Desk" },
      { property: "og:description", content: "Neues Passwort für den Betreiber-Zugang festlegen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  // The recovery link signs the user in for this one purpose; without it there is nothing to reset.
  const [ready, setReady] = useState<boolean | null>(null);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    void supabase.auth.getSession().then(({ data: sessionData }) => {
      setReady((current) => current ?? (isRecovery || Boolean(sessionData.session)));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Passwort geändert");
    void navigate({ to: "/admin", replace: true });
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-xl border border-border bg-card p-6 shadow-card">
        <h1 className="text-3xl font-semibold">Neues Passwort</h1>
        {ready === false ? (
          <p className="mt-3 text-sm text-ink-soft">
            Dieser Link ist ungültig oder abgelaufen. Fordere über „Passwort vergessen?“ einen neuen
            an.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">Neues Passwort</Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy || ready !== true}>
              {busy && <Loader2 className="animate-spin" />}
              Passwort speichern
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
