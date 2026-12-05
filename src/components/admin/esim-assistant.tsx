import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Send, Sparkles } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ESIM_ASSISTANT_MAX_TURNS, esimQuestionSchema } from "@/lib/esim-account";
import { askAdminEsim } from "@/lib/esim.functions";

interface Turn { question: string; answer: string }

const EXAMPLES = [
  "Welche eSIMs sind gerade aktiv?",
  "Wie viel Datenvolumen hat Kunde 1001 noch übrig?",
  "Welche eSIMs laufen in den nächsten 7 Tagen ab?",
];

/** The owner asks in plain words; the answer is built on the server from the read-only account data. */
export function EsimAssistant() {
  const ask = useServerFn(askAdminEsim);
  const formRef = useRef<HTMLFormElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [demo, setDemo] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const request = useMutation({
    mutationFn: (question: string) => ask({ data: { question, history: turns.slice(-ESIM_ASSISTANT_MAX_TURNS) } }),
    onSuccess: (result, question) => {
      if (!result.ok) { setProblem(result.error); return; }
      setTurns((current) => [...current, { question, answer: result.answer }]);
      setDemo(result.demo);
      formRef.current?.reset();
    },
    onError: () => setProblem("Die Frage konnte nicht beantwortet werden. Bitte erneut versuchen."),
    onSettled: () => setPending(null),
  });

  const submit = (raw: unknown) => {
    if (request.isPending) return;
    const parsed = esimQuestionSchema.shape.question.safeParse(raw);
    if (!parsed.success) { setProblem(parsed.error.issues[0]?.message ?? "Bitte eine Frage eingeben."); return; }
    setProblem(null);
    setPending(parsed.data);
    request.mutate(parsed.data);
  };

  return <section className="min-w-0 space-y-4 border-t border-border pt-5" aria-labelledby="esim-assistant-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="esim-assistant-heading" className="flex items-center gap-2 text-xl font-semibold"><Sparkles className="size-5 shrink-0 text-primary" aria-hidden /> Fragen-Assistent</h2>
      {turns.length > 0 && <Button variant="outline" size="sm" disabled={request.isPending} onClick={() => { setTurns([]); setProblem(null); }}>Verlauf leeren</Button>}
    </div>
    <p className="text-sm leading-relaxed text-muted-foreground">Stelle eine Frage zu Kunden, eSIM-Status oder Datenverbrauch. Die Antwort erstellt eine KI aus den Daten deines Partnerkontos; sie kann nur lesen, nichts kaufen oder ändern. Prüfe wichtige Angaben unten in „Kunden & eSIMs“.</p>
    {demo && <p className="rounded-lg border border-highlight/40 bg-highlight/10 p-4 text-sm">Die Antworten beruhen auf Beispieldaten – keine echten Kunden oder eSIMs.</p>}

    {(turns.length > 0 || pending) && <ol className="space-y-4" aria-label="Fragen und Antworten">
      {turns.map((turn, index) => <li key={index} className="min-w-0 space-y-2">
        <p className="font-medium break-words">{turn.question}</p>
        <p className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap break-words">{turn.answer}</p>
      </li>)}
      {pending && <li className="min-w-0 space-y-2">
        <p className="font-medium break-words">{pending}</p>
        <p role="status" className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground"><Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden /> Kontodaten werden gelesen und die Antwort wird erstellt …</p>
      </li>}
    </ol>}

    {turns.length === 0 && !pending && <div className="flex flex-wrap gap-2" role="group" aria-label="Beispielfragen">
      {EXAMPLES.map((example) => <Button key={example} type="button" variant="outline" size="sm" className="h-auto min-h-9 py-2 text-left whitespace-normal" onClick={() => submit(example)}>{example}</Button>)}
    </div>}

    <form ref={formRef} className="space-y-2" onSubmit={(event) => { event.preventDefault(); submit(new FormData(event.currentTarget).get("frage")); }}>
      <Textarea name="frage" aria-label="Frage an den Assistenten" placeholder="z. B. Wie viel hat die eSIM 8900000000000000001 schon verbraucht?" rows={2} maxLength={500} required
        onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={request.isPending}><Send /> Frage stellen</Button>
        {problem && <p role="alert" className="min-w-0 text-sm text-destructive">{problem}</p>}
      </div>
    </form>
  </section>;
}
