import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import {
  fetchCatalog,
  fetchOfferWithAvailability,
  fetchPrivateNumber,
  startCheckout,
} from "./shop.server";

export const getCatalog = createServerFn({ method: "GET" }).handler(async () => fetchCatalog());

export const getOffer = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ offerId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => fetchOfferWithAvailability(data.offerId));

const checkoutSchema = z.object({
  offerId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email().max(255),
  // The buyer must accept the usage rules before a payment can start.
  acceptedRules: z.literal(true),
  method: z.enum(["card", "rampex"]),
  environment: z.enum(["sandbox", "live"]),
});

export const createOrderCheckout = createServerFn({ method: "POST" })
  .inputValidator((data) => checkoutSchema.parse(data))
  .handler(async ({ data }) => {
    const request = getRequest();
    const origin = request.headers.get("origin") ?? new URL(request.url).origin;
    return startCheckout({
      offerId: data.offerId,
      email: data.email,
      method: data.method,
      environment: data.environment,
      origin,
    });
  });

export const getPrivateNumber = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ token: z.string().min(1).max(100) }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return fetchPrivateNumber(data.token);
  });
