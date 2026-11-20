import { fireEvent, render, screen } from "@testing-library/react";
import { AttendeeCheckinItem } from "../AttendeeCheckinItem";

describe("AttendeeCheckinItem", () => {
  it("shows the checked icon instead of the spinner when a checked-in row is still syncing", () => {
    const { container } = render(
      <AttendeeCheckinItem
        attendee={{
          id: "attendee-1",
          name: "Alex Example",
          email: "alex@example.com",
          phone: "",
        }}
        isCheckingIn
        isChecked
        syncState="queued"
        showDivider={false}
        onCheckin={vi.fn()}
        onUndo={vi.fn()}
      />,
    );

    expect(screen.getByText("Pending sync")).toBeInTheDocument();
    expect(
      container.querySelector('svg[data-testid="CheckBoxIcon"]'),
    ).toBeTruthy();
    expect(container.querySelector(".MuiCircularProgress-root")).toBeNull();
  });

  it("opens undo without checking in again when its button is tapped", () => {
    const onCheckin = vi.fn();
    const onUndo = vi.fn();
    const attendee = {
      id: "attendee-1",
      name: "Alex Example",
      email: "alex@example.com",
      phone: "",
    };

    render(
      <AttendeeCheckinItem
        attendee={attendee}
        isCheckingIn={false}
        isChecked
        showDivider={false}
        onCheckin={onCheckin}
        onUndo={onUndo}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Undo check-in for Alex Example" }),
    );

    expect(onUndo).toHaveBeenCalledWith(attendee);
    expect(onCheckin).not.toHaveBeenCalled();
  });

  it("opens undo when a checked-in attendee row is tapped", () => {
    const onCheckin = vi.fn();
    const onUndo = vi.fn();
    const attendee = {
      id: "attendee-1",
      name: "Alex Example",
      email: "",
      phone: "",
    };

    render(
      <AttendeeCheckinItem
        attendee={attendee}
        isCheckingIn={false}
        isChecked
        showDivider={false}
        onCheckin={onCheckin}
        onUndo={onUndo}
      />,
    );

    fireEvent.click(screen.getByText("Alex Example"));

    expect(onUndo).toHaveBeenCalledWith(attendee);
    expect(onCheckin).not.toHaveBeenCalled();
  });
});
