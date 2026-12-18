import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PayfastPaymentCallbackPage from "../PayfastPaymentCallbackPage";
import { useStitchPaymentLinkQuery } from "../../hooks/useStitchPaymentLinkQuery";

vi.mock("../../hooks/useStitchPaymentLinkQuery", () => ({
  useStitchPaymentLinkQuery: vi.fn(),
}));

describe("PayfastPaymentCallbackPage", () => {
  it("uses the reference to show confirmed payment and application status", () => {
    vi.mocked(useStitchPaymentLinkQuery).mockReturnValue({
      data: { status: "paid", meetCode: "meet-code", attendeeId: "attendee-1" },
      isLoading: false,
    } as any);
    render(
      <MemoryRouter
        initialEntries={["/payments/payfast/callback?reference=payment-1"]}
      >
        <PayfastPaymentCallbackPage />
      </MemoryRouter>,
    );
    expect(useStitchPaymentLinkQuery).toHaveBeenCalledWith(
      "payment-1",
      true,
      "payfast",
    );
    expect(screen.getByText("Thank you for your payment")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View application status" }),
    ).toHaveAttribute("href", "/meets/meet-code/attendee-1");
  });
});
