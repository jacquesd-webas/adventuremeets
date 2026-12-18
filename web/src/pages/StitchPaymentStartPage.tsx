import { Alert, Button, Container, Stack } from "@mui/material";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { FullPageSpinner } from "../components/FullPageSpinner";
import { useStitchPaymentLinkQuery } from "../hooks/useStitchPaymentLinkQuery";
import { stitchCheckoutUrl } from "../helpers/stitchCheckoutUrl";

export default function StitchPaymentStartPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const { data, isLoading, error } = useStitchPaymentLinkQuery(paymentId);

  useEffect(() => {
    if (!paymentId || !data?.link) return;
    let checkoutUrl: string;
    try {
      checkoutUrl = stitchCheckoutUrl(
        data.link,
        window.location.origin,
        paymentId,
      );
    } catch {
      return;
    }
    window.sessionStorage.setItem("stitchPaymentId", paymentId);
    window.location.assign(checkoutUrl);
  }, [data?.link, paymentId]);

  if (isLoading || data?.link) return <FullPageSpinner />;

  const statusUrl =
    data?.meetCode && data.attendeeId
      ? `/meets/${encodeURIComponent(data.meetCode)}/${encodeURIComponent(data.attendeeId)}`
      : null;
  return (
    <Container maxWidth="sm" sx={{ py: 6 }}>
      <Stack spacing={2} alignItems="center">
        <Alert severity="info" sx={{ width: "100%" }}>
          {error
            ? "This payment link could not be opened."
            : "This payment link is no longer available."}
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
