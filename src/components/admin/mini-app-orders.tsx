import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { getMiniAppOrdersFn } from "@/lib/mini-app-services.functions";
import { formatMoney } from "@/lib/sms-rules";

/** Orders customers placed in the Telegram Mini App, newest first. The Mini App stores them; this page only reads. */
export function MiniAppOrdersTab() {
  const load = useServerFn(getMiniAppOrdersFn);
  const orders = useQuery({
    queryKey: ["admin", "mini-app-orders"],
    queryFn: () => load(),
    refetchInterval: 30_000,
  });

  return (
    <section
      className="rounded-lg border border-border bg-card p-4 sm:p-5"
      aria-labelledby="mini-app-orders-heading"
    >
      <h1 id="mini-app-orders-heading" className="text-2xl font-bold sm:text-3xl">
        Aufträge
      </h1>
      <p className="mt-1 text-sm text-ink-soft">
        Was Kunden in der Telegram-Mini-App bestellt haben, neueste zuerst.
      </p>

      {orders.isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="size-6 animate-spin text-ink-soft" />
        </div>
      )}
      {orders.isError && (
        <p role="alert" className="mt-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Die Aufträge konnten nicht von der Mini-App geladen werden. Bitte versuche es erneut.
        </p>
      )}
      {orders.data?.length === 0 && (
        <p role="status" className="py-12 text-center text-sm text-muted-foreground">
          Noch keine Aufträge.
        </p>
      )}
      {orders.data && orders.data.length > 0 && (
        <div className="stack-table-wrap mt-5 overflow-x-auto">
          <Table className="stack-table" aria-label="Aufträge aus der Mini-App">
            <TableHeader>
              <TableRow>
                <TableHead>Auftrag</TableHead>
                <TableHead>Kunde</TableHead>
                <TableHead>Leistung</TableHead>
                <TableHead>Preis</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.data.map((order) => (
                <TableRow key={order.id}>
                  <TableCell data-label="Auftrag" className="whitespace-nowrap">
                    <p className="font-semibold">#{order.id}</p>
                    <p className="text-sm text-ink-soft">{formatDateTime(order.createdAt)}</p>
                  </TableCell>
                  <TableCell data-label="Kunde">
                    <p>{order.customerName || "–"}</p>
                    <p className="text-sm text-ink-soft">
                      {[order.customerId, order.username && `@${order.username}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </TableCell>
                  <TableCell data-label="Leistung">
                    <p className="font-semibold">{order.subject}</p>
                    {order.items.length > 0 && (
                      <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                        {order.items.map((item, index) => (
                          <li key={index}>
                            {item.label}
                            {item.ref && (
                              <span className="block break-all text-xs text-muted-foreground">
                                {item.ref}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {order.details && (
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">
                        {order.details}
                      </p>
                    )}
                  </TableCell>
                  <TableCell data-label="Preis" className="whitespace-nowrap">
                    {order.price === null ? "auf Anfrage" : formatMoney(order.price, "eur")}
                  </TableCell>
                  <TableCell data-label="Status">
                    <span className="inline-flex whitespace-nowrap rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium">
                      {order.status}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
