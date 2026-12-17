import { useState } from "react";
import {
  Alert,
  Button,
  InputAdornment,
  Paper,
  Stack,
  TextField,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import SearchIcon from "@mui/icons-material/Search";
import type { GridColDef } from "@mui/x-data-grid";
import { DataTable } from "../DataTable";
import { useExportReport } from "../../hooks/useExportReport";
import { useReportQuery } from "../../hooks/useReportQuery";
import type { ReportRow } from "../../types/Report";

export function AuditLogReportResults({
  organizationId,
}: {
  organizationId: string;
}) {
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    startDate: "",
    endDate: "",
  });
  const [pagination, setPagination] = useState({ page: 0, pageSize: 10 });
  const exportReport = useExportReport();
  const invalidDates = Boolean(
    filters.startDate && filters.endDate && filters.startDate > filters.endDate,
  );
  const query = useReportQuery(
    {
      ...filters,
      organizationId,
      type: "audit-log",
      page: pagination.page + 1,
      limit: pagination.pageSize,
    },
    !invalidDates,
  );
  const updateFilter = (
    key: "search" | "startDate" | "endDate",
    value: string,
  ) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPagination((previous) => ({ ...previous, page: 0 }));
  };
  const columns: GridColDef<ReportRow>[] = [
    {
      field: "timestamp",
      headerName: "Date",
      width: 190,
      renderCell: ({ value }) =>
        value
          ? new Date(value).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "",
    },
    {
      field: "actorName",
      headerName: "User",
      width: 175,
      renderCell: ({ value }) => value || "—",
    },
    { field: "description", headerName: "Action", flex: 2, minWidth: 350 },
    { field: "meetName", headerName: "Meet", flex: 1, minWidth: 170 },
    { field: "attendeeName", headerName: "Attendee", flex: 1, minWidth: 170 },
  ];

  return (
    <Stack spacing={3}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
        <Stack spacing={2}>
          <TextField
            label="Search"
            value={filters.search}
            placeholder="Search actions, users, meets or attendees"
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
                  type: "audit-log",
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
      <DataTable
        rows={invalidDates || query.isError ? [] : (query.data?.rows ?? [])}
        columns={columns.map((column) => ({ ...column, sortable: false }))}
        loading={query.isFetching}
        rowCount={query.data?.total ?? 0}
        paginationModel={pagination}
        onPaginationModelChange={setPagination}
        localeText={{
          noRowsLabel:
            "No audit actions. Try adjusting your search or filters.",
        }}
      />
    </Stack>
  );
}
