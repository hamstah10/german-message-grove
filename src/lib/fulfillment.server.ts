// Buys the number for a paid order. Server only; callers have verified a payment webhook or an admin.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { mayAutoProvision } from "./sms-rules";
import { buyNumber, describeProviderError, TempNumberError } from "./temp-number.server";

interface OrderRow {
  id: string;
  country_code: string;
  duration: string;
  number_type: string;
  environment: string;
  idempotency_key: string;
}

const ORDER_COLUMNS = "id, country_code, duration, number_type, environment, idempotency_key";
const STALE_PROVISIONING_MS = 2 * 60 * 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function markNeedsReview(
  orderId: string,
  input: { code: string; message: string; rotateKey: boolean },
) {
  const { error } = await supabaseAdmin
    .from("orders")
    .update({
      fulfillment_status: "needs_review",
      error_code: input.code,
      error_message: input.message,
      // A clear refusal charged nothing, so the next attempt is a new action with a new key.
      // After an unknown outcome the key stays: repeating it can never charge twice.
      ...(input.rotateKey ? { idempotency_key: crypto.randomUUID() } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);
  if (error) console.error("[fulfillment] could not mark order for review", orderId, error);
}

async function provision(order: OrderRow): Promise<void> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { number, charged } = await buyNumber({
        countryCode: order.country_code,
        duration: order.duration,
        numberType: order.number_type,
        idempotencyKey: order.idempotency_key,
      });
      const { error } = await supabaseAdmin
        .from("orders")
        .update({
          fulfillment_status: "ready",
          provider_number_id: number.id,
          phone_number: number.phone_number,
          purchased_at: number.purchase_date,
          number_expires_at: number.expire_date,
          charged_usd: charged,
          error_code: null,
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.id);
      if (error) {
        // The number exists; repeating with the same key returns it again without a second charge.
        console.error("[fulfillment] number bought but order not saved", order.id, error);
        await markNeedsReview(order.id, {
          code: "save_failed",
          message:
            "Nummer gekauft, aber nicht gespeichert. Erneut bereitstellen holt sie ohne Zusatzkosten.",
          rotateKey: false,
        });
      }
      return;
    } catch (error) {
      lastError = error;
      if (error instanceof TempNumberError && error.definitive) {
        await markNeedsReview(order.id, {
          code: error.code ?? `http_${error.status}`,
          message: describeProviderError(error),
          rotateKey: true,
        });
        return;
      }
      const wait =
        error instanceof TempNumberError && error.retryAfterSeconds
          ? error.retryAfterSeconds * 1000
          : 2_000;
      if (attempt === 0 && wait <= 5_000) {
        await sleep(wait);
        continue;
      }
      break;
    }
  }
  console.error("[fulfillment] unknown outcome", order.id, lastError);
  await markNeedsReview(order.id, {
    code: "unknown_outcome",
    message: `${describeProviderError(lastError)} Ergebnis unklar – erneut bereitstellen ist ohne Doppelbelastung möglich.`,
    rotateKey: false,
  });
}

/** Called after a verified payment. Only one caller wins the claim, so repeated webhooks buy nothing twice. */
export async function fulfillPaidOrder(orderId: string): Promise<void> {
  const { data: claimed, error } = await supabaseAdmin
    .from("orders")
    .update({ fulfillment_status: "provisioning", updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("payment_status", "paid")
    .eq("fulfillment_status", "none")
    .select(ORDER_COLUMNS);
  if (error) throw new Error(`Could not claim order ${orderId}: ${error.message}`);
  const order = claimed?.[0];
  if (!order) return;

  if (!mayAutoProvision(order.environment)) {
    await markNeedsReview(order.id, {
      code: "test_payment",
      message: "Testzahlung: Es wurde keine echte Nummer gekauft.",
      rotateKey: false,
    });
    return;
  }
  await provision(order);
}

/** Owner-triggered retry for a paid order that is waiting for review or got stuck mid-purchase. */
export async function retryPaidOrder(orderId: string): Promise<"started" | "not_eligible"> {
  const now = new Date().toISOString();
  const { data: fromReview, error: reviewError } = await supabaseAdmin
    .from("orders")
    .update({ fulfillment_status: "provisioning", updated_at: now })
    .eq("id", orderId)
    .eq("payment_status", "paid")
    .eq("fulfillment_status", "needs_review")
    .select(ORDER_COLUMNS);
  if (reviewError) throw new Error(`Could not claim order ${orderId}: ${reviewError.message}`);
  let order = fromReview?.[0];

  if (!order) {
    const staleBefore = new Date(Date.now() - STALE_PROVISIONING_MS).toISOString();
    const { data: fromStale, error: staleError } = await supabaseAdmin
      .from("orders")
      .update({ fulfillment_status: "provisioning", updated_at: now })
      .eq("id", orderId)
      .eq("payment_status", "paid")
      .eq("fulfillment_status", "provisioning")
      .lt("updated_at", staleBefore)
      .select(ORDER_COLUMNS);
    if (staleError) throw new Error(`Could not claim order ${orderId}: ${staleError.message}`);
    order = fromStale?.[0];
  }

  if (!order) return "not_eligible";
  await provision(order);
  return "started";
}
