import type { ReactNode } from "react";

import { OPERATOR } from "@/lib/legal";

export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold wrap-break-word sm:text-4xl">{title}</h1>
      {intro && <p className="mt-3 text-lg text-ink-soft">{intro}</p>}
      <div className="mt-8 space-y-8">{children}</div>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-2 space-y-3 text-ink-soft [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
    </section>
  );
}

function Missing({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-sm bg-destructive/10 px-1.5 py-0.5 text-sm font-medium text-destructive">
      {children}
    </span>
  );
}

/** Name, postal address and e-mail of the operator; missing parts are marked visibly. */
export function OperatorAddress() {
  return (
    <address className="not-italic leading-relaxed text-foreground">
      {OPERATOR.name}
      <br />
      {OPERATOR.street ?? <Missing>Straße und Hausnummer noch offen</Missing>}
      <br />
      {OPERATOR.city ?? <Missing>PLZ und Ort noch offen</Missing>}
      <br />
      Deutschland
    </address>
  );
}

export function OperatorEmail() {
  if (!OPERATOR.email) return <Missing>E-Mail-Adresse noch offen</Missing>;
  return <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;
}
