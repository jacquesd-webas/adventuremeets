import { useMutation } from "@tanstack/react-query";
import { useApi } from "./useApi";
import type { ReportFilters } from "../types/Report";

export function useExportReport() {
  const api = useApi();
  return useMutation({
    mutationFn: async (filters: ReportFilters & { meetId?: string }) => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== "") params.set(key, String(value));
      });
      const blob = await api.getBlob(`/reports/export?${params.toString()}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const fileName = {
        attendees: "all-attendance-report",
        meets: "all-meets-summary",
        members: "member-summary",
        payments: "payments-report",
        "audit-log": "audit-log-report",
        "meet-details": "meet-detail-report",
      }[filters.type];
      link.download = `${fileName}${filters.meetId ? `-${filters.meetId}` : ""}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
}
