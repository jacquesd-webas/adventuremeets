import { Alert, Button, Stack } from "@mui/material";
import { useCreateAttendeeStitchPaymentLink } from "../../hooks/useCreateAttendeeStitchPaymentLink";

type AttendeePaymentActionProps = {
  meetCode: string;
  attendeeId: string;
  amountDueCents: number;
  amountPaidCents: number;
  inStatusBox?: boolean;
  paymentProvider?: "stitch" | "payfast" | null;
};

export function AttendeePaymentAction({
  meetCode,
  attendeeId,
  amountDueCents,
  amountPaidCents,
  inStatusBox = false,
  paymentProvider = "stitch",
}: AttendeePaymentActionProps) {
  const paymentLink = useCreateAttendeeStitchPaymentLink();
  const outstandingCents = Math.max(0, amountDueCents - amountPaidCents);

  if (outstandingCents === 0) {
    return null;
  }

  return (
    <Stack spacing={1} alignItems="flex-start">
      <Button
        variant={inStatusBox ? "outlined" : "contained"}
        color={inStatusBox ? "inherit" : "primary"}
        disabled={paymentLink.isPending}
        onClick={async () => {
          try {
            const result = await paymentLink.mutateAsync({
              meetCode,
              attendeeId,
              ...(paymentProvider === "payfast"
                ? { provider: "payfast" as const }
                : {}),
            });
            window.location.assign(
              `/payments/${paymentProvider ?? "stitch"}/start/${encodeURIComponent(result.paymentId)}`,
            );
          } catch {
            // The mutation error is shown below.
          }
        }}
      >
        {paymentLink.isPending ? "Opening payment…" : "PAY NOW"}
      </Button>
      {paymentLink.isError && (
        <Alert severity="error">
          {paymentLink.error?.message || "Could not open the payment page"}
        </Alert>
      )}
    </Stack>
  );
}
