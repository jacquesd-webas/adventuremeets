import {
  Box,
  Button,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";
import Meet from "../../types/MeetModel";
import { AttendeeStatusAlert } from "./AttendeeStatusAlert";
import { AttendeeRsvp } from "./AttendeeRsvp";
import { ContactOrganizerDialog } from "./ContactOrganizerDialog";
import { VerifyAttendeeEmailDialog } from "./VerifyAttendeeEmailDialog";
import { WithdrawApplicationDialog } from "./WithdrawApplicationDialog";
import { getMeetResponseWording } from "../../helpers/meetResponseWording";
import { AttendeePaymentAction } from "./AttendeePaymentAction";

type AttendeeStatusActionsProps = {
  meet: Meet;
  meetCode?: string;
  attendeeId?: string;
  attendeeStatus?: AttendeeStatusEnum | null;
  amountDueCents?: number;
  amountPaidCents?: number;
  paymentProvider?: "stitch" | "payfast" | null;
};

export function AttendeeStatusActions({
  meet,
  meetCode,
  attendeeId,
  attendeeStatus,
  amountDueCents = 0,
  amountPaidCents = 0,
  paymentProvider,
}: AttendeeStatusActionsProps) {
  const wording = getMeetResponseWording(Boolean(meet.autoPlacement));
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [isVerifyOpen, setIsVerifyOpen] = useState(false);
  const paymentRequired =
    amountDueCents > amountPaidCents &&
    attendeeStatus === AttendeeStatusEnum.Confirmed;
  const paymentPaid =
    amountDueCents > 0 &&
    amountPaidCents >= amountDueCents &&
    attendeeStatus === AttendeeStatusEnum.Confirmed;
  const canShowPayment = [
    AttendeeStatusEnum.Confirmed,
    AttendeeStatusEnum.CheckedIn,
    AttendeeStatusEnum.Attended,
  ].includes(attendeeStatus ?? AttendeeStatusEnum.Pending);
  const hasOutstandingPayment = amountDueCents > amountPaidCents;
  const paymentAction =
    canShowPayment && hasOutstandingPayment && meetCode && attendeeId ? (
      <AttendeePaymentAction
        meetCode={meetCode}
        attendeeId={attendeeId}
        amountDueCents={amountDueCents}
        amountPaidCents={amountPaidCents}
        paymentProvider={paymentProvider}
        inStatusBox
      />
    ) : null;

  return (
    <>
      {attendeeStatus === AttendeeStatusEnum.Invited ? (
        <AttendeeRsvp
          meetCode={meetCode}
          attendeeId={attendeeId}
          status={attendeeStatus}
        />
      ) : (
        <>
          <AttendeeStatusAlert
            status={attendeeStatus}
            paymentRequired={paymentRequired}
            paymentPaid={paymentPaid}
            actionComponent={paymentAction}
          />

          <Typography variant="body1">
            You may choose to make changes to your {wording.noun} using any of
            the links below:
          </Typography>

          <Box sx={{ width: "100%" }}>
            <Stack
              direction={isMobile ? "column" : "row"}
              spacing={2}
              alignItems="center"
              justifyContent="center"
              sx={isMobile ? { width: "100%" } : undefined}
            >
              <Button
                variant="outlined"
                color="primary"
                onClick={() => {
                  setIsVerifyOpen(true);
                }}
                fullWidth={isMobile}
              >
                {wording.editLabel}
              </Button>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => {
                  setIsWithdrawOpen(true);
                }}
                fullWidth={isMobile}
              >
                {wording.withdrawLabel}
              </Button>
              <Button
                variant="outlined"
                color="primary"
                onClick={() => {
                  setIsContactOpen(true);
                }}
                fullWidth={isMobile}
              >
                Contact Organiser
              </Button>
            </Stack>
          </Box>
        </>
      )}

      <ContactOrganizerDialog
        open={isContactOpen}
        onClose={() => setIsContactOpen(false)}
        isMobile={isMobile}
        meet={meet}
      />

      <WithdrawApplicationDialog
        open={isWithdrawOpen}
        onClose={() => setIsWithdrawOpen(false)}
        meetId={meet.id}
        attendeeId={attendeeId}
        attendeeStatus={attendeeStatus}
        isRsvpMode={Boolean(meet.autoPlacement)}
      />

      <VerifyAttendeeEmailDialog
        open={isVerifyOpen}
        onClose={() => setIsVerifyOpen(false)}
        meetId={meet.id}
        attendeeId={attendeeId}
        isRsvpMode={Boolean(meet.autoPlacement)}
        onVerified={() => {
          if (!meetCode || !attendeeId) return;
          navigate(`/meets/${meetCode}/${attendeeId}?action=edit`);
        }}
      />
    </>
  );
}

export default AttendeeStatusActions;
