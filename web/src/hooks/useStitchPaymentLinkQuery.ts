import { useQuery } from "@tanstack/react-query";
import { useApi } from "./useApi";

export type StitchPaymentLinkContext = {
  meetCode: string;
  attendeeId: string;
  status: string;
  link: string | null;
};

export const stitchPaymentQueryKeys = {
  link: (paymentId: string, provider: "stitch" | "payfast" = "stitch") =>
    [provider, "payment", paymentId] as const,
};

export function useStitchPaymentLinkQuery(
  paymentId?: string,
  pollWhilePending = false,
  provider: "stitch" | "payfast" = "stitch",
) {
  const api = useApi();
  return useQuery({
    queryKey: stitchPaymentQueryKeys.link(paymentId ?? "", provider),
    queryFn: () =>
      api.get<StitchPaymentLinkContext>(
        `/payments/${provider}/links/${encodeURIComponent(paymentId!)}`,
      ),
    enabled: Boolean(paymentId),
    retry: false,
    refetchInterval: pollWhilePending
      ? (query) => (query.state.data?.status === "pending" ? 5000 : false)
      : false,
  });
}
