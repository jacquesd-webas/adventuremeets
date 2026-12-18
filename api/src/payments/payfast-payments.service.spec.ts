import { ForbiddenException } from "@nestjs/common";
import { PayfastPaymentsService } from "./payfast-payments.service";
import { PaymentsRepository } from "./payments.repository";
import { AuthService } from "../auth/auth.service";
import { payfastSignature } from "./payfast-checkout";

describe("PayfastPaymentsService", () => {
  const repository = {
    findAttendee: jest.fn(),
    expireOldLinks: jest.fn(),
    findOpenLink: jest.fn(),
    supersedeOpenLinks: jest.fn(),
    insertInitiating: jest.fn(),
    markLinkPending: jest.fn(),
    findPayfastCheckout: jest.fn(),
    findPayfastNotificationContext: jest.fn(),
    recordVerifiedCallback: jest.fn(),
    applyPaidPayment: jest.fn(),
    markPayfastUnsuccessful: jest.fn(),
  };
  const auth = { hasRole: jest.fn().mockReturnValue(true) };
  const service = new PayfastPaymentsService(
    repository as unknown as PaymentsRepository,
    auth as unknown as AuthService,
  );
  const attendee = {
    organization_id: "org-1",
    payment_provider: "payfast",
    payment_client_id: "10000100",
    payment_client_secret: "merchant-key",
    payment_webhook_secret: "passphrase",
    payment_baseurl: "https://sandbox.payfast.co.za",
    currency_code: "ZAR",
    status: "confirmed",
    amount_due_cents: 10000,
    amount_paid_cents: 0,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.FRONTEND_URL = "https://app.example.com";
    repository.findAttendee.mockResolvedValue(attendee);
    repository.findOpenLink.mockResolvedValue(null);
    repository.applyPaidPayment.mockResolvedValue("applied");
  });

  it("creates a payment record and signed checkout for a ZAR balance", async () => {
    const link = await service.createLink(
      { id: "user-1" } as any,
      "meet-1",
      "attendee-1",
    );
    expect(link.link).toBe(
      `https://app.example.com/payments/payfast/start/${link.paymentId}`,
    );
    expect(repository.insertInitiating).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "payfast",
        amountCents: 10000,
        merchantReference: link.paymentId,
      }),
    );
    expect(repository.markLinkPending).toHaveBeenCalledWith(
      link.paymentId,
      expect.objectContaining({
        linkId: link.paymentId,
        url: link.link,
      }),
    );

    repository.findPayfastCheckout.mockResolvedValue({
      id: link.paymentId,
      status: "pending",
      amount_cents: 10000,
      merchant_reference: link.paymentId,
      meet_name: "Mountain walk",
      payment_provider: "payfast",
      payment_client_id: "10000100",
      payment_client_secret: "merchant-key",
      payment_webhook_secret: "passphrase",
      payment_baseurl: "https://sandbox.payfast.co.za",
    });
    const checkout = await service.getCheckout(link.paymentId);
    expect(checkout.action).toBe("https://sandbox.payfast.co.za/eng/process");
    expect(checkout.fields).toEqual(
      expect.objectContaining({
        amount: "100.00",
        m_payment_id: link.paymentId,
        notify_url: "https://app.example.com/api/v1/payments/payfast/notify",
      }),
    );
    expect(checkout.fields.signature).toBe(
      payfastSignature(checkout.fields, "passphrase"),
    );
  });

  it("credits only a PayFast validated COMPLETE notification", async () => {
    const fields = {
      m_payment_id: "reference-1",
      pf_payment_id: "payfast-1",
      payment_status: "COMPLETE",
      amount_gross: "100.00",
      merchant_id: "10000100",
    };
    const rawBody = Buffer.from(
      new URLSearchParams({
        ...fields,
        signature: payfastSignature(fields, "passphrase"),
      }).toString(),
    );
    repository.findPayfastNotificationContext.mockResolvedValue({
      org_id: "org-1",
      meet_id: "meet-1",
      attendee_id: "attendee-1",
      merchant_reference: "reference-1",
      amount_cents: 10000,
      payment_client_id: "10000100",
      payment_webhook_secret: "passphrase",
      payment_baseurl: "https://sandbox.payfast.co.za",
    });
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      text: async () => "VALID",
    } as Response);
    try {
      expect(await service.handleNotification(rawBody)).toBe("OK");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://sandbox.payfast.co.za/eng/query/validate",
        expect.objectContaining({ method: "POST" }),
      );
      expect(repository.applyPaidPayment).toHaveBeenCalledWith(
        "reference-1",
        "payfast-1",
        10000,
        "payfast-1",
        "payfast",
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("rejects a forged notification before applying a payment", async () => {
    repository.findPayfastNotificationContext.mockResolvedValue({
      amount_cents: 10000,
      payment_client_id: "10000100",
      payment_webhook_secret: "passphrase",
    });
    const body = Buffer.from(
      "m_payment_id=reference-1&pf_payment_id=payfast-1&amount_gross=100.00&merchant_id=10000100&signature=00000000000000000000000000000000",
    );
    await expect(service.handleNotification(body)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.applyPaidPayment).not.toHaveBeenCalled();
  });

  it("records a validated cancelled payment without crediting the attendee", async () => {
    const fields = {
      m_payment_id: "reference-1",
      pf_payment_id: "payfast-1",
      payment_status: "CANCELLED",
      amount_gross: "100.00",
      merchant_id: "10000100",
    };
    repository.findPayfastNotificationContext.mockResolvedValue({
      org_id: "org-1",
      meet_id: "meet-1",
      attendee_id: "attendee-1",
      merchant_reference: "reference-1",
      amount_cents: 10000,
      payment_client_id: "10000100",
      payment_webhook_secret: "passphrase",
      payment_baseurl: "https://sandbox.payfast.co.za",
    });
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      text: async () => "VALID",
    } as Response);
    try {
      const body = Buffer.from(
        new URLSearchParams({
          ...fields,
          signature: payfastSignature(fields, "passphrase"),
        }).toString(),
      );
      expect(await service.handleNotification(body)).toBe("OK");
      expect(repository.markPayfastUnsuccessful).toHaveBeenCalledWith(
        "reference-1",
        "cancelled",
        "payfast-1",
      );
      expect(repository.applyPaidPayment).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
    }
  });
});
