// Dispatcher for the eSIM providers: every caller names the provider (or a provider reference) and is
// routed to its module in `esim-providers/`. No provider logic lives here. Server only.
import type { EsimCustomer, EsimInfo } from "@/lib/esim-account";
import type { ProviderPlan } from "@/lib/esim-rules";

import { firstyProvider } from "./esim-providers/firsty.server";
import { legacyProvider, readLegacyDetails } from "./esim-providers/legacy.server";
import type { BuyerEsim, EsimProvider, IssueArgs, IssueResult, ProviderId, ProviderOrder, ProviderRef } from "./esim-providers/types";

export { EsimProviderError, NO_ESIM_ISSUED_STATUS } from "./esim-providers/types";

export function getProvider(id: ProviderId): EsimProvider {
  return id === "firsty" ? firstyProvider : legacyProvider;
}

export function esimProviderConfigured(provider: ProviderId = "legacy"): boolean {
  return getProvider(provider).configured();
}

export function listProviderPlans(provider: ProviderId = "legacy"): Promise<{ plans: ProviderPlan[]; demo: boolean }> {
  return getProvider(provider).listPlans();
}

/** Charges the provider's balance: call only for a confirmed, paid order or the owner's confirmed order. */
export function issueEsim(provider: ProviderId, args: IssueArgs): Promise<IssueResult> {
  return getProvider(provider).issueEsim(args);
}

export function findIssuedEsim(provider: ProviderId, paymentId: string): Promise<ProviderRef | null> {
  return getProvider(provider).findIssuedEsim(paymentId);
}

export function getEsimInfo(ref: ProviderRef): Promise<EsimInfo> {
  return getProvider(ref.provider).getEsimInfo(ref);
}

export function readBuyerEsim(ref: ProviderRef): Promise<BuyerEsim> {
  return getProvider(ref.provider).readBuyerEsim(ref);
}

export function listEsimOrders(provider: ProviderId = "legacy"): Promise<{ orders: ProviderOrder[]; demo: boolean; truncated: boolean }> {
  return getProvider(provider).listOrders();
}

export async function readEsimCustomer(userId: string, provider: ProviderId = "legacy"): Promise<{ customer: EsimCustomer; demo: boolean }> {
  const read = getProvider(provider).readCustomer;
  if (!read) throw new Error(`Provider ${provider} has no customer lookup`);
  return read(userId);
}

/** Support lookup by ICCID at the legacy partner (the only provider that addresses an eSIM by ICCID alone). */
export function readEsimDetails(iccid: string): Promise<{ esim: EsimInfo; demo: boolean }> {
  return readLegacyDetails(iccid);
}
