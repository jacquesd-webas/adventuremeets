import { render, screen, within } from "@testing-library/react";
import { AttendeeStatusAlert } from "../AttendeeStatusAlert";
import AttendeeStatusEnum from "../../../types/AttendeeStatusEnum";

describe("AttendeeStatusAlert", () => {
  it("shows a blue payment required status for a confirmed attendee with a balance", () => {
    render(
      <AttendeeStatusAlert
        status={AttendeeStatusEnum.Confirmed}
        paymentRequired
        actionComponent={<button type="button">PAY NOW</button>}
      />,
    );

    expect(
      screen.getByText("Confirmed - Payment required"),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveClass("MuiAlert-filledInfo");
    expect(
      within(screen.getByRole("alert")).getByRole("button", {
        name: "PAY NOW",
      }),
    ).toBeInTheDocument();
  });

  it("keeps the green confirmed status when nothing is due", () => {
    render(<AttendeeStatusAlert status={AttendeeStatusEnum.Confirmed} />);

    expect(screen.getByText("Confirmed")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveClass("MuiAlert-filledSuccess");
  });

  it("shows Confirmed - Paid in the status box after full payment", () => {
    render(
      <AttendeeStatusAlert status={AttendeeStatusEnum.Confirmed} paymentPaid />,
    );

    expect(screen.getByText("Confirmed - Paid")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveClass("MuiAlert-filledSuccess");
  });
});
