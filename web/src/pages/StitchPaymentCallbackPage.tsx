import {
  Box,
  Button,
  Container,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useSearchParams } from "react-router-dom";
import { useStitchPaymentLinkQuery } from "../hooks/useStitchPaymentLinkQuery";

export default function StitchPaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const paymentId =
    searchParams.get("merchantReference") ||
    searchParams.get("reference") ||
    window.sessionStorage.getItem("stitchPaymentId") ||
    undefined;
  const { data } = useStitchPaymentLinkQuery(paymentId);
  const statusUrl =
    data?.meetCode && data.attendeeId
      ? `/meets/${encodeURIComponent(data.meetCode)}/${encodeURIComponent(data.attendeeId)}`
      : null;

  return (
    <Container maxWidth="md" sx={{ py: 6 }}>
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack spacing={2} alignItems="center" textAlign="center">
          <Box
            sx={{
              width: 96,
              height: 96,
              borderRadius: "50%",
              bgcolor: "#16a34a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CheckCircleIcon sx={{ color: "#ffffff", fontSize: 64 }} />
          </Box>
          <Typography variant="h5" fontWeight={700}>
            Thank you for your payment
          </Typography>
          <Typography color="text.secondary">
            Your payment status will update once the payment provider confirms
            it.
          </Typography>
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
