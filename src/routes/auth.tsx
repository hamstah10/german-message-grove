import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";

// On the own VPS (own Supabase project) Lovable's Google/Lovable sign-in is not available.
const OAUTH_HIDDEN = import.meta.env["VITE_HIDE_OAUTH_LOGIN"] === "1";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Betreiber-Login – smsFUX" },
      { name: "description", content: "Anmeldung für den Betreiber von smsFUX." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Betreiber-Login – smsFUX" },
      { property: "og:description", content: "Anmeldung für den Betreiber von smsFUX." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Already signed in (or just signed in through a provider): go to the admin area.
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) void navigate({ to: "/admin", replace: true });
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) void navigate({ to: "/admin", replace: true });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [navigate]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/auth" },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice("Fast geschafft: Bestätige deine E-Mail-Adresse über den Link in der Mail.");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("Wir haben dir einen Link zum Zurücksetzen geschickt.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Anmeldung fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  async function handleProvider(provider: "google" | "lovable") {
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin + "/auth",
    });
    if (result.error) {
      toast.error("Anmeldung fehlgeschlagen. Bitte versuche es erneut.");
    }
  }

  const title =
    mode === "signin"
      ? "Betreiber-Login"
      : mode === "signup"
        ? "Konto anlegen"
        : "Passwort vergessen";

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-xl border border-border bg-card p-6 shadow-card">
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Dieser Bereich ist nur für den Betreiber. Käufer brauchen kein Konto – sie nutzen ihren
          privaten Link.
        </p>

        {mode !== "forgot" && !OAUTH_HIDDEN && (
          <div className="mt-6 space-y-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full border-[#747775] bg-white text-[#1F1F1F] hover:bg-white/90 hover:text-[#1F1F1F] [&_svg]:size-[18px]"
              onClick={() => void handleProvider("google")}
            >
              <GoogleLogo />
              Weiter mit Google
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full [&_svg]:size-[18px]"
              onClick={() => void handleProvider("lovable")}
            >
              <LovableMark />
              Weiter mit Lovable
            </Button>
            <div className="flex items-center gap-3 py-2 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> oder mit E-Mail
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={mode === "forgot" ? "mt-6 space-y-4" : "space-y-4"}
        >
          <div className="space-y-2">
            <Label htmlFor="auth-email">E-Mail-Adresse</Label>
            <Input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {mode !== "forgot" && (
            <div className="space-y-2">
              <Label htmlFor="auth-password">Passwort</Label>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          )}
          {notice && (
            <p role="status" className="rounded-md bg-signal-soft p-3 text-sm">
              {notice}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {mode === "signin" ? "Anmelden" : mode === "signup" ? "Konto anlegen" : "Link senden"}
          </Button>
        </form>

        <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
          {mode === "signin" ? (
            <>
              <button type="button" className="underline" onClick={() => setMode("signup")}>
                Konto anlegen
              </button>
              <button type="button" className="underline" onClick={() => setMode("forgot")}>
                Passwort vergessen?
              </button>
            </>
          ) : (
            <button type="button" className="underline" onClick={() => setMode("signin")}>
              Zurück zur Anmeldung
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
