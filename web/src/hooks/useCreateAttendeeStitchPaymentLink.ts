import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./useApi";

export function useCreateAttendeeStitchPaymentLink() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      meetCode,
      attendeeId,
    }: {
      meetCode: string;
      attendeeId: string;
    }) =>
      api.post<{ paymentId: string; link: string; expiresAt: string | null }>(
        `/payments/stitch/links/${encodeURIComponent(meetCode)}/${encodeURIComponent(attendeeId)}`,
      ),
    onSuccess: (_result, { attendeeId }) => {
      queryClient.invalidateQueries({
        queryKey: ["attendee-status", attendeeId],
      });
    },
  });
}
