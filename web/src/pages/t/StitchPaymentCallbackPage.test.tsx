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

    expect(useStitchPaymentLinkQuery).toHaveBeenCalledWith("payment-1", true);
    expect(screen.getByText("Payment not yet confirmed")).toBeInTheDocument();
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
    expect(useStitchPaymentLinkQuery).toHaveBeenCalledWith("payment-2", true);
  });

  it("thanks the attendee only after the verified webhook marks payment paid", () => {
    vi.mocked(useStitchPaymentLinkQuery).mockReturnValue({
      data: {
        meetCode: "share-1",
        attendeeId: "attendee-1",
        status: "paid",
        link: null,
      },
    } as any);
    render(
      <MemoryRouter
        initialEntries={[
          "/payments/stitch/callback?merchantReference=payment-1",
        ]}
      >
        <StitchPaymentCallbackPage />
      </MemoryRouter>,
    );
    expect(screen.getByText("Thank you for your payment")).toBeInTheDocument();
  });

  it("does not thank the attendee for a failed payment", () => {
    vi.mocked(useStitchPaymentLinkQuery).mockReturnValue({
      data: {
        meetCode: "share-1",
        attendeeId: "attendee-1",
        status: "failed",
        link: null,
      },
    } as any);
    render(
      <MemoryRouter
        initialEntries={[
          "/payments/stitch/callback?merchantReference=payment-1",
        ]}
      >
        <StitchPaymentCallbackPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByText("Payment could not be confirmed"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Thank you for your payment"),
    ).not.toBeInTheDocument();
  });
});
