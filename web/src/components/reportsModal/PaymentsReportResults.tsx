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
import DownloadIcon from "@mui/icons-material/Download";
import SearchIcon from "@mui/icons-material/Search";
import type { GridColDef } from "@mui/x-data-grid";
import { DataTable } from "../DataTable";
import { useExportReport } from "../../hooks/useExportReport";
import { useReportQuery } from "../../hooks/useReportQuery";
import type { ReportRow } from "../../types/Report";

const paymentStatuses = [
  "initiating",
  "pending",
  "paid",
  "failed",
  "expired",
  "superseded",
  "reversed",
];

function formatAmount(cents: number | string | undefined, currency?: string) {
  const amount = Number(cents ?? 0) / 100;
  if (!Number.isFinite(amount)) return "";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "ZAR",
    }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

export function PaymentsReportResults({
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
      type: "payments",
      page: pagination.page + 1,
      limit: pagination.pageSize,
    },
    !invalidDates,
  );
  const updateFilter = (key: keyof typeof filters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPagination((previous) => ({ ...previous, page: 0 }));
  };
  const columns: GridColDef<ReportRow>[] = [
    {
      field: "transactionAt",
      headerName: "Transaction date",
      width: 190,
      renderCell: ({ value }) =>
        value
          ? new Date(value).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "",
    },
    { field: "meetName", headerName: "Meet", flex: 1, minWidth: 180 },
    { field: "attendeeName", headerName: "Attendee", flex: 1, minWidth: 170 },
    { field: "email", headerName: "Email", flex: 1, minWidth: 190 },
    { field: "provider", headerName: "Provider", width: 110 },
    {
      field: "createdByName",
      headerName: "Recorded by",
      width: 160,
      renderCell: ({ row }) =>
        row.provider === "manual" ? row.createdByName || "Unknown" : "—",
    },
    {
      field: "amountCents",
      headerName: "Amount",
      width: 135,
      renderCell: ({ row }) => formatAmount(row.amountCents, row.currencyCode),
    },
    {
      field: "status",
      headerName: "Status",
      width: 125,
      renderCell: ({ value }) => (
        <Typography sx={{ textTransform: "capitalize" }}>
          {String(value ?? "")}
        </Typography>
      ),
    },
    {
      field: "merchantReference",
      headerName: "Reference",
      flex: 1,
      minWidth: 220,
    },
    {
      field: "providerPaymentId",
      headerName: "Provider payment ID",
      flex: 1,
      minWidth: 210,
    },
  ];

  return (
    <Stack spacing={3}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
        <Stack spacing={2}>
          <TextField
            label="Search"
            value={filters.search}
            placeholder="Search meets, attendees or payment references"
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
              select
              label="Payment status"
              value={filters.status}
              onChange={(event) => updateFilter("status", event.target.value)}
              size="small"
              sx={{ flex: 1, minWidth: 160 }}
            >
              <MenuItem value="">All statuses</MenuItem>
              {paymentStatuses.map((status) => (
                <MenuItem
                  key={status}
                  value={status}
                  sx={{ textTransform: "capitalize" }}
                >
                  {status}
                </MenuItem>
              ))}
            </TextField>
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
                  type: "payments",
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
      <Typography variant="body2" color="text.secondary">
        Includes payment links and manual adjustments. Only paid entries and
        reversals change the attendee’s amount paid.
      </Typography>
      <DataTable
        rows={invalidDates || query.isError ? [] : (query.data?.rows ?? [])}
        columns={columns.map((column) => ({ ...column, sortable: false }))}
        loading={query.isFetching}
        rowCount={query.data?.total ?? 0}
        paginationModel={pagination}
        onPaginationModelChange={setPagination}
        localeText={{
          noRowsLabel: "No transactions. Try adjusting your search or filters.",
        }}
      />
    </Stack>
  );
}
