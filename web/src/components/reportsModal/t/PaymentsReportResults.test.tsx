import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentsReportResults } from "../PaymentsReportResults";
import { useReportQuery } from "../../../hooks/useReportQuery";
import { useExportReport } from "../../../hooks/useExportReport";

vi.mock("../../../hooks/useReportQuery", () => ({ useReportQuery: vi.fn() }));
vi.mock("../../../hooks/useExportReport", () => ({ useExportReport: vi.fn() }));

const mockQuery = vi.mocked(useReportQuery);
const mockExport = vi.mocked(useExportReport);
const mutate = vi.fn();

describe("PaymentsReportResults", () => {
  beforeEach(() => {
    mutate.mockReset();
    mockQuery.mockReturnValue({
      data: {
        rows: [
          {
            id: "payment-1",
            transactionAt: "2026-12-01T10:00:00Z",
            meetName: "Morning walk",
            attendeeName: "Alice",
            email: "alice@example.com",
            provider: "manual",
            createdByName: "Jane Smith",
            amountCents: -5000,
            currencyCode: "ZAR",
            status: "reversed",
            merchantReference: "manual-1",
          },
        ],
        total: 1,
      },
      isFetching: false,
      isError: false,
    } as unknown as ReturnType<typeof useReportQuery>);
    mockExport.mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useExportReport>);
  });

  it("sends payment filters to the query and export", () => {
    render(<PaymentsReportResults organizationId="org-a" />);
    expect(
      screen.getByText(/Includes payment links and manual adjustments/),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "manual-1" },
    });
    expect(mockQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({
        organizationId: "org-a",
        type: "payments",
        search: "manual-1",
      }),
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ type: "payments", search: "manual-1" }),
    );
  });
});
