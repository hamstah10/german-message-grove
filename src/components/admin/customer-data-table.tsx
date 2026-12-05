import { useMemo, useState } from "react";
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Eye, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatEsimDate, type OwnCustomer } from "@/lib/esim-account";
import { formatMoney } from "@/lib/sms-rules";

const wishes = (customer: OwnCustomer) => customer.orders.length + customer.esims.filter((item) => item.request).length + customer.numbers.filter((item) => item.request).length;

export function CustomerDataTable({ customers, onOpen, onRemove }: { customers: OwnCustomer[]; onOpen: (id: string) => void; onRemove: (customer: OwnCustomer) => void }) {
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [filter, setFilter] = useState("all");
  const data = useMemo(() => filter === "wishes" ? customers.filter((customer) => wishes(customer) > 0) : customers, [customers, filter]);
  const columns = useMemo<ColumnDef<OwnCustomer>[]>(() => [
    { accessorKey: "name", header: "Kunde", cell: ({ row }) => <Button variant="link" className="h-auto max-w-full justify-start whitespace-normal p-0 text-left font-semibold" onClick={() => onOpen(row.original.id)}>{row.original.name}</Button> },
    { accessorKey: "email", header: "E-Mail", cell: ({ row }) => <span className="break-all">{row.original.email ?? "–"}</span> },
    { accessorKey: "creditCents", header: "Guthaben", enableGlobalFilter: false, cell: ({ row }) => <span className="font-semibold text-primary">{formatMoney(row.original.creditCents, "eur")}</span> },
    { id: "topups", accessorFn: (customer) => customer.topups.length, header: "Aufladungen", enableGlobalFilter: false, cell: ({ row }) => <span className={row.original.topups.length > 0 ? "rounded-md bg-highlight/10 px-2 py-1 font-semibold text-foreground" : "text-muted-foreground"}>{row.original.topups.length}</span> },
    { id: "esims", accessorFn: (customer) => customer.esims.length, header: "eSIMs", enableGlobalFilter: false },
    { id: "numbers", accessorFn: (customer) => customer.numbers.length, header: "SMS Nummern", enableGlobalFilter: false },
    { id: "wishes", accessorFn: wishes, header: "Offene Wünsche", enableGlobalFilter: false, cell: ({ row }) => <span className={wishes(row.original) > 0 ? "rounded-md bg-highlight/10 px-2 py-1 font-semibold text-foreground" : "text-muted-foreground"}>{wishes(row.original)}</span> },
    { id: "link", accessorFn: (customer) => customer.hasLink ? "Aktiv" : "Kein Link", header: "Profilzugang", cell: ({ row }) => <span className={row.original.hasLink ? "text-primary" : "text-muted-foreground"}>{row.original.hasLink ? "Aktiv" : "Kein Link"}</span> },
    { accessorKey: "createdAt", header: "Angelegt", enableGlobalFilter: false, cell: ({ row }) => formatEsimDate(row.original.createdAt) },
    { id: "actions", header: "Aktionen", enableSorting: false, cell: ({ row }) => <div className="flex gap-1"><Button variant="outline" size="icon" title="Kundendetails öffnen" aria-label={`Kunde ${row.original.name} öffnen`} onClick={() => onOpen(row.original.id)}><Eye /></Button><Button variant="ghost" size="icon" title="Kunde löschen" aria-label={`Kunde ${row.original.name} löschen`} onClick={() => onRemove(row.original)}><Trash2 /></Button></div> },
  ], [onOpen, onRemove]);
  const table = useReactTable({ data, columns, state: { sorting, globalFilter: search }, onSortingChange: setSorting, onGlobalFilterChange: setSearch, globalFilterFn: (row, _columnId, value: string) => {
    const customer = row.original;
    return [customer.name, customer.email, customer.note, ...customer.esims.map((item) => item.iccid), ...customer.numbers.map((item) => item.phoneNumber)].filter(Boolean).join(" ").toLocaleLowerCase("de-DE").includes(value.trim().toLocaleLowerCase("de-DE"));
  }, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  const count = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = table.getState().pagination;
  const activeSort = sorting[0];

  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-0 flex-1 basis-64"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" /><Input aria-label="Kunden durchsuchen" placeholder="Kunden durchsuchen …" value={search} onChange={(event) => { setSearch(event.target.value); table.setPageIndex(0); }} className="pl-9" /></div>
      <Select value={filter} onValueChange={(value) => { setFilter(value); table.setPageIndex(0); }}><SelectTrigger className="w-full sm:w-48" aria-label="Kunden filtern"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Alle Kunden</SelectItem><SelectItem value="wishes">Offene Wünsche</SelectItem></SelectContent></Select>
      <Select value={`${activeSort?.id ?? "name"}:${activeSort?.desc ? "desc" : "asc"}`} onValueChange={(value) => { const [id, direction] = value.split(":"); if (id) setSorting([{ id, desc: direction === "desc" }]); }}><SelectTrigger className="w-full sm:w-48" aria-label="Kunden sortieren"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="name:asc">Name: A–Z</SelectItem><SelectItem value="name:desc">Name: Z–A</SelectItem><SelectItem value="createdAt:desc">Neueste zuerst</SelectItem><SelectItem value="createdAt:asc">Älteste zuerst</SelectItem><SelectItem value="wishes:desc">Wünsche: absteigend</SelectItem>{activeSort && !["name", "createdAt", "wishes"].includes(activeSort.id) && <SelectItem value={`${activeSort.id}:${activeSort.desc ? "desc" : "asc"}`}>{String(table.getColumn(activeSort.id)?.columnDef.header)} {activeSort.desc ? "↓" : "↑"}</SelectItem>}{activeSort?.id === "wishes" && !activeSort.desc && <SelectItem value="wishes:asc">Wünsche: aufsteigend</SelectItem>}</SelectContent></Select>
    </div>
    {count > 0 ? <div className="stack-table-wrap rounded-lg border border-border bg-card p-3 sm:p-4"><table className="stack-table w-full table-fixed text-sm" aria-label="Kundenliste"><thead className="border-b border-border bg-muted/40"><tr>{table.getHeaderGroups()[0]?.headers.map((header) => <th key={header.id} scope="col" aria-sort={header.column.getIsSorted() === "asc" ? "ascending" : header.column.getIsSorted() === "desc" ? "descending" : "none"} className="px-2 py-3 text-left font-semibold">{header.column.getCanSort() ? <Button variant="ghost" size="sm" className="h-auto w-full justify-start whitespace-normal px-0 text-left" onClick={header.column.getToggleSortingHandler()}>{String(header.column.columnDef.header)}{header.column.getIsSorted() === "asc" ? <ArrowUp className="size-3 shrink-0" /> : header.column.getIsSorted() === "desc" ? <ArrowDown className="size-3 shrink-0" /> : <ArrowUpDown className="size-3 shrink-0 text-muted-foreground" />}</Button> : String(header.column.columnDef.header)}</th>)}</tr></thead><tbody>{table.getRowModel().rows.map((row) => <tr key={row.original.id} className="border-b border-border last:border-b-0 hover:bg-muted/30">{row.getVisibleCells().map((cell) => <td key={cell.id} data-label={cell.column.id === "wishes" ? "Wünsche" : String(cell.column.columnDef.header)} className={`break-words px-2 py-4 align-middle ${cell.column.id === "actions" ? "stack-actions" : ""}`}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></table></div> : <p role="status" className="border-y border-border py-10 text-center text-sm text-muted-foreground">{customers.length === 0 ? "Noch keine Kunden angelegt." : "Keine passenden Kunden gefunden."}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p role="status" className="text-muted-foreground">{count ? `${pageIndex * pageSize + 1}–${Math.min((pageIndex + 1) * pageSize, count)} von ${count} Kunden` : "0 Kunden"}</p>
      <div className="flex flex-wrap items-center gap-3"><Select value={String(pageSize)} onValueChange={(value) => table.setPageSize(Number(value))}><SelectTrigger className="w-36" aria-label="Kunden pro Seite"><SelectValue /></SelectTrigger><SelectContent>{[10, 25, 50].map((size) => <SelectItem key={size} value={String(size)}>{size} pro Seite</SelectItem>)}</SelectContent></Select><span>Seite {count ? pageIndex + 1 : 1} / {Math.max(1, table.getPageCount())}</span><div className="flex gap-1"><Button variant="outline" size="icon" aria-label="Vorherige Kundenseite" title="Vorherige Seite" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><ChevronLeft /></Button><Button variant="outline" size="icon" aria-label="Nächste Kundenseite" title="Nächste Seite" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}><ChevronRight /></Button></div></div>
    </div>
  </div>;
}