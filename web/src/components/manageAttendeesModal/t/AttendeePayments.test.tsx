import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AttendeePayments } from "../AttendeePayments";

const updateMeetAttendeeAsync = vi.fn();
const resetUpdateMeetAttendee = vi.fn();
const createPaymentLinkAsync = vi.fn();
let paymentProvider: "stitch" | "payfast" = "stitch";

vi.mock("../../../hooks/useUpdateMeetAttendee", () => ({
  useUpdateMeetAttendee: () => ({
    updateMeetAttendeeAsync,
    resetUpdateMeetAttendee,
    isLoading: false,
    error: null,
  }),
}));

vi.mock("../../../hooks/useCreateStitchPaymentLink", () => ({
  useCreateStitchPaymentLink: () => ({
    mutateAsync: createPaymentLinkAsync,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

vi.mock("../../../hooks/useFetchMeet", () => ({
  useFetchMeet: () => ({ data: { organizationId: "org-1" } }),
}));

vi.mock("../../../hooks/useFetchOrganization", () => ({
  useFetchOrganization: () => ({ data: { paymentProvider } }),
}));

describe("AttendeePayments", () => {
  beforeEach(() => {
    updateMeetAttendeeAsync.mockReset();
    resetUpdateMeetAttendee.mockReset();
    createPaymentLinkAsync.mockReset();
    paymentProvider = "stitch";
  });

  it("puts PAYMENT LINK after the badge and opens the message flow", async () => {
    const onPaymentLinkReady = vi.fn();
    createPaymentLinkAsync.mockResolvedValue({
      paymentId: "payment-1",
      link: "https://express.stitch.money/pay",
    });
    render(
      <AttendeePayments
        meetId="meet-1"
        attendeeId="attendee-1"
        attendeeEmail="alex@example.com"
        attendeeStatus="confirmed"
        amountDueCents={10000}
        amountPaidCents={0}
        canManageMeet
        onPaymentLinkReady={onPaymentLinkReady}
      />,
    );

    const badge = screen.getByText("NOT PAID").closest(".MuiChip-root");
    const button = screen.getByRole("button", { name: "PAYMENT LINK" });
    expect(badge?.nextElementSibling).toBe(button);
    fireEvent.click(button);
    await waitFor(() =>
      expect(onPaymentLinkReady).toHaveBeenCalledWith({
        attendeeId: "attendee-1",
        paymentId: "payment-1",
        link: "https://express.stitch.money/pay",
      }),
    );
  });

  it("creates a PayFast link when the organisation uses PayFast", async () => {
    paymentProvider = "payfast";
    createPaymentLinkAsync.mockResolvedValue({
      paymentId: "payment-1",
      link: "https://app.example.com/payments/payfast/start/payment-1",
    });
    const onPaymentLinkReady = vi.fn();
    render(
      <AttendeePayments
        meetId="meet-1"
        attendeeId="attendee-1"
        attendeeEmail="alex@example.com"
        attendeeStatus="confirmed"
        amountDueCents={10000}
        amountPaidCents={0}
        canManageMeet
        onPaymentLinkReady={onPaymentLinkReady}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "PAYMENT LINK" }));
    await waitFor(() =>
      expect(createPaymentLinkAsync).toHaveBeenCalledWith({
        meetId: "meet-1",
        attendeeId: "attendee-1",
        provider: "payfast",
      }),
    );
    expect(onPaymentLinkReady).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "payfast" }),
    );
  });

  it("shows the partial paid badge and saves both amounts", async () => {
    updateMeetAttendeeAsync.mockResolvedValue({});
    render(
      <AttendeePayments
        meetId="meet-1"
        attendeeId="attendee-1"
        amountDueCents={10000}
        amountPaidCents={5000}
        currencySymbol="R"
        canManageMeet
      />,
    );

    expect(screen.getByText("Payment:").nextElementSibling).toContainElement(
      screen.getByText("R100.00 due"),
    );
    const badge = screen.getByText("R50 PAID").closest(".MuiChip-root");
    expect(badge).toHaveClass("MuiChip-colorWarning");
    expect(getComputedStyle(badge!).borderRadius).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Edit payments" }));
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Amount due (R)" }),
      {
        target: { value: "120.00" },
      },
    );
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Amount paid (R)" }),
      {
        target: { value: "75.00" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
        meetId: "meet-1",
        attendeeId: "attendee-1",
        amountDueCents: 12000,
        amountPaidCents: 7500,
      });
    });
  });

  it("shows a paid badge when the balance is paid in full", () => {
    render(
      <AttendeePayments
        meetId="meet-1"
        attendeeId="attendee-1"
        amountDueCents={10000}
        amountPaidCents={10000}
        currencySymbol="R"
        canManageMeet
      />,
    );

    expect(screen.getByText("Payment:").nextElementSibling).toContainElement(
      screen.getByText("R100.00 due"),
    );
    expect(screen.getByText("PAID").closest(".MuiChip-root")).toHaveClass(
      "MuiChip-colorSuccess",
    );
  });

  it("shows a red not paid badge when no amount has been paid", () => {
    render(
      <AttendeePayments
        meetId="meet-1"
        attendeeId="attendee-1"
        amountDueCents={10000}
        amountPaidCents={0}
        currencySymbol="R"
        canManageMeet
      />,
    );

    expect(screen.getByText("NOT PAID").closest(".MuiChip-root")).toHaveClass(
      "MuiChip-colorError",
    );
  });
});
