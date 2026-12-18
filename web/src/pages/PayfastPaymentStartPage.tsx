import {
  Alert,
  Button,
  CircularProgress,
  Container,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { FullPageSpinner } from "../components/FullPageSpinner";
import { usePayfastCheckoutQuery } from "../hooks/usePayfastCheckoutQuery";
import { useStitchPaymentLinkQuery } from "../hooks/useStitchPaymentLinkQuery";

export default function PayfastPaymentStartPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const formRef = useRef<HTMLFormElement>(null);
  const submittedRef = useRef(false);
  const { data, isLoading, error } = usePayfastCheckoutQuery(paymentId);
  const context = useStitchPaymentLinkQuery(paymentId, false, "payfast");

  useEffect(() => {
    if (!data || !paymentId || !formRef.current || submittedRef.current) return;
    submittedRef.current = true;
    window.sessionStorage.setItem("payfastPaymentId", paymentId);
    formRef.current.submit();
  }, [data, paymentId]);

  if (isLoading) return <FullPageSpinner />;

  const statusUrl =
    context.data?.meetCode && context.data.attendeeId
      ? `/meets/${encodeURIComponent(context.data.meetCode)}/${encodeURIComponent(context.data.attendeeId)}`
      : null;

  if (error || !data) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Stack spacing={2} alignItems="center">
          <Alert severity="info" sx={{ width: "100%" }}>
            This payment link is no longer available.
          </Alert>
          {statusUrl && (
            <Button component="a" href={statusUrl} variant="contained">
              View application status
            </Button>
          )}
        </Stack>
      </Container>
    );
  }

  return (
    <Container maxWidth="sm" sx={{ py: 6 }}>
      <Stack spacing={2} alignItems="center">
        <CircularProgress />
        <Typography>Opening PayFast…</Typography>
        <form ref={formRef} method="post" action={data.action}>
          {Object.entries(data.fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <Button type="submit" variant="contained">
            Continue to PayFast
          </Button>
        </form>
      </Stack>
    </Container>
  );
}
