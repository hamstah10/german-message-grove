import { getAliasShopFn, getPrivateAliasFn } from "@/lib/alias-email.functions";
import { getPrivateProxyFn, getProxyShopFn } from "@/lib/proxy.functions";
import { queryOptions } from "@tanstack/react-query";

import { getCatalog, getOffer, getPrivateNumber } from "./shop.functions";
import { getCustomerProfile, getEsimCatalogue, getPrivateEsim } from "./esim.functions";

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

export const esimCatalogueQuery = queryOptions({
  queryKey: ["esim-catalogue"],
  queryFn: () => getEsimCatalogue(),
  staleTime: 5 * 60_000,
});

export const privateEsimQuery = (token: string) =>
  queryOptions({
    queryKey: ["private-esim", token],
    queryFn: () => getPrivateEsim({ data: { token } }),
  });

export const customerProfileQuery = (token: string) =>
  queryOptions({
    queryKey: ["customer-profile", token],
    queryFn: () => getCustomerProfile({ data: { token } }),
  });

export const aliasShopQuery = queryOptions({
  queryKey: ["alias-shop"],
  queryFn: () => getAliasShopFn(),
  staleTime: 60_000,
});

export const privateAliasQuery = (token: string) =>
  queryOptions({
    queryKey: ["private-alias", token],
    queryFn: () => getPrivateAliasFn({ data: { token } }),
  });

export const proxyShopQuery = queryOptions({
  queryKey: ["proxy-shop"],
  queryFn: () => getProxyShopFn(),
  staleTime: 60_000,
});

export const privateProxyQuery = (token: string) =>
  queryOptions({
    queryKey: ["private-proxy", token],
    queryFn: () => getPrivateProxyFn({ data: { token } }),
  });
