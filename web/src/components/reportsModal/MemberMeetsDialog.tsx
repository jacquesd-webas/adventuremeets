import { useState } from "react";
import {
  Alert,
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
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import { useMemberMeetsQuery } from "../../hooks/useReportDetailQuery";
import { AttendeeReportStatus } from "./AttendeeReportStatus";

export function MemberMeetsDialog({
  organizationId,
  memberId,
  memberName,
  startDate,
  endDate,
  onClose,
}: {
  organizationId: string;
  memberId: string | null;
  memberName: string;
  startDate: string;
  endDate: string;
  onClose: () => void;
}) {
  const [exportError, setExportError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const query = useMemberMeetsQuery(
    organizationId,
    memberId,
    startDate,
    endDate,
  );
  const meetCount = query.data?.rows.length ?? 0;
  const downloadExcel = async () => {
    if (!query.data?.rows.length) return;
    setExportError(false);
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = query.data.rows.map((meet) => [
        meet.startTime
          ? new Date(meet.startTime).toLocaleDateString()
          : "Date TBC",
        meet.meetName ?? "",
        String(meet.status ?? "").replaceAll("-", " "),
      ]);
      const sheet = XLSX.utils.aoa_to_sheet([
        ["Date", "Meet", "Status"],
        ...rows,
      ]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Meet applications");
      XLSX.writeFile(workbook, "meet-applications.xlsx");
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };
  return (
    <Dialog open={Boolean(memberId)} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        Meets for {memberName}
        <IconButton aria-label="Close member meets" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {query.isLoading ? (
          <CircularProgress />
        ) : query.isError ? (
          <Alert severity="error">Could not load meets.</Alert>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary">
              {meetCount} meet{meetCount === 1 ? "" : "s"} applied for
            </Typography>
            {query.data?.rows.length ? (
              <TableContainer>
                <Table size="small" aria-label="Meet applications">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Meet</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {query.data.rows.map((meet) => (
                      <TableRow key={meet.id}>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          {meet.startTime
                            ? new Date(meet.startTime).toLocaleDateString()
                            : "Date TBC"}
                        </TableCell>
                        <TableCell>
                          {meet.meetName}
                          {query.data.organizationFields.org1 &&
                            meet.org1Value && (
                              <Typography
                                variant="caption"
                                display="block"
                                color="text.secondary"
                              >
                                {query.data.organizationFields.org1}:{" "}
                                {meet.org1Value}
                              </Typography>
                            )}
                          {query.data.organizationFields.org2 &&
                            meet.org2Value && (
                              <Typography
                                variant="caption"
                                display="block"
                                color="text.secondary"
                              >
                                {query.data.organizationFields.org2}:{" "}
                                {meet.org2Value}
                              </Typography>
                            )}
                        </TableCell>
                        <TableCell>
                          <AttendeeReportStatus
                            status={String(meet.status ?? "")}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography>No meet applications.</Typography>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        {exportError && (
          <Alert severity="error">Could not download Excel.</Alert>
        )}
        <Button
          startIcon={<DownloadIcon />}
          disabled={!meetCount || exporting}
          onClick={downloadExcel}
        >
          Download Excel
        </Button>
      </DialogActions>
    </Dialog>
  );
}
