import { fireEvent, render, screen } from "@testing-library/react";
import { AttendeePaymentAction } from "../AttendeePaymentAction";
import { useCreateAttendeeStitchPaymentLink } from "../../../hooks/useCreateAttendeeStitchPaymentLink";

vi.mock("../../../hooks/useCreateAttendeeStitchPaymentLink", () => ({
  useCreateAttendeeStitchPaymentLink: vi.fn(),
}));

const props = {
  meetCode: "share-1",
  attendeeId: "attendee-1",
  amountDueCents: 10000,
  amountPaidCents: 2500,
};

describe("AttendeePaymentAction", () => {
  beforeEach(() => {
    vi.mocked(useCreateAttendeeStitchPaymentLink).mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(new Error("Stitch unavailable")),
      isPending: false,
      isError: false,
      error: null,
    } as any);
  });

  it("offers payment for the outstanding amount", () => {
    render(<AttendeePaymentAction {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "PAY NOW" }));
    expect(
      useCreateAttendeeStitchPaymentLink().mutateAsync,
    ).toHaveBeenCalledWith({
      meetCode: "share-1",
      attendeeId: "attendee-1",
    });
  });

  it("requests a PayFast checkout when the organisation uses PayFast", () => {
    render(<AttendeePaymentAction {...props} paymentProvider="payfast" />);
    fireEvent.click(screen.getByRole("button", { name: "PAY NOW" }));
    expect(
      useCreateAttendeeStitchPaymentLink().mutateAsync,
    ).toHaveBeenCalledWith({
      meetCode: "share-1",
      attendeeId: "attendee-1",
      provider: "payfast",
    });
  });

  it("shows no separate payment indication when paid or nothing is due", () => {
    const { rerender } = render(
      <AttendeePaymentAction {...props} amountPaidCents={10000} />,
    );
    expect(screen.queryByText("Paid")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "PAY NOW" }),
    ).not.toBeInTheDocument();
    rerender(
      <AttendeePaymentAction
        {...props}
        amountDueCents={0}
        amountPaidCents={0}
      />,
    );
    expect(screen.queryByText("Paid")).not.toBeInTheDocument();
  });

  it("shows link creation errors", () => {
    vi.mocked(useCreateAttendeeStitchPaymentLink).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      isError: true,
      error: new Error("Stitch unavailable"),
    } as any);
    render(<AttendeePaymentAction {...props} />);
    expect(screen.getByText("Stitch unavailable")).toBeInTheDocument();
  });
});
