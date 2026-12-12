import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MaintenanceBanner } from "../MaintenanceBanner";

describe("MaintenanceBanner", () => {
  it("shows a changed message after the previous one was dismissed", () => {
    const { rerender } = render(<MaintenanceBanner message="First notice" />);

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss maintenance notice" }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(<MaintenanceBanner message="Updated notice" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Updated notice");
  });
});
