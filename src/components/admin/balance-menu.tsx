import { ExternalLink, Wallet } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ProviderBalance } from "@/lib/admin.server";
import { formatProviderEur, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Below this many dollars a balance is marked as running low. */
export const LOW_BALANCE_USD = 5;

export function isLow(balance: ProviderBalance): boolean {
  return balance.amountUsd != null && balance.amountUsd < LOW_BALANCE_USD;
}

/** Header chip with every supplier balance; opens a list with top-up links. */
export function BalanceMenu({
  balances,
  usdToEur,
}: {
  balances: ProviderBalance[];
  usdToEur: number | null;
}) {
  const readable = balances.filter((balance) => balance.amountUsd != null);
  const low = balances.some(isLow);
  if (balances.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Guthaben bei Anbietern"
          className={cn(
            "inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-sm font-semibold hover:bg-secondary sm:px-3",
            low ? "border-warning/50 bg-warning-soft" : "border-border",
          )}
        >
          <Wallet className={cn("size-4", low ? "text-warning" : "text-primary")} />
          {readable.map((balance, index) => (
            <span key={balance.key} className={cn(index > 0 && "hidden sm:inline")}>
              <span className="mr-1 text-xs font-medium text-muted-foreground">
                {balance.product}
              </span>
              {formatProviderEur(balance.amountUsd ?? 0, usdToEur)}
            </span>
          ))}
          {readable.length === 0 && "Guthaben"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b border-border px-4 py-3 text-sm font-semibold">
          Guthaben bei Anbietern
        </p>
        <ul className="divide-y divide-border">
          {balances.map((balance) => (
            <BalanceRow key={balance.key} balance={balance} usdToEur={usdToEur} />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function BalanceRow({
  balance,
  usdToEur,
}: {
  balance: ProviderBalance;
  usdToEur: number | null;
}) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{balance.label}</p>
        <p className="text-xs text-muted-foreground">{balance.product}</p>
        {balance.error && <p className="mt-1 text-xs text-destructive">{balance.error}</p>}
        {!balance.error && balance.note && (
          <p className="mt-1 text-xs text-muted-foreground">{balance.note}</p>
        )}
        {balance.topUpUrl && (
          <a
            href={balance.topUpUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Aufladen <ExternalLink className="size-3" />
          </a>
        )}
      </div>
      {balance.amountUsd != null && (
        <div className="shrink-0 text-right">
          <p
            className={cn("font-display text-lg font-extrabold", isLow(balance) && "text-warning")}
          >
            {formatProviderEur(balance.amountUsd, usdToEur)}
          </p>
          {usdToEur != null && (
            <p className="text-xs text-muted-foreground">{formatUsd(balance.amountUsd)}</p>
          )}
        </div>
      )}
    </li>
  );
}
