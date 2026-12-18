import {
  Box,
  Button,
  Container,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import HourglassEmptyIcon from "@mui/icons-material/HourglassEmpty";
import { useSearchParams } from "react-router-dom";
import { FullPageSpinner } from "../components/FullPageSpinner";
import { useStitchPaymentLinkQuery } from "../hooks/useStitchPaymentLinkQuery";

export default function PayfastPaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const paymentId =
    searchParams.get("reference") ||
    window.sessionStorage.getItem("payfastPaymentId") ||
    undefined;
  const { data, isLoading } = useStitchPaymentLinkQuery(
    paymentId,
    true,
    "payfast",
  );
  const statusUrl =
    data?.meetCode && data.attendeeId
      ? `/meets/${encodeURIComponent(data.meetCode)}/${encodeURIComponent(data.attendeeId)}`
      : null;
  if (isLoading) return <FullPageSpinner message="Checking payment status…" />;

  const isPaid = data?.status === "paid";
  const isPending =
    !searchParams.has("cancelled") &&
    (data?.status === "pending" || data?.status === "initiating");
  const title = isPaid
    ? "Thank you for your payment"
    : isPending
      ? "Payment not yet confirmed"
      : "Payment could not be confirmed";
  const description = isPaid
    ? "Your payment has been confirmed."
    : isPending
      ? "If you completed payment, confirmation may take a moment. If it did not go through, you can return to your application status and try again."
      : "No completed payment was recorded for this link. You can return to your application status to try again.";

  return (
    <Container maxWidth="md" sx={{ py: 6 }}>
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack spacing={2} alignItems="center" textAlign="center">
          <Box
            sx={{
              width: 96,
              height: 96,
              borderRadius: "50%",
              bgcolor: isPaid
                ? "success.main"
                : isPending
                  ? "info.main"
                  : "error.main",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isPaid ? (
              <CheckCircleIcon sx={{ color: "#ffffff", fontSize: 64 }} />
            ) : isPending ? (
              <HourglassEmptyIcon sx={{ color: "#ffffff", fontSize: 54 }} />
            ) : (
              <ErrorOutlineIcon sx={{ color: "#ffffff", fontSize: 64 }} />
            )}
          </Box>
          <Typography variant="h5" fontWeight={700}>
            {title}
          </Typography>
          <Typography color="text.secondary">{description}</Typography>
          {statusUrl && (
            <Button component="a" href={statusUrl} variant="contained">
              View application status
            </Button>
          )}
        </Stack>
      </Paper>
    </Container>
  );
}
