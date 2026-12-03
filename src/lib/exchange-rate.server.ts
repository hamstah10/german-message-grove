// Daily USD -> EUR reference rate (European Central Bank, via frankfurter.dev). Display only.
import { isPlausibleUsdRate } from "./sms-rules";

/** How many euros one dollar is worth today, or null when the rate cannot be read. */
export async function loadUsdToEurRate(): Promise<number | null> {
  try {
    const response = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR", {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      console.error(`[exchange-rate] request failed [${response.status}]`);
      return null;
    }
    const body = (await response.json()) as { rates?: { EUR?: unknown } };
    const rate = body.rates?.EUR;
    return typeof rate === "number" && isPlausibleUsdRate(rate) ? rate : null;
  } catch (error) {
    console.error("[exchange-rate] could not load the rate", error);
    return null;
  }
}
