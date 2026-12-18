import { Alert, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";

type AttendeeStatusAlertProps = {
  status?: string | null;
  paymentRequired?: boolean;
  paymentPaid?: boolean;
  actionComponent?: ReactNode;
};

const statusMeta: Record<
  string,
  { label: string; severity: "success" | "info" | "warning" | "error" }
> = {
  [AttendeeStatusEnum.Pending]: { label: "Pending", severity: "info" },
  [AttendeeStatusEnum.Invited]: { label: "Invited", severity: "info" },
  [AttendeeStatusEnum.Confirmed]: { label: "Confirmed", severity: "success" },
  [AttendeeStatusEnum.Waitlisted]: { label: "Waitlisted", severity: "warning" },
  [AttendeeStatusEnum.Cancelled]: { label: "Cancelled", severity: "error" },
  [AttendeeStatusEnum.Rejected]: { label: "Not selected", severity: "warning" },
  [AttendeeStatusEnum.CheckedIn]: { label: "Checked in", severity: "success" },
  [AttendeeStatusEnum.Attended]: { label: "Attended", severity: "success" },
};

export function AttendeeStatusAlert({
  status,
  paymentRequired = false,
  paymentPaid = false,
  actionComponent,
}: AttendeeStatusAlertProps) {
  let meta = statusMeta[status || AttendeeStatusEnum.Pending] || {
    label: status || "Pending",
    severity: "info" as const,
  };
  if (status === AttendeeStatusEnum.Confirmed && paymentRequired) {
    meta = { label: "Confirmed - Payment required", severity: "info" };
  } else if (status === AttendeeStatusEnum.Confirmed && paymentPaid) {
    meta = { label: "Confirmed - Paid", severity: "success" };
  }

  if (!status) return null;

  return (
    <Alert
      severity={meta.severity}
      variant="filled"
      icon={false}
      sx={{
        borderRadius: 2,
        py: 2.5,
        px: 3,
        "& .MuiAlert-message": { width: "100%" },
      }}
    >
      <Stack spacing={0.5} alignItems={{ xs: "flex-start", sm: "center" }}>
        <Typography variant="overline" sx={{ opacity: 0.8 }}>
          Your status
        </Typography>
        <Typography variant="h4" fontWeight={700}>
          {meta.label}
        </Typography>
        {actionComponent}
      </Stack>
    </Alert>
  );
}
