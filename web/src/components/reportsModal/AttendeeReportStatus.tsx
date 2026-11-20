import { Chip } from "@mui/material";
import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";

export function AttendeeReportStatus({
  status,
  checkinCompleted = false,
}: {
  status: string;
  checkinCompleted?: boolean;
}) {
  const effectiveStatus =
    checkinCompleted && status === AttendeeStatusEnum.Confirmed
      ? AttendeeStatusEnum.NoShow
      : status;
  const label =
    effectiveStatus === AttendeeStatusEnum.CheckedIn ||
    effectiveStatus === AttendeeStatusEnum.Attended
      ? "Attended"
      : effectiveStatus === AttendeeStatusEnum.NoShow
        ? "No show"
        : effectiveStatus
            .replaceAll("-", " ")
            .replace(/^./, (letter) => letter.toUpperCase());
  const color =
    effectiveStatus === AttendeeStatusEnum.Confirmed ||
    effectiveStatus === AttendeeStatusEnum.CheckedIn ||
    effectiveStatus === AttendeeStatusEnum.Attended
      ? "success"
      : effectiveStatus === AttendeeStatusEnum.NoShow ||
          effectiveStatus === AttendeeStatusEnum.Cancelled
        ? "error"
        : effectiveStatus === AttendeeStatusEnum.Waitlisted ||
            effectiveStatus === AttendeeStatusEnum.Rejected
          ? "warning"
          : "info";

  return (
    <Chip
      label={label}
      color={color}
      size="small"
      sx={{
        fontSize: "inherit",
        height: "auto",
        minHeight: 22,
        "& .MuiChip-label": { fontSize: "inherit", px: 1, py: 0.25 },
      }}
    />
  );
}
