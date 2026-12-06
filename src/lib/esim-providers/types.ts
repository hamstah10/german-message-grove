// Shared contract of the eSIM providers. Provider names appear only in the owner's area, never in the shop.
import type { EsimCustomer, EsimInfo, EsimOrder } from "@/lib/esim-account";
import type { ProviderPlan } from "@/lib/esim-rules";

export type ProviderId = "legacy" | "firsty";
export type EsimVariant = "sandbox" | "travel_ota";

export type ProviderRef = {
  provider: ProviderId;
  iccid?: string;
  profileReference?: string;
  esimReference?: string;
  esimVariant?: EsimVariant;
};

export type IssueArgs = { paymentId: string; planId: string; externalProfileId: string; variant?: EsimVariant };
export type IssueResult = { ref: ProviderRef; iccid: string; activationCode: string | null; warning?: string };

/** What the buyer's private link shows, read live; the activation code is never stored. */
export interface BuyerEsim {
  activationCode: string | null;
  status: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  dataPackageMb: number | null;
  dataUsedMb: number | null;
  dataLeftMb: number | null;
}

/** An order in a provider's account; only the second provider reports a variant. */
export type ProviderOrder = EsimOrder & { variant?: EsimVariant };

export interface EsimProvider {
  id: ProviderId;
  /** False while the provider's access is not connected; then only example data is returned and nothing can be issued. */
  configured(): boolean;
  listPlans(): Promise<{ plans: ProviderPlan[]; demo: boolean }>;
  issueEsim(args: IssueArgs): Promise<IssueResult>;
  findIssuedEsim(paymentId: string): Promise<ProviderRef | null>;
  getEsimInfo(ref: ProviderRef): Promise<EsimInfo>;
  readBuyerEsim(ref: ProviderRef): Promise<BuyerEsim>;
  listOrders(): Promise<{ orders: ProviderOrder[]; demo: boolean; truncated: boolean }>;
  readCustomer?(userId: string): Promise<{ customer: EsimCustomer; demo: boolean }>;
}

export class EsimProviderError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "EsimProviderError";
    this.status = status;
  }
}

/** Status used when a provider answers successfully but hands out no eSIM (for example out of stock). */
export const NO_ESIM_ISSUED_STATUS = 409;
