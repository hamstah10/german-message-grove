import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getNumberInboxFn } from "@/lib/admin.functions";
import type { AdminNumber, AdminSms } from "@/lib/admin.server";
import { INBOX_POLL_MS } from "@/lib/sms-rules";

/** Inboxes are read live from the provider, so only this many numbers are checked at once. */
export const MAX_INBOX_NUMBERS = 8;

export interface InboxMessage extends AdminSms {
  numberId: number;
  phoneNumber: string;
  countryCode: string | null;
}

/** Active numbers first, then the most recently bought. */
export function inboxNumbers(numbers: AdminNumber[]): AdminNumber[] {
  return [...numbers]
    .sort(
      (a, b) =>
        Number(b.status === "active") - Number(a.status === "active") ||
        b.purchasedAt.localeCompare(a.purchasedAt),
    )
    .slice(0, MAX_INBOX_NUMBERS);
}

/** All SMS of the given numbers, newest first. `live` keeps checking while the inbox is open. */
export function useInboxes(numbers: AdminNumber[], options: { live?: boolean } = {}) {
  const load = useServerFn(getNumberInboxFn);
  const results = useQueries({
    queries: numbers.map((number) => ({
      queryKey: ["admin", "inbox", number.id],
      queryFn: () => load({ data: { numberId: number.id } }),
      staleTime: INBOX_POLL_MS,
      ...(options.live && number.status === "active" ? { refetchInterval: INBOX_POLL_MS } : {}),
    })),
  });

  const messages: InboxMessage[] = [];
  const errors: string[] = [];
  results.forEach((result, index) => {
    const number = numbers[index];
    if (!number) return;
    if (result.isError) errors.push(`${number.phoneNumber}: Posteingang nicht erreichbar.`);
    if (!result.data) return;
    if (!result.data.ok) {
      errors.push(`${number.phoneNumber}: ${result.data.error}`);
      return;
    }
    for (const message of result.data.messages) {
      messages.push({
        ...message,
        numberId: number.id,
        phoneNumber: number.phoneNumber,
        countryCode: number.countryCode,
      });
    }
  });
  messages.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));

  return {
    messages,
    errors,
    loading: results.some((result) => result.isLoading),
    fetching: results.some((result) => result.isFetching),
  };
}
