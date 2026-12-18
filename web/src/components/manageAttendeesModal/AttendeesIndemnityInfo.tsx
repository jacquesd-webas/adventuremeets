import {
  Box,
  Button,
  ButtonGroup,
  Drawer,
  Popover,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CheckBoxIcon from "@mui/icons-material/CheckBox";
import DisabledByDefaultIcon from "@mui/icons-material/DisabledByDefault";
import { useState } from "react";
import { LockedTooltipWrapper } from "../LockedTooltipWrapper";
import type { Attendee } from "../../types/AttendeeModel";
import { useResendIndemnityConfirmation } from "../../hooks/useResendIndemnityConfirmation";
import { AttendeeIndemnityFingerprintDetails } from "./AttendeeIndemnityFingerprintDetails";
import { AttendeeSignedIndemnityPdf } from "./AttendeeSignedIndemnityPdf";
import { AttendeeNotesAndTags } from "./AttendeeNotesAndTags";
import { AttendeePayments } from "./AttendeePayments";

type AttendeesIndemnityInfoProps = {
  hasIndemnity?: boolean;
  hasPdfIndemnityTemplate?: boolean;
  indemnityAccepted: boolean;
  hasSignedIndemnityPdf?: boolean;
  indemnityAcceptance?: Attendee["indemnityAcceptance"];
  needIndemnityConfirmationEmail?: boolean;
  meetId?: string | null;
  attendeeId: string;
  meetCostCents?: number;
  amountDueCents?: number;
  amountPaidCents?: number;
  currencySymbol?: string;
  attendeeEmail?: string;
  attendeeStatus?: string | null;
  onPaymentLinkReady?: (payment: {
    attendeeId: string;
    paymentId: string;
    link: string;
    provider?: "stitch" | "payfast";
  }) => void;
  guests?: number | null;
  guestOfLabel?: string | null;
  inviteDisabled: boolean;
  showDivider?: boolean;
  guestsUpdating?: boolean;
  onGuestIncrement: () => void;
  onGuestDecrement: () => void;
  onInvite: () => void;
  canManageMeet?: boolean;
  canViewIndemnityFingerprint?: boolean;
};

export function AttendeesIndemnityInfo({
  hasIndemnity = false,
  hasPdfIndemnityTemplate = false,
  indemnityAccepted,
  hasSignedIndemnityPdf = false,
  indemnityAcceptance,
  needIndemnityConfirmationEmail = false,
  meetId,
  attendeeId,
  meetCostCents = 0,
  amountDueCents = 0,
  amountPaidCents = 0,
  currencySymbol,
  attendeeEmail,
  attendeeStatus,
  onPaymentLinkReady,
  guests,
  guestOfLabel = null,
  inviteDisabled,
  showDivider = true,
  guestsUpdating = false,
  onGuestIncrement,
  onGuestDecrement,
  onInvite,
  canManageMeet = true,
  canViewIndemnityFingerprint = false,
}: AttendeesIndemnityInfoProps) {
  const safeGuests = guests ?? 0;
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"), {
    noSsr: true,
  });
  const [acceptanceAnchor, setAcceptanceAnchor] = useState<HTMLElement | null>(
    null,
  );
  const [signedPdfOpen, setSignedPdfOpen] = useState(false);
  const showSignedPdf = Boolean(hasSignedIndemnityPdf && meetId);
  const openAcceptance = (element: HTMLElement) => {
    if (showSignedPdf) setSignedPdfOpen(true);
    else setAcceptanceAnchor(element);
  };
  const { resendIndemnityConfirmationAsync, isResendingIndemnity } =
    useResendIndemnityConfirmation();
  const canResendIndemnity = Boolean(
    canManageMeet &&
    meetId &&
    attendeeEmail &&
    (hasIndemnity || hasPdfIndemnityTemplate) &&
    !indemnityAccepted,
  );

  const handleResendIndemnity = async () => {
    if (!meetId || !canResendIndemnity) return;
    try {
      await resendIndemnityConfirmationAsync({ meetId, attendeeId });
    } catch {
      // The mutation hook shows the error notification.
    }
  };

  return (
    <>
      {showDivider ? (
        <Box sx={{ borderTop: 1, borderColor: "divider", mt: 2, pt: 2 }} />
      ) : null}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "120px 1fr",
          rowGap: 0.75,
          columnGap: 2,
          alignItems: "center",
        }}
      >
        <Typography variant="body2" color="text.secondary">
          Indemnity:
        </Typography>
        {hasIndemnity || hasPdfIndemnityTemplate ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            {indemnityAccepted ? null : (
              <DisabledByDefaultIcon
                sx={{ color: "error.main", fontSize: 18 }}
              />
            )}
            {indemnityAccepted && canViewIndemnityFingerprint ? (
              <>
                <CheckBoxIcon sx={{ color: "success.main", fontSize: 18 }} />
                <Typography
                  variant="body2"
                  component="span"
                  role="button"
                  tabIndex={0}
                  onClick={(event) => openAcceptance(event.currentTarget)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openAcceptance(event.currentTarget);
                    }
                  }}
                  sx={{ cursor: "pointer" }}
                >
                  Accepted
                </Typography>
              </>
            ) : indemnityAccepted ? (
              <Typography variant="body2">Accepted</Typography>
            ) : (
              <Typography variant="body2">Not Accepted</Typography>
            )}
            {!indemnityAccepted ? (
              <LockedTooltipWrapper isReadOnly={!canManageMeet}>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!canResendIndemnity || isResendingIndemnity}
                  onClick={handleResendIndemnity}
                  sx={{ ml: 0.5, py: 0.25 }}
                >
                  {isResendingIndemnity ? "Sending…" : "Resend indemnity"}
                </Button>
              </LockedTooltipWrapper>
            ) : null}
            {canViewIndemnityFingerprint ? (
              <>
                {showSignedPdf && meetId ? (
                  <AttendeeSignedIndemnityPdf
                    open={signedPdfOpen}
                    onClose={() => setSignedPdfOpen(false)}
                    meetId={meetId}
                    attendeeId={attendeeId}
                  />
                ) : null}
                <Popover
                  open={!isMobile && Boolean(acceptanceAnchor)}
                  anchorEl={acceptanceAnchor}
                  onClose={() => setAcceptanceAnchor(null)}
                  anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                >
                  <AttendeeIndemnityFingerprintDetails
                    indemnityAcceptance={indemnityAcceptance}
                    needIndemnityConfirmationEmail={
                      needIndemnityConfirmationEmail
                    }
                  />
                </Popover>
                <Drawer
                  anchor="bottom"
                  open={isMobile && Boolean(acceptanceAnchor)}
                  onClose={() => setAcceptanceAnchor(null)}
                  ModalProps={{
                    sx: { zIndex: theme.zIndex.modal + 1 },
                  }}
                  PaperProps={{
                    sx: {
                      borderTopLeftRadius: 12,
                      borderTopRightRadius: 12,
                    },
                  }}
                >
                  <AttendeeIndemnityFingerprintDetails
                    indemnityAcceptance={indemnityAcceptance}
                    needIndemnityConfirmationEmail={
                      needIndemnityConfirmationEmail
                    }
                  />
                </Drawer>
              </>
            ) : null}
          </Box>
        ) : (
          <Typography variant="body2">Not required</Typography>
        )}
        <Typography variant="body2" color="text.secondary">
          Guests:
        </Typography>
        {guestOfLabel ? (
          <Typography variant="body2">Guest of {guestOfLabel}</Typography>
        ) : (
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2">{safeGuests}</Typography>
            <LockedTooltipWrapper isReadOnly={!canManageMeet}>
              <ButtonGroup
                size="small"
                variant="outlined"
                disabled={!canManageMeet}
                sx={{
                  "& .MuiButton-root": {
                    minWidth: 24,
                    px: 0.5,
                    py: 0,
                    fontSize: 12,
                    lineHeight: 1.2,
                  },
                }}
              >
                <Button
                  onClick={onGuestDecrement}
                  disabled={!canManageMeet || guestsUpdating || safeGuests <= 0}
                >
                  -
                </Button>
                <Button
                  onClick={onGuestIncrement}
                  disabled={!canManageMeet || guestsUpdating}
                >
                  +
                </Button>
              </ButtonGroup>
            </LockedTooltipWrapper>
            <LockedTooltipWrapper isReadOnly={!canManageMeet}>
              <Button
                size="small"
                variant="text"
                onClick={onInvite}
                disabled={!canManageMeet || inviteDisabled}
                sx={{ minWidth: "auto", px: 0.75 }}
              >
                Invite link
              </Button>
            </LockedTooltipWrapper>
          </Stack>
        )}
        {meetId ? (
          <>
            <AttendeeNotesAndTags
              key={attendeeId}
              meetId={meetId}
              attendeeId={attendeeId}
              canManageMeet={canManageMeet}
            />
            {(meetCostCents > 0 ||
              amountDueCents > 0 ||
              amountPaidCents > 0) && (
              <AttendeePayments
                meetId={meetId}
                attendeeId={attendeeId}
                amountDueCents={amountDueCents}
                amountPaidCents={amountPaidCents}
                currencySymbol={currencySymbol}
                canManageMeet={canManageMeet}
                attendeeEmail={attendeeEmail}
                attendeeStatus={attendeeStatus}
                onPaymentLinkReady={onPaymentLinkReady}
              />
            )}
          </>
        ) : null}
      </Box>
    </>
  );
}
