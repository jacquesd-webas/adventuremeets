import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PayfastPaymentStartPage from "../PayfastPaymentStartPage";
import { usePayfastCheckoutQuery } from "../../hooks/usePayfastCheckoutQuery";
import { useStitchPaymentLinkQuery } from "../../hooks/useStitchPaymentLinkQuery";

vi.mock("../../hooks/usePayfastCheckoutQuery", () => ({
  usePayfastCheckoutQuery: vi.fn(),
}));
vi.mock("../../hooks/useStitchPaymentLinkQuery", () => ({
  useStitchPaymentLinkQuery: vi.fn(),
}));

describe("PayfastPaymentStartPage", () => {
  it("submits signed checkout fields to PayFast", () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, "submit")
      .mockImplementation(() => {});
    vi.mocked(usePayfastCheckoutQuery).mockReturnValue({
      data: {
        action: "https://sandbox.payfast.co.za/eng/process",
        fields: {
          merchant_id: "10000100",
          amount: "100.00",
          signature: "signed",
        },
      },
      isLoading: false,
      error: null,
    } as any);
    vi.mocked(useStitchPaymentLinkQuery).mockReturnValue({ data: null } as any);
    try {
      render(
        <MemoryRouter initialEntries={["/payments/payfast/start/payment-1"]}>
          <Routes>
            <Route
              path="/payments/payfast/start/:paymentId"
              element={<PayfastPaymentStartPage />}
            />
          </Routes>
        </MemoryRouter>,
      );
      const form = screen
        .getByRole("button", { name: "Continue to PayFast" })
        .closest("form");
      expect(form).toHaveAttribute(
        "action",
        "https://sandbox.payfast.co.za/eng/process",
      );
      expect(form).toHaveAttribute("method", "post");
      expect(form?.querySelector('input[name="amount"]')).toHaveAttribute(
        "value",
        "100.00",
      );
      expect(submit).toHaveBeenCalledOnce();
      expect(window.sessionStorage.getItem("payfastPaymentId")).toBe(
        "payment-1",
      );
    } finally {
      submit.mockRestore();
      window.sessionStorage.removeItem("payfastPaymentId");
    }
  });
});
