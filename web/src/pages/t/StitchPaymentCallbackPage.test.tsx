import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StitchPaymentCallbackPage from "../StitchPaymentCallbackPage";
import { useStitchPaymentLinkQuery } from "../../hooks/useStitchPaymentLinkQuery";

vi.mock("../../hooks/useStitchPaymentLinkQuery", () => ({
  useStitchPaymentLinkQuery: vi.fn(),
}));

describe("StitchPaymentCallbackPage", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.mocked(useStitchPaymentLinkQuery).mockReturnValue({
      data: {
        meetCode: "share-1",
        attendeeId: "attendee-1",
        status: "pending",
        link: "https://express.stitch.money/pay",
      },
    } as any);
  });

  it("looks up the payment reference and links to the attendee application", () => {
    render(
      <MemoryRouter
        initialEntries={[
          "/payments/stitch/callback?merchantReference=payment-1",
        ]}
      >
        <StitchPaymentCallbackPage />
      </MemoryRouter>,
    );

    expect(useStitchPaymentLinkQuery).toHaveBeenCalledWith("payment-1");
    expect(screen.getByText("Thank you for your payment")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View application status" }),
    ).toHaveAttribute("href", "/meets/share-1/attendee-1");
  });

  it("uses the checkout reference saved in the browser", () => {
    window.sessionStorage.setItem("stitchPaymentId", "payment-2");
    render(
      <MemoryRouter initialEntries={["/payments/stitch/callback"]}>
        <StitchPaymentCallbackPage />
      </MemoryRouter>,
    );
    expect(useStitchPaymentLinkQuery).toHaveBeenCalledWith("payment-2");
  });
});
