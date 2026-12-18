import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./useApi";

export function useCreateStitchPaymentLink() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      meetId: string;
      attendeeId: string;
      provider?: "stitch" | "payfast";
    }) =>
      api.post<{ paymentId: string; link: string; expiresAt: string | null }>(
        `/payments/${input.provider ?? "stitch"}/links`,
        input,
      ),
    onSuccess: (_result, input) => {
      queryClient.invalidateQueries({
        queryKey: ["meet-attendees", input.meetId],
      });
    },
  });
}
