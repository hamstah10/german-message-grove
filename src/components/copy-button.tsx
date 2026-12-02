import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";

interface CopyButtonProps extends Omit<ButtonProps, "onClick" | "value"> {
  /** Text to copy, or a function read at click time (for the current page address). */
  value: string | (() => string);
  label: string;
}

export function CopyButton({ value, label, children, ...props }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(typeof value === "function" ? value() : value);
      setCopied(true);
      toast.success("Kopiert");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Kopieren nicht möglich – bitte manuell markieren.");
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleCopy} {...props}>
      {copied ? <Check /> : <Copy />}
      {children ?? label}
    </Button>
  );
}
