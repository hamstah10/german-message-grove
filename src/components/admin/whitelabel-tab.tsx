import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Mail, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { getWhitelabelInquiriesFn } from "@/lib/secrets.functions";

export function WhitelabelTab() {
  const load = useServerFn(getWhitelabelInquiriesFn);
  const inquiries = useQuery({ queryKey: ["admin", "whitelabel-inquiries"], queryFn: () => load() });

  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-labelledby="whitelabel-inquiries-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 id="whitelabel-inquiries-heading" className="text-2xl font-bold sm:text-3xl">Whitelabel-Anfragen</h1>
          <p className="mt-1 text-sm text-ink-soft">Anfragen zur Secrets-Lösung mit eigener Domain, neueste zuerst.</p>
        </div>
        <Button variant="outline" size="sm" disabled={inquiries.isFetching} onClick={() => void inquiries.refetch()}>
          <RefreshCw className={inquiries.isFetching ? "animate-spin" : undefined} /> Aktualisieren
        </Button>
      </div>

      {inquiries.isLoading && <div className="flex justify-center py-12"><Loader2 className="size-6 animate-spin text-ink-soft" /></div>}
      {inquiries.isError && <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive">Die Anfragen konnten nicht geladen werden. Bitte versuche es erneut.</p>}
      {inquiries.data?.length === 0 && <p role="status" className="py-12 text-center text-sm text-muted-foreground">Noch keine Whitelabel-Anfrage eingegangen.</p>}
      {inquiries.data && inquiries.data.length > 0 && (
        <div className="stack-table-wrap mt-5 overflow-x-auto">
          <Table className="stack-table" aria-label="Whitelabel-Anfragen">
            <TableHeader>
              <TableRow><TableHead>Eingegangen</TableHead><TableHead>Kontakt</TableHead><TableHead>Wunschdomain</TableHead><TableHead>Anliegen</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {inquiries.data.map((inquiry) => (
                <TableRow key={inquiry.id}>
                  <TableCell data-label="Eingegangen" className="whitespace-nowrap">{formatDateTime(inquiry.createdAt)}</TableCell>
                  <TableCell data-label="Kontakt">
                    <p className="font-semibold">{inquiry.name}</p>
                    {inquiry.company && <p className="mt-0.5 text-sm text-ink-soft">{inquiry.company}</p>}
                    <a href={`mailto:${inquiry.email}`} className="mt-1 inline-flex max-w-full items-center gap-1.5 break-all text-sm text-primary underline-offset-4 hover:underline"><Mail className="size-3.5 shrink-0" />{inquiry.email}</a>
                  </TableCell>
                  <TableCell data-label="Wunschdomain" className="break-all font-mono text-sm">{inquiry.domain}</TableCell>
                  <TableCell data-label="Anliegen" className="min-w-64 max-w-xl whitespace-pre-wrap break-words text-sm leading-relaxed">{inquiry.message ?? "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
