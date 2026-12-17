import { Box, Card, CardActionArea, Stack, Typography } from "@mui/material";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { Link } from "react-router-dom";
import type { ReportType } from "../../types/Report";

export function ReportCard({
  type,
}: {
  type: Exclude<ReportType, "meet-details">;
}) {
  const attendees = type === "attendees";
  const details = {
    attendees: {
      title: "All attendance report",
      description:
        "See every attendee and their attendance status across meets.",
      color: "#5269cd",
      icon: PeopleAltOutlinedIcon,
    },
    meets: {
      title: "Meet reports",
      description: "See meet totals and open full attendee details.",
      color: "#168478",
      icon: EventAvailableOutlinedIcon,
    },
    members: {
      title: "Member summary",
      description:
        "See how many meets each person applied for, including attendees without organisation membership.",
      color: "#9a5b21",
      icon: BadgeOutlinedIcon,
    },
    payments: {
      title: "Payments report",
      description: "See every payment link, payment and manual adjustment.",
      color: "#385d94",
      icon: PaymentsOutlinedIcon,
    },
    "audit-log": {
      title: "Audit Log",
      description: "Review actions recorded across this organisation.",
      color: "#6d5592",
      icon: HistoryOutlinedIcon,
    },
  }[type];
  const { color } = details;
  const Icon = details.icon;
  return (
    <Card variant="outlined" sx={{ borderRadius: 3, flex: 1 }}>
      <CardActionArea
        component={Link}
        to={`/admin/reports/${type}`}
        sx={{ height: "100%" }}
      >
        <Box
          aria-hidden="true"
          sx={{
            height: 88,
            bgcolor: attendees ? "#edf0ff" : "#e7f5f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: 1.25,
              borderRadius: 4,
              bgcolor: "white",
              color,
              transform: "rotate(-8deg)",
              boxShadow: "0 10px 30px #0000000d",
            }}
          >
            <Icon sx={{ fontSize: 32 }} />
          </Box>
          <Stack spacing={0.7} sx={{ width: 64 }}>
            {[70, 100, 85].map((width, index) => (
              <Box
                key={width}
                sx={{
                  height: 7,
                  width: `${width}%`,
                  borderRadius: 2,
                  bgcolor: color,
                  opacity: 0.25 + index * 0.2,
                }}
              />
            ))}
          </Stack>
        </Box>
        <Stack spacing={0.75} sx={{ p: 1.5 }}>
          <Typography variant="h6" fontWeight={700} sx={{ fontSize: "1rem" }}>
            {details.title}
          </Typography>
          <Typography color="text.secondary" sx={{ fontSize: "0.8125rem" }}>
            {details.description}
          </Typography>
          <Stack
            direction="row"
            alignItems="center"
            spacing={1}
            sx={{ color: "primary.main", pt: 0.25 }}
          >
            <Typography fontWeight={600} sx={{ fontSize: "0.875rem" }}>
              View report
            </Typography>
            <ArrowForwardIcon fontSize="small" />
          </Stack>
        </Stack>
      </CardActionArea>
    </Card>
  );
}
