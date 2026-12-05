import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

/** Illustration of a received code. The digits are an example, never a real SMS. */
export function SmsCodeExample({ children }: { children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Beispiel eines SMS-Codes">
      <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 font-bold"><BrandMark className="size-7" /> smsFUX</span><span className="text-xs text-muted-foreground">Beispiel</span></div>
      <p className="mt-5 flex items-center gap-2 text-sm font-semibold"><Inbox className="size-4 text-primary" aria-hidden="true" /> Privater SMS-Posteingang</p>
      <p className="mt-4 text-xs text-muted-foreground">SMS-Bestätigung</p>
      <p className="mt-1 text-sm">Dein einmaliger Code lautet</p>
      <p className="mt-3 font-mono text-3xl font-bold text-primary">482 913</p>
      {children}
    </div>
  );
}
