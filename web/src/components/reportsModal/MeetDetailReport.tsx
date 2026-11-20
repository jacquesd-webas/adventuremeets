import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import { useMeetDetailQuery } from "../../hooks/useReportDetailQuery";
import { useExportReport } from "../../hooks/useExportReport";
import type { ReportFilters } from "../../types/Report";
import { AttendeeReportStatus } from "./AttendeeReportStatus";
import { OriginTag } from "./OriginTag";

export function MeetDetailReport({
  organizationId,
  meetId,
  filters,
  onClose,
}: {
  organizationId: string;
  meetId: string | null;
  filters: ReportFilters;
  onClose: () => void;
}) {
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(
    {},
  );
  const query = useMeetDetailQuery(organizationId, meetId);
  const exportReport = useExportReport();
  const filteredRows =
    query.data?.rows.filter((row) =>
      query.data.columns.every((column) => {
        const filter = columnFilters[column.key]?.trim().toLocaleLowerCase();
        if (!filter) return true;
        const value = String(row[column.key] ?? "");
        const displayedValue =
          column.key === "status" &&
          (value === "checked-in" || value === "attended")
            ? "Attended"
            : value.replaceAll("-", " ");
        return displayedValue.toLocaleLowerCase().includes(filter);
      }),
    ) ?? [];
  return (
    <Dialog open={Boolean(meetId)} onClose={onClose} fullWidth maxWidth="xl">
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        {query.data?.meetName ?? "Meet detail report"}
        <IconButton aria-label="Close meet detail" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 1 }}>
        {query.isLoading ? (
          <CircularProgress />
        ) : query.isError ? (
          <Alert severity="error">Could not load meet detail.</Alert>
        ) : query.data ? (
          <Box sx={{ overflowX: "auto" }}>
            <Table
              size="small"
              sx={{
                "& .MuiTableCell-root": {
                  px: 0.75,
                  py: 0.35,
                  fontSize: "0.6875rem",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                },
              }}
            >
              <TableHead>
                <TableRow>
                  {query.data.columns.map((column) => (
                    <TableCell
                      key={column.key}
                      align={column.key === "signupMethod" ? "center" : "left"}
                    >
                      {column.label}
                    </TableCell>
                  ))}
                </TableRow>
                <TableRow>
                  {query.data.columns.map((column) => (
                    <TableCell
                      key={column.key}
                      align={column.key === "signupMethod" ? "center" : "left"}
                    >
                      <TextField
                        size="small"
                        type="search"
                        placeholder="Filter"
                        value={columnFilters[column.key] ?? ""}
                        onChange={(event) =>
                          setColumnFilters((current) => ({
                            ...current,
                            [column.key]: event.target.value,
                          }))
                        }
                        inputProps={{ "aria-label": `Filter ${column.label}` }}
                        sx={{
                          minWidth: column.key === "signupMethod" ? 72 : 110,
                          "& .MuiInputBase-input": {
                            fontSize: "0.6875rem",
                            px: 0.5,
                            py: 0.5,
                          },
                        }}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRows.map((row, index) => (
                  <TableRow key={index}>
                    {query.data.columns.map((column) => (
                      <TableCell
                        key={column.key}
                        align={
                          column.key === "signupMethod" ? "center" : "left"
                        }
                      >
                        {column.key === "status" ? (
                          <AttendeeReportStatus
                            status={String(row[column.key] ?? "")}
                          />
                        ) : column.key === "signupMethod" ? (
                          <OriginTag origin={String(row[column.key] ?? "")} />
                        ) : (
                          String(row[column.key] ?? "")
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
                {query.data.rows.length > 0 && filteredRows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={query.data.columns.length}
                      align="center"
                    >
                      No attendees match these filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions>
        {exportReport.isError && (
          <Alert severity="error">Could not download Excel.</Alert>
        )}
        <Button
          startIcon={<DownloadIcon />}
          disabled={!meetId || exportReport.isPending}
          onClick={() =>
            meetId &&
            exportReport.mutate({
              ...filters,
              type: "meet-details",
              organizationId,
              meetId,
            })
          }
        >
          Download Excel
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
