import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuditLogReportResults } from "../AuditLogReportResults";
import { useReportQuery } from "../../../hooks/useReportQuery";
import { useExportReport } from "../../../hooks/useExportReport";

vi.mock("../../../hooks/useReportQuery", () => ({ useReportQuery: vi.fn() }));
vi.mock("../../../hooks/useExportReport", () => ({ useExportReport: vi.fn() }));

const mockQuery = vi.mocked(useReportQuery);
const mockExport = vi.mocked(useExportReport);
const mutate = vi.fn();

describe("AuditLogReportResults", () => {
  beforeEach(() => {
    mutate.mockReset();
    mockQuery.mockReturnValue({
      data: { rows: [], total: 0 },
      isFetching: false,
      isError: false,
    } as unknown as ReturnType<typeof useReportQuery>);
    mockExport.mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useExportReport>);
  });

  it("filters and exports organisation audit actions", () => {
    render(<AuditLogReportResults organizationId="org-a" />);
    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "payment" },
    });
    expect(mockQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({
        organizationId: "org-a",
        type: "audit-log",
        search: "payment",
      }),
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ type: "audit-log", search: "payment" }),
    );
  });
});
