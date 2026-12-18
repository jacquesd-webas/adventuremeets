import { useQuery } from "@tanstack/react-query";
import { useApi } from "./useApi";

export type PayfastCheckout = {
  action: string;
  fields: Record<string, string>;
};

export const payfastCheckoutQueryKeys = {
  checkout: (paymentId: string) => ["payfast", "checkout", paymentId] as const,
};

export function usePayfastCheckoutQuery(paymentId?: string) {
  const api = useApi();
  return useQuery({
    queryKey: payfastCheckoutQueryKeys.checkout(paymentId ?? ""),
    queryFn: () =>
      api.get<PayfastCheckout>(
        `/payments/payfast/checkout/${encodeURIComponent(paymentId!)}`,
      ),
    enabled: Boolean(paymentId),
    retry: false,
  });
}
