import { useQuery } from "@tanstack/react-query";
import { useApi } from "./useApi";

export type StitchPaymentLinkContext = {
  meetCode: string;
  attendeeId: string;
  status: string;
  link: string | null;
};

export const stitchPaymentQueryKeys = {
  link: (paymentId: string) => ["stitch-payment", paymentId] as const,
};

export function useStitchPaymentLinkQuery(paymentId?: string) {
  const api = useApi();
  return useQuery({
    queryKey: stitchPaymentQueryKeys.link(paymentId ?? ""),
    queryFn: () =>
      api.get<StitchPaymentLinkContext>(
        `/payments/stitch/links/${encodeURIComponent(paymentId!)}`,
      ),
    enabled: Boolean(paymentId),
    retry: false,
  });
}
