import { createServerFn } from "@tanstack/react-start";

import { parseProviderPlan, toPublicPlan, type EsimPlan } from "@/lib/esim-rules";
import { listProviderPlans } from "@/lib/esim-provider.server";

export interface EsimCatalogue {
  plans: EsimPlan[];
  /** True while the list is example data because no provider access is connected yet. */
  demo: boolean;
  unavailable: boolean;
}

/** Public eSIM catalogue: sale prices only, the purchase cost never leaves the server. */
export const getEsimCatalogue = createServerFn({ method: "GET" }).handler(async (): Promise<EsimCatalogue> => {
  try {
    const { plans, demo } = await listProviderPlans();
    return {
      plans: plans.flatMap((plan) => {
        const parsed = parseProviderPlan(plan);
        return parsed ? [toPublicPlan(parsed)] : [];
      }),
      demo,
      unavailable: false,
    };
  } catch (error) {
    console.error("[esim] catalogue unavailable", error);
    return { plans: [], demo: false, unavailable: true };
  }
});
