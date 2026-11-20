import { render, screen } from "@testing-library/react";
import { AttendeeReportStatus } from "../AttendeeReportStatus";

describe("AttendeeReportStatus", () => {
  it.each([
    ["confirmed", "Confirmed", "MuiChip-colorSuccess"],
    ["checked-in", "Attended", "MuiChip-colorSuccess"],
    ["no-show", "No show", "MuiChip-colorError"],
    ["waitlisted", "Waitlisted", "MuiChip-colorWarning"],
    ["invited", "Invited", "MuiChip-colorInfo"],
  ])("styles %s as %s", (status, label, colorClass) => {
    render(<AttendeeReportStatus status={status} />);
    const chip = screen.getByText(label).closest(".MuiChip-root");
    expect(chip).toHaveClass(colorClass);
    expect(chip).toHaveStyle({ fontSize: "inherit" });
  });

  it("shows a no-show after check-in is completed", () => {
    render(<AttendeeReportStatus status="confirmed" checkinCompleted />);
    expect(screen.getByText("No show")).toBeInTheDocument();
  });
});
