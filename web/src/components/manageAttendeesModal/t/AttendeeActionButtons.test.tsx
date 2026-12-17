import { fireEvent, render, screen } from "@testing-library/react";
import { AttendeeActionButtons } from "../AttendeeActionButtons";
import AttendeeStatusEnum from "../../../types/AttendeeStatusEnum";

describe("AttendeeActionButtons", () => {
  it("renders action buttons and updates status", () => {
    const onUpdateStatus = vi.fn();
    render(
      <AttendeeActionButtons
        attendee={{ id: "a1", status: AttendeeStatusEnum.Pending }}
        onUpdateStatus={onUpdateStatus}
      />,
    );

    fireEvent.click(screen.getByText("Accept"));
    expect(onUpdateStatus).toHaveBeenCalledWith(AttendeeStatusEnum.Confirmed);
  });

  it("shows checked-in state", () => {
    const onUpdateStatus = vi.fn();
    render(
      <AttendeeActionButtons
        attendee={{ id: "a1", status: AttendeeStatusEnum.CheckedIn }}
        onUpdateStatus={onUpdateStatus}
      />,
    );

    expect(screen.getByText("Checked In")).toBeInTheDocument();
    expect(screen.queryByText("Accept")).toBeNull();
  });

  it("keeps the manual paid control for a confirmed attendee", () => {
    const onPaid = vi.fn();
    render(
      <AttendeeActionButtons
        attendee={{
          status: AttendeeStatusEnum.Confirmed,
          amountDueCents: 5000,
          amountPaidCents: 2500,
        }}
        onUpdateStatus={vi.fn()}
        onPaid={onPaid}
        hasAmount
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "PAID" }));
    expect(onPaid).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Payment link" })).toBeNull();
  });

  it("keeps the original deposit toggle when the meet has a deposit", () => {
    render(
      <AttendeeActionButtons
        attendee={{ status: AttendeeStatusEnum.Confirmed, amountDueCents: 0 }}
        onUpdateStatus={vi.fn()}
        onPaid={vi.fn()}
        hasAmount
        hasDeposit
      />,
    );

    expect(
      screen.getByRole("button", { name: "PAID DEP" }),
    ).toBeInTheDocument();
  });

  it("labels the rejection action Cancel only after a placement was notified", () => {
    const onUpdateStatus = vi.fn();
    const { rerender } = render(
      <AttendeeActionButtons
        attendee={{
          status: AttendeeStatusEnum.Confirmed,
          respondedAt: "2026-01-01",
        }}
        onUpdateStatus={onUpdateStatus}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onUpdateStatus).toHaveBeenCalledWith(AttendeeStatusEnum.Rejected);

    rerender(
      <AttendeeActionButtons
        attendee={{
          status: AttendeeStatusEnum.Waitlisted,
          respondedAt: "2026-01-01",
        }}
        onUpdateStatus={onUpdateStatus}
      />,
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();

    rerender(
      <AttendeeActionButtons
        attendee={{ status: AttendeeStatusEnum.Waitlisted, respondedAt: null }}
        onUpdateStatus={onUpdateStatus}
      />,
    );
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
  });
});
