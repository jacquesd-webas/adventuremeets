import { useState } from "react";
import {
  Alert,
  Button,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DataTable } from "../DataTable";
import { MeetStatus } from "../meet/MeetStatus";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import SearchIcon from "@mui/icons-material/Search";
import { type GridColDef } from "@mui/x-data-grid";
import { useReportQuery } from "../../hooks/useReportQuery";
import type { ReportRow, ReportType } from "../../types/Report";
import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";
import { useExportReport } from "../../hooks/useExportReport";
import { MemberMeetsDialog } from "./MemberMeetsDialog";
import { MeetDetailReport } from "./MeetDetailReport";
import DownloadIcon from "@mui/icons-material/Download";
import { AttendeeReportStatus } from "./AttendeeReportStatus";

export function ReportResults({
  organizationId,
  type,
}: {
  organizationId: string;
  type: ReportType;
}) {
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    startDate: "",
    endDate: "",
  });
  const [pagination, setPagination] = useState({ page: 0, pageSize: 10 });
  const [selectedRow, setSelectedRow] = useState<ReportRow | null>(null);
  const exportReport = useExportReport();
  const invalidDates = Boolean(
    filters.startDate && filters.endDate && filters.startDate > filters.endDate,
  );
  const query = useReportQuery(
    {
      ...filters,
      organizationId,
      type,
      page: pagination.page + 1,
      limit: pagination.pageSize,
    },
    !invalidDates,
  );
  const attendees = type === "attendees";
  const members = type === "members";
  const meets = type === "meets";
  const statuses = attendees
    ? Object.values(AttendeeStatusEnum)
    : [
        "Draft",
        "Published",
        "Open",
        "Closed",
        "Cancelled",
        "Postponed",
        "Completed",
      ];
  const updateFilter = (key: keyof typeof filters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPagination((previous) => ({ ...previous, page: 0 }));
  };
  const organizationColumns: GridColDef<ReportRow>[] = [
    ...(query.data?.organizationFields?.org1
      ? [
          {
            field: "org1Value",
            headerName: query.data.organizationFields.org1,
            flex: 1,
            minWidth: 140,
          },
        ]
      : []),
    ...(query.data?.organizationFields?.org2
      ? [
          {
            field: "org2Value",
            headerName: query.data.organizationFields.org2,
            flex: 1,
            minWidth: 140,
          },
        ]
      : []),
  ];
  const columns: GridColDef<ReportRow>[] = [
    ...(members
      ? [
          { field: "memberName", headerName: "Person", flex: 1, minWidth: 180 },
          { field: "email", headerName: "Email", flex: 1, minWidth: 200 },
          ...organizationColumns,
          {
            field: "meetCount",
            headerName: "Meets",
            type: "number",
            width: 150,
          },
        ]
      : []),
    ...(!members && attendees
      ? [
          {
            field: "attendeeName",
            headerName: "Attendee",
            flex: 1,
            minWidth: 180,
          },
          { field: "email", headerName: "Email", flex: 1, minWidth: 200 },
          ...organizationColumns,
        ]
      : []),
    ...(!members
      ? ([
          {
            field: "meetName",
            headerName: "Meet",
            flex: 1,
            minWidth: 180,
            renderCell: ({ value }) => (
              <Typography fontWeight={600}>{value}</Typography>
            ),
          },
        ] as GridColDef<ReportRow>[])
      : []),
    ...(!members && !attendees
      ? [
          {
            field: "organizerName",
            headerName: "Organiser",
            flex: 1,
            minWidth: 180,
          },
        ]
      : []),
    ...(!members
      ? ([
          {
            field: "startTime",
            headerName: "Meet date",
            width: 180,
            renderCell: ({ value }) => (
              <Stack spacing={1} direction="row" alignItems="center">
                <AccessTimeIcon fontSize="small" color="disabled" />
                <Typography color="text.secondary" variant="body2">
                  {value
                    ? new Date(value).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "UTC",
                      })
                    : "TBC"}
                </Typography>
              </Stack>
            ),
          },
        ] as GridColDef<ReportRow>[])
      : []),
    ...(!members
      ? ([
          {
            field: "status",
            headerName: "Status",
            width: 135,
            headerAlign: "center",
            align: "center",
            renderCell: ({ value }) =>
              attendees ? (
                <AttendeeReportStatus status={String(value ?? "")} />
              ) : (
                <MeetStatus fallbackLabel={String(value)} fontSize="inherit" />
              ),
          },
        ] as GridColDef<ReportRow>[])
      : []),
    ...(!members && !attendees
      ? [
          {
            field: "applied",
            headerName: "Applied",
            type: "number",
            width: 100,
          },
          {
            field: "attended",
            headerName: "Attended",
            type: "number",
            width: 100,
          },
        ]
      : []),
  ];
  return (
    <Stack spacing={3}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
        <Stack spacing={2}>
          <TextField
            label="Search"
            value={filters.search}
            placeholder={
              members
                ? "Search attendees or email"
                : attendees
                  ? "Search attendees, email or meet name"
                  : "Search meets or organisers"
            }
            onChange={(event) => updateFilter("search", event.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
            inputProps={{ maxLength: 200 }}
            size="small"
            fullWidth
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            {!members && (
              <TextField
                select
                label={attendees ? "Attendee status" : "Meet status"}
                value={filters.status}
                onChange={(event) => updateFilter("status", event.target.value)}
                size="small"
                sx={{ flex: 1, minWidth: 160 }}
              >
                <MenuItem value="">All statuses</MenuItem>
                {statuses.map((status) => (
                  <MenuItem
                    key={status}
                    value={status}
                    sx={{ textTransform: "capitalize" }}
                  >
                    {status.replaceAll("-", " ")}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <TextField
              type="date"
              label="From"
              value={filters.startDate}
              onChange={(event) =>
                updateFilter("startDate", event.target.value)
              }
              InputLabelProps={{ shrink: true }}
              size="small"
              sx={{ flex: 1 }}
            />
            <TextField
              type="date"
              label="To"
              value={filters.endDate}
              onChange={(event) => updateFilter("endDate", event.target.value)}
              InputLabelProps={{ shrink: true }}
              size="small"
              sx={{ flex: 1 }}
              error={invalidDates}
            />
            <Button
              onClick={() => {
                setFilters({
                  search: "",
                  status: "",
                  startDate: "",
                  endDate: "",
                });
                setPagination({ page: 0, pageSize: 10 });
              }}
            >
              Clear filters
            </Button>
            <Button
              startIcon={<DownloadIcon />}
              disabled={invalidDates || exportReport.isPending}
              onClick={() =>
                exportReport.mutate({
                  ...filters,
                  organizationId,
                  type,
                  page: 1,
                  limit: 100,
                })
              }
            >
              Download Excel
            </Button>
          </Stack>
        </Stack>
      </Paper>
      {invalidDates && (
        <Alert severity="warning">
          The end date must be on or after the start date.
        </Alert>
      )}
      {query.isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => query.refetch()}>
              Retry
            </Button>
          }
        >
          {query.error.message}
        </Alert>
      )}
      {exportReport.isError && (
        <Alert severity="error">Could not download Excel.</Alert>
      )}
      {members && (
        <Typography variant="body2" color="text.secondary">
          Includes all attendees, whether or not they belong to the
          organisation. Select a person to see their meet applications and
          statuses.
        </Typography>
      )}
      {meets && (
        <Typography variant="body2" color="text.secondary">
          Applied counts registrations excluding unanswered invitations,
          including walk-ins. Attended counts checked-in and attended records.
          Select a meet to view all attendee columns and download its detail.
        </Typography>
      )}
      <DataTable
        rows={invalidDates || query.isError ? [] : (query.data?.rows ?? [])}
        columns={columns.map((column) => ({ ...column, sortable: false }))}
        loading={query.isFetching}
        rowCount={query.data?.total ?? 0}
        paginationModel={pagination}
        onPaginationModelChange={setPagination}
        onRowClick={(params) => {
          if (members || meets) setSelectedRow(params.row);
        }}
        sx={
          members || meets
            ? { "& .MuiDataGrid-row": { cursor: "pointer" } }
            : undefined
        }
        localeText={{
          noRowsLabel: "No results. Try adjusting your search or filters.",
        }}
      />
      {members && (
        <MemberMeetsDialog
          organizationId={organizationId}
          memberId={selectedRow?.id ?? null}
          memberName={selectedRow?.memberName ?? "member"}
          startDate={filters.startDate}
          endDate={filters.endDate}
          onClose={() => setSelectedRow(null)}
        />
      )}
      {meets && (
        <MeetDetailReport
          key={selectedRow?.id ?? "closed"}
          organizationId={organizationId}
          meetId={selectedRow?.id ?? null}
          filters={{ ...filters, organizationId, type, page: 1, limit: 100 }}
          onClose={() => setSelectedRow(null)}
        />
      )}
    </Stack>
  );
}
