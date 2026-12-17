import {
  Alert,
  Box,
  Breadcrumbs,
  CircularProgress,
  Link as MuiLink,
  Stack,
  Typography,
} from "@mui/material";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useCurrentOrganization } from "../context/organizationContext";
import { useFetchOrganization } from "../hooks/useFetchOrganization";
import { Heading } from "../components/Heading";
import { Link, Navigate, useParams } from "react-router-dom";
import { ReportCard } from "../components/reportsModal/ReportCard";
import { ReportResults } from "../components/reportsModal/ReportResults";
import { PaymentsReportResults } from "../components/reportsModal/PaymentsReportResults";
import { AuditLogReportResults } from "../components/reportsModal/AuditLogReportResults";

export default function ReportsPage() {
  const { type } = useParams();
  const reportType =
    type === "attendees" ||
    type === "meets" ||
    type === "members" ||
    type === "payments" ||
    type === "audit-log"
      ? type
      : null;
  const reportTitles = {
    attendees: "All attendance report",
    meets: "Meet reports",
    members: "Member summary",
    payments: "Payments report",
    "audit-log": "Audit Log",
  };
  const { currentOrganizationId, currentOrganizationRole } =
    useCurrentOrganization();
  const {
    data: organization,
    isLoading,
    error,
  } = useFetchOrganization(currentOrganizationId || undefined);

  if (type === "meet-details") {
    return <Navigate to="/admin/reports/meets" replace />;
  }

  let content;
  if (!currentOrganizationId) {
    content = (
      <Alert severity="info">Select an organisation to view reports.</Alert>
    );
  } else if (currentOrganizationRole !== "admin") {
    content = (
      <Alert severity="warning">
        Only organisation admins can access this page.
      </Alert>
    );
  } else if (isLoading) {
    content = <CircularProgress />;
  } else if (error) {
    content = <Alert severity="error">{error}</Alert>;
  } else if (!organization?.reportingEnabled) {
    content = (
      <Alert severity="info">
        Advanced reporting is not enabled for this organisation.
      </Alert>
    );
  } else {
    content =
      reportType === "audit-log" ? (
        <AuditLogReportResults
          key={currentOrganizationId}
          organizationId={currentOrganizationId}
        />
      ) : reportType === "payments" ? (
        <PaymentsReportResults
          key={currentOrganizationId}
          organizationId={currentOrganizationId}
        />
      ) : reportType ? (
        <ReportResults
          key={`${currentOrganizationId}:${reportType}`}
          organizationId={currentOrganizationId}
          type={reportType}
        />
      ) : (
        <Stack spacing={2}>
          <Typography variant="h6" fontWeight={600}>
            Available reports
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                sm: "repeat(2, minmax(0, 1fr))",
                md: "repeat(3, minmax(0, 1fr))",
              },
              gap: 1.5,
              width: "100%",
            }}
          >
            <ReportCard type="attendees" />
            <ReportCard type="meets" />
            <ReportCard type="members" />
            <ReportCard type="payments" />
            <ReportCard type="audit-log" />
          </Box>
        </Stack>
      );
  }

  return (
    <Stack spacing={2}>
      {reportType ? (
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <Breadcrumbs
            separator={
              <ChevronRightIcon
                sx={{ fontSize: { xs: 24, sm: 30 }, color: "text.disabled" }}
              />
            }
            aria-label="Report navigation"
            sx={{ fontSize: { xs: "1.6rem", sm: "2.125rem" }, fontWeight: 700 }}
          >
            <MuiLink
              component={Link}
              to="/admin/reports"
              underline="hover"
              color="inherit"
            >
              Reports
            </MuiLink>
            <Typography
              component="h1"
              aria-current="page"
              color="text.primary"
              sx={{ fontSize: "inherit", fontWeight: "inherit" }}
            >
              {reportTitles[reportType]}
            </Typography>
          </Breadcrumbs>
          <Typography
            color="text.secondary"
            sx={{ display: { xs: "none", sm: "block" } }}
          >
            Search and filter your organisation’s records.
          </Typography>
        </Stack>
      ) : (
        <Heading
          title="Reports"
          subtitle="Explore participation, payments and activity across your organisation."
        />
      )}
      {content}
    </Stack>
  );
}
