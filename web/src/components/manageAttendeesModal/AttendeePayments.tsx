import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Drawer,
  IconButton,
  Popover,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { useUpdateMeetAttendee } from "../../hooks/useUpdateMeetAttendee";
import { useCreateStitchPaymentLink } from "../../hooks/useCreateStitchPaymentLink";
import { useFetchMeet } from "../../hooks/useFetchMeet";
import { useFetchOrganization } from "../../hooks/useFetchOrganization";

type AttendeePaymentsProps = {
  meetId: string;
  attendeeId: string;
  amountDueCents: number;
  amountPaidCents: number;
  currencySymbol?: string;
  canManageMeet: boolean;
  attendeeEmail?: string | null;
  attendeeStatus?: string | null;
  onPaymentLinkReady?: (payment: {
    attendeeId: string;
    paymentId: string;
    link: string;
    provider?: "stitch" | "payfast";
  }) => void;
};

function parseCents(value: string): number | null {
  if (!value.trim()) return null;
  const amount = Number(value);
  const cents = Math.round(amount * 100);
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(cents) ||
    Math.abs(amount * 100 - cents) > 0.000001
  ) {
    return null;
  }
  return cents;
}

export function AttendeePayments({
  meetId,
  attendeeId,
  amountDueCents,
  amountPaidCents,
  currencySymbol = "R",
  canManageMeet,
  attendeeEmail,
  attendeeStatus,
  onPaymentLinkReady,
}: AttendeePaymentsProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [due, setDue] = useState("");
  const [paid, setPaid] = useState("");
  const { updateMeetAttendeeAsync, isLoading, error, resetUpdateMeetAttendee } =
    useUpdateMeetAttendee();
  const paymentLink = useCreateStitchPaymentLink();
  const { data: meet } = useFetchMeet(meetId);
  const { data: organization } = useFetchOrganization(meet?.organizationId);
  const dueCents = parseCents(due);
  const paidCents = parseCents(paid);
  const formatAmount = (cents: number) =>
    `${currencySymbol}${(cents / 100).toFixed(2)}`;
  const paidInFull = amountDueCents > 0 && amountPaidCents >= amountDueCents;
  const canRequestPayment =
    Boolean(attendeeEmail?.trim()) &&
    ["confirmed", "checked-in", "attended"].includes(attendeeStatus ?? "") &&
    amountDueCents > amountPaidCents;
  const partialAmount = `${currencySymbol}${
    amountPaidCents % 100 === 0
      ? amountPaidCents / 100
      : (amountPaidCents / 100).toFixed(2)
  }`;
  const badge =
    amountPaidCents <= 0
      ? { label: "NOT PAID", color: "error" as const }
      : paidInFull
        ? { label: "PAID", color: "success" as const }
        : { label: `${partialAmount} PAID`, color: "warning" as const };

  const openEditor = (element: HTMLElement) => {
    setDue((amountDueCents / 100).toFixed(2));
    setPaid((amountPaidCents / 100).toFixed(2));
    resetUpdateMeetAttendee();
    setAnchorEl(element);
  };

  const save = async () => {
    if (dueCents === null || paidCents === null || isLoading) return;
    try {
      await updateMeetAttendeeAsync({
        meetId,
        attendeeId,
        amountDueCents: dueCents,
        amountPaidCents: paidCents,
      });
      setAnchorEl(null);
    } catch {
      // Keep the editor open and show the mutation error.
    }
  };

  const editorContent = (
    <Stack spacing={2} sx={{ p: 2, width: isMobile ? "100%" : 320 }}>
      <Typography variant="subtitle1">Edit payments</Typography>
      <TextField
        label={`Amount due (${currencySymbol})`}
        type="number"
        inputProps={{ min: 0, step: "0.01" }}
        value={due}
        onChange={(event) => setDue(event.target.value)}
        error={dueCents === null}
      />
      <TextField
        label={`Amount paid (${currencySymbol})`}
        type="number"
        inputProps={{ min: 0, step: "0.01" }}
        value={paid}
        onChange={(event) => setPaid(event.target.value)}
        error={paidCents === null}
      />
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Stack direction="row" spacing={1} justifyContent="flex-end">
        <Button onClick={() => setAnchorEl(null)} disabled={isLoading}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={dueCents === null || paidCents === null || isLoading}
        >
          {isLoading ? "Saving…" : "Save"}
        </Button>
      </Stack>
    </Stack>
  );

  if (!canManageMeet) return null;

  return (
    <>
      <Typography variant="body2" color="text.secondary">
        Payment:
      </Typography>
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          gap: 0.5,
          minWidth: 0,
        }}
      >
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 0.5,
            transform: "translateY(2px)",
          }}
        >
          <Typography variant="body2">
            {formatAmount(amountDueCents)} due
          </Typography>
          <Chip
            size="small"
            color={badge.color}
            label={badge.label}
            sx={{
              height: 18,
              fontSize: 10,
              borderRadius: 0,
              "& .MuiChip-label": { px: 0.75 },
            }}
          />
          {canRequestPayment && (
            <Button
              size="small"
              variant="text"
              disabled={paymentLink.isPending}
              onClick={async () => {
                try {
                  const result = await paymentLink.mutateAsync({
                    meetId,
                    attendeeId,
                    ...(organization?.paymentProvider === "payfast"
                      ? { provider: "payfast" as const }
                      : {}),
                  });
                  onPaymentLinkReady?.({
                    attendeeId,
                    ...result,
                    ...(organization?.paymentProvider === "payfast"
                      ? { provider: "payfast" as const }
                      : {}),
                  });
                } catch {
                  // Show the mutation error next to the action.
                }
              }}
              sx={{ minWidth: "auto", px: 0.75 }}
            >
              {paymentLink.isPending ? "Creating…" : "PAYMENT LINK"}
            </Button>
          )}
        </Box>
        <IconButton
          size="small"
          aria-label="Edit payments"
          onClick={(event) => openEditor(event.currentTarget)}
          sx={{ mt: -0.5 }}
        >
          <EditIcon fontSize="small" />
        </IconButton>
      </Box>
      {paymentLink.isError && (
        <Alert severity="error">{paymentLink.error.message}</Alert>
      )}
      {isMobile ? (
        <Drawer
          anchor="bottom"
          open={Boolean(anchorEl)}
          onClose={isLoading ? undefined : () => setAnchorEl(null)}
          sx={{ zIndex: theme.zIndex.modal + 2 }}
          PaperProps={{ sx: { p: 1 } }}
        >
          {editorContent}
        </Drawer>
      ) : (
        <Popover
          open={Boolean(anchorEl)}
          anchorEl={anchorEl}
          onClose={isLoading ? undefined : () => setAnchorEl(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          sx={{ zIndex: theme.zIndex.modal + 2 }}
        >
          {editorContent}
        </Popover>
      )}
    </>
  );
}
