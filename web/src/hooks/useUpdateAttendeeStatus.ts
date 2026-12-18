import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./useApi";
import { attendeeMessageQueryKeys } from "./attendeeMessageQueryKeys";
import { useNotifyAttendee } from "./useNotifyAttendee";
import { useNotistack } from "./useNotistack";

export type UpdateAttendeeStatusPayload = {
  meetId: string;
  attendeeId: string;
  status: string;
  amountDueCents?: number;
  sendMessage?: boolean;
  subject?: string;
  text?: string;
};

export function useUpdateAttendeeStatus() {
  const api = useApi();
  const queryClient = useQueryClient();
  const { error } = useNotistack();
  const { notifyAttendeeAsync } = useNotifyAttendee();

  const mutation = useMutation<unknown, Error, UpdateAttendeeStatusPayload>({
    mutationFn: async ({
      meetId,
      attendeeId,
      status,
      amountDueCents,
      sendMessage,
      subject,
      text,
    }) => {
      const updated = await api.patch(
        `/meets/${meetId}/attendees/${attendeeId}`,
        {
          status,
          amountDueCents,
        },
      );
      if (sendMessage) {
        const res = await notifyAttendeeAsync({
          meetId,
          subject: subject?.trim() || "",
          text: text ?? "",
          attendeeIds: [attendeeId],
          sendPaymentRequest: true,
        });
        if (!res) {
          throw new Error("Failed to send notification to attendee");
        }
      }
      return updated;
    },
    onSettled: (_data, _error, { meetId, attendeeId }) => {
      queryClient.invalidateQueries({ queryKey: ["meet-attendees", meetId] });
      queryClient.invalidateQueries({
        queryKey: attendeeMessageQueryKeys.attendee(meetId, attendeeId),
      });
    },
    onError: (err) => {
      error(`Failed to update attendee status: ${err.message}`);
    },
  });

  return {
    updateAttendeeStatus: mutation.mutate,
    updateAttendeeStatusAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error,
  };
}
