// Buyer-facing shop logic: catalogue, checkout start and the private number page. Server only.
import { createClient } from "@supabase/supabase-js";
import type Stripe from "stripe";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  ACCESS_TOKEN_PATTERN,
  CARD_PAYMENTS_ENABLED,
  paymentMethodAllowed,
  resolveLinkState,
  type LinkState,
} from "./sms-rules";
import { createRampexLink, isRampexConfigured } from "./rampex.server";
import { createStripeClient, getStripeErrorMessage, type StripeEnv } from "./stripe.server";
import {
  describeProviderError,
  getInventory,
  getNumberSms,
  TempNumberError,
} from "./temp-number.server";
import { generateAccessToken, hashAccessToken } from "./tokens.server";

export interface PublicOffer {
  id: string;
  countryCode: string;
  countryName: string;
  numberType: string;
  duration: string;
  priceCents: number;
  currency: string;
}

export type Availability = "available" | "unavailable" | "unknown";

// Only the columns visitors may see; purchase costs stay private.
const PUBLIC_OFFER_COLUMNS =
  "id, country_code, country_name, number_type, duration, price_cents, currency";

export function createPublicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    // Opaque sb_ keys aren't JWTs; send only apikey, not the default Authorization bearer.
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

type PublicOfferRow = {
  id: string;
  country_code: string;
  country_name: string;
  number_type: string;
  duration: string;
  price_cents: number;
  currency: string;
};

function toPublicOffer(row: PublicOfferRow): PublicOffer {
  return {
    id: row.id,
    countryCode: row.country_code,
    countryName: row.country_name,
    numberType: row.number_type,
    duration: row.duration,
    priceCents: row.price_cents,
    currency: row.currency,
  };
}

export async function fetchCatalog(): Promise<PublicOffer[]> {
  const { data, error } = await createPublicClient()
    .from("offers")
    .select(PUBLIC_OFFER_COLUMNS)
    .eq("active", true)
    .order("country_name")
    .order("price_cents");
  if (error) throw new Error(`Could not load offers: ${error.message}`);
  return (data ?? []).map(toPublicOffer);
}

export async function fetchOffer(offerId: string): Promise<PublicOffer | null> {
  const { data, error } = await createPublicClient()
    .from("offers")
    .select(PUBLIC_OFFER_COLUMNS)
    .eq("id", offerId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(`Could not load offer: ${error.message}`);
  return data ? toPublicOffer(data) : null;
}

async function checkAvailability(offer: PublicOffer): Promise<Availability> {
  try {
    const inventory = await getInventory({
      countryCode: offer.countryCode,
      duration: offer.duration,
      numberType: offer.numberType,
    });
    return inventory.available ? "available" : "unavailable";
  } catch (error) {
    // 422 means the provider no longer sells this combination.
    if (error instanceof TempNumberError && (error.status === 422 || error.status === 404)) {
      return "unavailable";
    }
    return "unknown";
  }
}

export async function fetchOfferWithAvailability(
  offerId: string,
): Promise<{
  offer: PublicOffer;
  availability: Availability;
  cardEnabled: boolean;
  rampexEnabled: boolean;
} | null> {
  const offer = await fetchOffer(offerId);
  if (!offer) return null;
  return {
    offer,
    availability: await checkAvailability(offer),
    cardEnabled: CARD_PAYMENTS_ENABLED,
    rampexEnabled: isRampexConfigured(),
  };
}

export type CheckoutStart =
  | { clientSecret: string }
  /** Rampex: the buyer pays on Rampex's page and keeps the private link to come back to. */
  | { paymentUrl: string; accessToken: string }
  | { error: string };

export async function startCheckout(input: {
  offerId: string;
  email: string;
  method: "card" | "rampex";
  environment: StripeEnv;
  origin: string;
}): Promise<CheckoutStart> {
  const offer = await fetchOffer(input.offerId);
  if (!offer) return { error: "Dieses Angebot ist nicht mehr verfügbar." };
  const viaRampex = input.method === "rampex";
  if (
    !paymentMethodAllowed(input.method, {
      card: CARD_PAYMENTS_ENABLED,
      rampex: isRampexConfigured(),
    })
  ) {
    return { error: "Diese Zahlungsart ist gerade nicht verfügbar." };
  }

  const availability = await checkAvailability(offer);
  if (availability === "unavailable") {
    return { error: "Für dieses Angebot ist gerade keine Nummer verfügbar." };
  }
  if (availability === "unknown") {
    return {
      error:
        "Die Verfügbarkeit konnte gerade nicht geprüft werden. Bitte versuche es gleich noch einmal.",
    };
  }

  const token = generateAccessToken();
  const { data: order, error: insertError } = await supabaseAdmin
    .from("orders")
    .insert({
      offer_id: offer.id,
      country_code: offer.countryCode,
      country_name: offer.countryName,
      number_type: offer.numberType,
      duration: offer.duration,
      duration_label: offer.duration,
      // The price comes from the stored offer, never from the browser.
      price_cents: offer.priceCents,
      currency: offer.currency,
      buyer_email: input.email,
      // Rampex has no test mode: every Rampex payment is real money.
      environment: viaRampex ? "live" : input.environment,
      payment_provider: viaRampex ? "rampex" : "stripe",
      access_token_hash: await hashAccessToken(token),
      terms_accepted_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (insertError || !order) {
    console.error("[checkout] could not create order", insertError);
    return { error: "Die Bestellung konnte nicht angelegt werden. Bitte versuche es erneut." };
  }

  if (viaRampex) {
    try {
      const link = await createRampexLink({
        orderId: order.id,
        amountCents: offer.priceCents,
        currency: offer.currency,
        email: input.email,
        description: `Virtuelle Nummer ${offer.countryName} (${offer.duration})`,
      });
      const { error: updateError } = await supabaseAdmin
        .from("orders")
        .update({ rampex_link_id: link.linkId, updated_at: new Date().toISOString() })
        .eq("id", order.id);
      if (updateError) throw new Error(`Could not store payment link: ${updateError.message}`);
      return { paymentUrl: link.redirectUrl, accessToken: token };
    } catch (error) {
      console.error("[checkout] could not start Rampex payment", order.id, error);
      await supabaseAdmin
        .from("orders")
        .update({ payment_status: "failed", updated_at: new Date().toISOString() })
        .eq("id", order.id);
      return { error: "Die Zahlung über Rampex konnte nicht gestartet werden. Bitte versuche es erneut." };
    }
  }

  try {
    const stripe = createStripeClient(input.environment);
    const products = await stripe.products.search({
      query: "metadata['lovable_external_id']:'virtual_number'",
      limit: 1,
    });
    const product = products.data[0];
    if (!product) throw new Error("Product virtual_number not found");

    const description = `Virtuelle Nummer ${offer.countryName} (${offer.duration})`;
    // managed_payments is part of the pinned API version but missing from the SDK's param type.
    const params = {
      line_items: [
        {
          price_data: {
            currency: offer.currency,
            product: product.id,
            unit_amount: offer.priceCents,
            tax_behavior: "inclusive",
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      ui_mode: "embedded_page",
      locale: "de",
      return_url: `${input.origin}/n/${token}`,
      customer_email: input.email,
      payment_intent_data: { description },
      managed_payments: { enabled: true },
      metadata: { order_id: order.id, managed_payments: "true" },
    } as Stripe.Checkout.SessionCreateParams;
    const session = await stripe.checkout.sessions.create(params);
    if (!session.client_secret) throw new Error("Stripe did not return a client secret");

    const { error: updateError } = await supabaseAdmin
      .from("orders")
      .update({ stripe_session_id: session.id, updated_at: new Date().toISOString() })
      .eq("id", order.id);
    if (updateError) throw new Error(`Could not store checkout session: ${updateError.message}`);

    return { clientSecret: session.client_secret };
  } catch (error) {
    console.error("[checkout] could not start payment", order.id, error);
    await supabaseAdmin
      .from("orders")
      .update({ payment_status: "failed", updated_at: new Date().toISOString() })
      .eq("id", order.id);
    return { error: getStripeErrorMessage(error) };
  }
}

export interface SmsView {
  id: number;
  from: string;
  body: string;
  receivedAt: string;
}

export interface PrivateNumberView {
  state: LinkState | "not_found";
  countryName: string | null;
  numberType: string | null;
  duration: string | null;
  phoneNumber: string | null;
  expiresAt: string | null;
  messages: SmsView[];
  /** False when the inbox could not be read right now. */
  inboxAvailable: boolean;
  retryAfterSeconds: number | null;
  checkedAt: string;
}

const EMPTY_VIEW: Omit<PrivateNumberView, "state" | "checkedAt"> = {
  countryName: null,
  numberType: null,
  duration: null,
  phoneNumber: null,
  expiresAt: null,
  messages: [],
  inboxAvailable: true,
  retryAfterSeconds: null,
};

/** The token is the buyer's only credential: it is looked up by hash and never stored in plain text. */
export async function fetchPrivateNumber(token: string): Promise<PrivateNumberView> {
  const checkedAt = new Date().toISOString();
  if (!ACCESS_TOKEN_PATTERN.test(token)) return { ...EMPTY_VIEW, state: "not_found", checkedAt };

  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select(
      "country_name, number_type, duration, payment_status, fulfillment_status, access_revoked_at, number_expires_at, phone_number, provider_number_id",
    )
    .eq("access_token_hash", await hashAccessToken(token))
    .maybeSingle();
  if (error) throw new Error(`Could not load order: ${error.message}`);
  if (!order) return { ...EMPTY_VIEW, state: "not_found", checkedAt };

  const state = resolveLinkState(order, new Date());
  if (state === "revoked") return { ...EMPTY_VIEW, state, checkedAt };

  const base: PrivateNumberView = {
    ...EMPTY_VIEW,
    state,
    countryName: order.country_name,
    numberType: order.number_type,
    duration: order.duration,
    checkedAt,
  };
  if ((state !== "ready" && state !== "expired") || order.provider_number_id == null) return base;

  const view: PrivateNumberView = {
    ...base,
    phoneNumber: order.phone_number,
    expiresAt: order.number_expires_at,
  };
  if (state === "expired") return view;

  try {
    const { number, messages } = await getNumberSms(order.provider_number_id);
    return {
      ...view,
      state:
        number.status === "active"
          ? "ready"
          : number.status === "expired"
            ? "expired"
            : "cancelled",
      expiresAt: number.expire_date ?? view.expiresAt,
      messages: messages.map((message) => ({
        id: message.id,
        from: String(message.from ?? ""),
        body: String(message.body ?? ""),
        receivedAt: message.received_at,
      })),
    };
  } catch (providerError) {
    console.error("[private-number] inbox unavailable", describeProviderError(providerError));
    return {
      ...view,
      inboxAvailable: false,
      retryAfterSeconds:
        providerError instanceof TempNumberError ? providerError.retryAfterSeconds : null,
    };
  }
}
