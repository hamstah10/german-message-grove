import { queryOptions } from "@tanstack/react-query";

import { getCatalog, getOffer, getPrivateNumber } from "./shop.functions";

export const catalogQuery = queryOptions({
  queryKey: ["catalog"],
  queryFn: () => getCatalog(),
  staleTime: 30_000,
});

export const offerQuery = (offerId: string) =>
  queryOptions({
    queryKey: ["offer", offerId],
    queryFn: () => getOffer({ data: { offerId } }),
    staleTime: 15_000,
  });

export const privateNumberQuery = (token: string) =>
  queryOptions({
    queryKey: ["private-number", token],
    queryFn: () => getPrivateNumber({ data: { token } }),
  });
