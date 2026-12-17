import { Alert, Button, Stack, Typography } from "@mui/material";
import { useCreateAttendeeStitchPaymentLink } from "../../hooks/useCreateAttendeeStitchPaymentLink";

type AttendeePaymentActionProps = {
  meetCode: string;
  attendeeId: string;
  amountDueCents: number;
  amountPaidCents: number;
  inStatusBox?: boolean;
};

export function AttendeePaymentAction({
  meetCode,
  attendeeId,
  amountDueCents,
  amountPaidCents,
  inStatusBox = false,
}: AttendeePaymentActionProps) {
  const paymentLink = useCreateAttendeeStitchPaymentLink();
  const outstandingCents = Math.max(0, amountDueCents - amountPaidCents);

  if (outstandingCents === 0) {
    return (
      <Typography color="success.main" fontWeight={700}>
        Paid
      </Typography>
    );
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
            });
            window.location.assign(result.link);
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
