import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportResults } from "../ReportResults";
import { useReportQuery } from "../../../hooks/useReportQuery";
import { useExportReport } from "../../../hooks/useExportReport";
import {
  useMeetDetailQuery,
  useMemberMeetsQuery,
} from "../../../hooks/useReportDetailQuery";

vi.mock("../../../hooks/useReportQuery", () => ({ useReportQuery: vi.fn() }));
vi.mock("../../../hooks/useExportReport", () => ({ useExportReport: vi.fn() }));
vi.mock("../../../hooks/useReportDetailQuery", () => ({
  useMeetDetailQuery: vi.fn(),
  useMemberMeetsQuery: vi.fn(),
}));
const mockQuery = vi.mocked(useReportQuery);
const mockExport = vi.mocked(useExportReport);
const mockMeetDetail = vi.mocked(useMeetDetailQuery);
const mockMemberMeets = vi.mocked(useMemberMeetsQuery);
const mutate = vi.fn();
const excel = vi.hoisted(() => ({
  rows: vi.fn(),
  write: vi.fn(),
}));
vi.mock("xlsx", () => ({
  utils: {
    aoa_to_sheet: excel.rows,
    book_new: () => ({}),
    book_append_sheet: vi.fn(),
  },
  writeFile: excel.write,
}));

describe("ReportResults", () => {
  beforeEach(() => {
    mockQuery.mockReturnValue({
      data: { rows: [], total: 0 },
      isFetching: false,
      isError: false,
    } as unknown as ReturnType<typeof useReportQuery>);
    mutate.mockReset();
    excel.rows.mockReset();
    excel.write.mockReset();
    mockExport.mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useExportReport>);
    mockMeetDetail.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useMeetDetailQuery>);
    mockMemberMeets.mockReturnValue({
      data: { rows: [], organizationFields: {} },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useMemberMeetsQuery>);
  });

  it("sends search and inclusive date filters to the query", () => {
    render(<ReportResults organizationId="org" type="attendees" />);
    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "Alice" },
    });
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-09-01" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-09-15" },
    });
    expect(mockQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({
        organizationId: "org",
        type: "attendees",
        search: "Alice",
        startDate: "2026-09-01",
        endDate: "2026-09-15",
        page: 1,
      }),
      true,
    );
  });

  it("prevents fetching reversed date ranges and clears filters", () => {
    render(<ReportResults organizationId="org" type="meets" />);
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-09-15" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-09-01" },
    });
    expect(
      screen.getByText("The end date must be on or after the start date."),
    ).toBeInTheDocument();
    expect(mockQuery).toHaveBeenLastCalledWith(expect.anything(), false);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(mockQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ startDate: "", endDate: "", page: 1 }),
      true,
    );
  });

  it("opens a person's meet applications and statuses and exports the three-column detail", async () => {
    mockQuery.mockReturnValue({
      data: {
        rows: [
          {
            id: "member-1",
            memberName: "Alice Member",
            email: "alice@example.com",
            meetCount: 2,
            org1Value: "12345",
            org2Value: "Hikers",
          },
        ],
        total: 1,
        organizationFields: { org1: "Membership number", org2: "Club" },
      },
      isFetching: false,
      isError: false,
    } as unknown as ReturnType<typeof useReportQuery>);
    mockMemberMeets.mockReturnValue({
      data: {
        rows: [
          {
            id: "meet-1",
            meetName: "Morning walk",
            startTime: "2026-09-15T09:00:00Z",
            status: "attended",
            org1Value: "12345",
            org2Value: "Hikers",
          },
          {
            id: "meet-2",
            meetName: "Afternoon walk",
            startTime: "2026-09-16T09:00:00Z",
            status: "waitlisted",
          },
        ],
        organizationFields: { org1: "Membership number", org2: "Club" },
      },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useMemberMeetsQuery>);

    render(<ReportResults organizationId="org" type="members" />);
    expect(
      screen.getByRole("columnheader", { name: "Membership number" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ type: "members", organizationId: "org" }),
    );
    fireEvent.click(screen.getByText("Alice Member"));

    expect(screen.getByText("Meets for Alice Member")).toBeInTheDocument();
    expect(screen.getByText("2 meets applied for")).toBeInTheDocument();
    const applications = screen.getByRole("table", {
      name: "Meet applications",
    });
    expect(
      within(applications)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Date", "Meet", "Status"]);
    expect(within(applications).getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("Morning walk")).toBeInTheDocument();
    expect(screen.getByText("Afternoon walk")).toBeInTheDocument();
    expect(screen.getByText("Attended")).toBeInTheDocument();
    expect(screen.getByText("Waitlisted")).toBeInTheDocument();
    expect(screen.getByText("Membership number: 12345")).toBeInTheDocument();
    expect(screen.getByText("Club: Hikers")).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Download Excel",
      }),
    );
    await waitFor(() => expect(excel.write).toHaveBeenCalled());
    expect(excel.rows).toHaveBeenCalledWith([
      ["Date", "Meet", "Status"],
      ["9/15/2026", "Morning walk", "attended"],
      ["9/16/2026", "Afternoon walk", "waitlisted"],
    ]);
    expect(excel.write).toHaveBeenCalledWith({}, "meet-applications.xlsx");
  });

  it("shows configured organization fields in the attendance report", () => {
    mockQuery.mockReturnValue({
      data: {
        rows: [{ id: "attendee-1", attendeeName: "Alice", org1Value: "12345" }],
        total: 1,
        organizationFields: { org1: "Membership number" },
      },
      isFetching: false,
      isError: false,
    } as unknown as ReturnType<typeof useReportQuery>);

    render(<ReportResults organizationId="org" type="attendees" />);
    expect(
      screen.getByRole("columnheader", { name: "Membership number" }),
    ).toBeInTheDocument();
    expect(screen.getByText("12345")).toBeInTheDocument();
  });

  it("opens all meet detail columns and exports the selected meet", () => {
    mockQuery.mockReturnValue({
      data: {
        rows: [{ id: "meet-1", meetName: "Morning walk", status: "Completed" }],
        total: 1,
      },
      isFetching: false,
      isError: false,
    } as unknown as ReturnType<typeof useReportQuery>);
    mockMeetDetail.mockReturnValue({
      data: {
        meetName: "Morning walk",
        columns: [
          { key: "signupMethod", label: "Origin" },
          { key: "hidden", label: "Private question" },
        ],
        rows: [
          { signupMethod: "I", hidden: "Yes" },
          { signupMethod: "S", hidden: "No" },
        ],
      },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useMeetDetailQuery>);

    render(<ReportResults organizationId="org" type="meets" />);
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ type: "meets", organizationId: "org" }),
    );
    fireEvent.click(screen.getByRole("row", { name: /Morning walk/ }));

    expect(screen.getByText("Private question")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Origin" })).toHaveClass(
      "MuiTableCell-alignCenter",
    );
    expect(screen.getByText("I").closest("td")).toHaveClass(
      "MuiTableCell-alignCenter",
    );
    fireEvent.change(screen.getByRole("searchbox", { name: "Filter Origin" }), {
      target: { value: "I" },
    });
    expect(screen.getByText("I")).toBeInTheDocument();
    expect(screen.queryByText("S")).not.toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Filter Private question" }),
      {
        target: { value: "No" },
      },
    );
    expect(
      screen.getByText("No attendees match these filters."),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Filter Private question" }),
      {
        target: { value: "Yes" },
      },
    );
    expect(screen.getByText("Yes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ type: "meet-details", meetId: "meet-1" }),
    );
  });
});
