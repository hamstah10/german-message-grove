import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

/** A verification code that copies itself when clicked. */
export function CodeChip({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Code ${code} kopieren`}
      onClick={() => {
        navigator.clipboard.writeText(code).then(
          () => {
            setCopied(true);
            toast.success("Code kopiert");
            window.setTimeout(() => setCopied(false), 2000);
          },
          () => toast.error("Kopieren nicht möglich – bitte manuell markieren."),
        );
      }}
      className="inline-flex shrink-0 items-center gap-2 rounded-md border border-primary/20 bg-accent px-2.5 py-1 font-mono text-sm font-medium text-primary transition-colors hover:border-primary/50"
    >
      {code}
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}
