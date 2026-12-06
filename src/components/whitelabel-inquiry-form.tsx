import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { whitelabelInquirySchema, type WhitelabelInquiryInput } from "@/lib/secrets";
import { submitWhitelabelInquiryFn } from "@/lib/secrets.functions";

export function WhitelabelInquiryForm() {
  const submit = useServerFn(submitWhitelabelInquiryFn);
  const formRef = useRef<HTMLFormElement>(null);
  const [interactive, setInteractive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => setInteractive(true), []);

  const inquiry = useMutation({
    mutationFn: async (input: WhitelabelInquiryInput) => {
      const result = await submit({ data: input });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      formRef.current?.reset();
      setError(null);
      setSent(true);
    },
    onError: (cause: Error) => {
      setSent(false);
      setError(cause.message);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!interactive || inquiry.isPending) return;
    const fields = new FormData(event.currentTarget);
    const parsed = whitelabelInquirySchema.safeParse({
      name: String(fields.get("name") ?? ""),
      email: String(fields.get("email") ?? ""),
      company: String(fields.get("company") ?? ""),
      domain: String(fields.get("domain") ?? ""),
      message: String(fields.get("message") ?? ""),
      acceptedPrivacy: fields.get("acceptedPrivacy") === "on",
      website: String(fields.get("website") ?? ""),
    });
    if (!parsed.success) {
      setSent(false);
      setError(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Eingaben.");
      return;
    }
    setError(null);
    setSent(false);
    inquiry.mutate(parsed.data);
  }

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} className="rounded-lg border border-border bg-card p-6 shadow-card sm:p-8" aria-labelledby="whitelabel-form-title">
      <p className="text-xs font-bold uppercase tracking-wide text-primary">Direkte Anfrage</p>
      <h3 id="whitelabel-form-title" className="mt-2 text-2xl font-extrabold">Whitelabel-Abo anfragen</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">Erzähle uns kurz von deinem Vorhaben. Deine Anfrage wird direkt an smsFUX übermittelt.</p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="whitelabel-name">Name *</Label>
          <Input id="whitelabel-name" name="name" required maxLength={100} autoComplete="name" placeholder="Dein Name" className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="whitelabel-email">E-Mail-Adresse *</Label>
          <Input id="whitelabel-email" name="email" type="email" required maxLength={255} autoComplete="email" placeholder="du@beispiel.de" className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="whitelabel-company">Firma <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="whitelabel-company" name="company" maxLength={120} autoComplete="organization" placeholder="Firmenname" className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="whitelabel-domain">Wunschdomain *</Label>
          <Input id="whitelabel-domain" name="domain" required maxLength={253} autoComplete="off" placeholder="secrets.deine-domain.de" className="h-11" />
        </div>
      </div>
      <div className="mt-5 space-y-2">
        <Label htmlFor="whitelabel-message">Dein Anliegen <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Textarea id="whitelabel-message" name="message" maxLength={2000} rows={5} placeholder="Worum geht es? Welche Wünsche hast du an deinen eigenen Secrets-Auftritt?" />
      </div>
      <div className="absolute -left-[10000px] top-auto size-px overflow-hidden" aria-hidden="true">
        <label htmlFor="whitelabel-website">Website nicht ausfüllen</label>
        <input id="whitelabel-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="mt-5 flex items-start gap-3">
        <input id="whitelabel-privacy" name="acceptedPrivacy" type="checkbox" required className="mt-1 size-4 shrink-0 accent-primary" />
        <Label htmlFor="whitelabel-privacy" className="text-sm font-normal leading-relaxed text-ink-soft">
          Ich habe die <Link to="/datenschutz" target="_blank" className="font-semibold text-primary underline underline-offset-4">Datenschutzerklärung</Link> gelesen und bin mit der Verarbeitung meiner Angaben zur Bearbeitung der Anfrage einverstanden. *
        </Label>
      </div>

      {error && <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {sent && (
        <div role="status" className="mt-5 flex items-start gap-3 rounded-md bg-signal-soft p-4 text-sm text-signal-strong">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p><strong className="block">Anfrage erfolgreich gesendet.</strong><span className="mt-1 block">Deine Whitelabel-Anfrage ist bei smsFUX eingegangen.</span></p>
        </div>
      )}
      <Button type="submit" size="lg" className="mt-6 w-full" disabled={!interactive || inquiry.isPending}>
        {inquiry.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
        {inquiry.isPending ? "Anfrage wird gesendet …" : "Whitelabel-Anfrage senden"}
      </Button>
    </form>
  );
}
