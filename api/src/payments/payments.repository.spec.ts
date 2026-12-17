import { DatabaseService } from "../database/database.service";
import { PaymentsRepository } from "./payments.repository";

describe("PaymentsRepository.applyPaidPayment", () => {
  const payment = {
    id: "row-1",
    org_id: "org-1",
    meet_id: "meet-1",
    attendee_id: "attendee-1",
    provider_payment_id: null,
    merchant_reference: "reference-1",
    status: "pending",
    amount_cents: 2500,
  };
  const attendee = {
    amount_due_cents: 10000,
    amount_paid_cents: 0,
    paid_deposit_at: null,
    paid_full_at: null,
  };
  const paymentBuilder: any = {
    where: jest.fn().mockReturnThis(),
    forUpdate: jest.fn().mockReturnThis(),
    first: jest.fn(),
    update: jest.fn(),
  };
  const attendeeBuilder: any = {
    where: jest.fn().mockReturnThis(),
    forUpdate: jest.fn().mockReturnThis(),
    first: jest.fn(),
    update: jest.fn(),
  };
  const auditBuilder = { insert: jest.fn() };
  const trx = jest.fn((table: string) => {
    if (table === "attendee_payments") return paymentBuilder;
    if (table === "meet_attendees") return attendeeBuilder;
    if (table === "audit_log") return auditBuilder;
    throw new Error(`Unexpected table ${table}`);
  });
  const database = {
    getClient: () => ({
      transaction: (callback: (trx: any) => Promise<unknown>) => callback(trx),
    }),
  } as unknown as DatabaseService;
  const repository = new PaymentsRepository(database);

  beforeEach(() => {
    jest.clearAllMocks();
    paymentBuilder.first.mockResolvedValue({ ...payment });
    attendeeBuilder.first.mockResolvedValue({ ...attendee });
  });

  it("adds a partial payment and writes an audit record", async () => {
    await expect(
      repository.applyPaidPayment(
        "link-1",
        "provider-payment-1",
        2500,
        "webhook-1",
      ),
    ).resolves.toBe("applied");
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_paid_cents: 2500,
        paid_deposit_at: expect.any(Date),
        paid_full_at: null,
      }),
    );
    expect(auditBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        attendee_id: "attendee-1",
        description: expect.stringContaining("provider-payment-1"),
      }),
    );
  });

  it("marks the attendee paid in full when cumulative payments reach the amount due", async () => {
    attendeeBuilder.first.mockResolvedValue({
      ...attendee,
      amount_paid_cents: 7500,
      paid_deposit_at: new Date(),
    });
    await repository.applyPaidPayment(
      "link-1",
      "provider-payment-1",
      2500,
      "webhook-1",
    );
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_paid_cents: 10000,
        paid_full_at: expect.any(Date),
      }),
    );
  });

  it("does not count the same payment twice", async () => {
    paymentBuilder.first.mockResolvedValue({
      ...payment,
      status: "paid",
      provider_payment_id: "provider-payment-1",
    });
    await expect(
      repository.applyPaidPayment(
        "link-1",
        "provider-payment-1",
        2500,
        "webhook-1",
      ),
    ).resolves.toBe("duplicate");
    expect(attendeeBuilder.update).not.toHaveBeenCalled();
    expect(auditBuilder.insert).not.toHaveBeenCalled();
  });

  it("applies a paid callback that arrives after the link expiry", async () => {
    paymentBuilder.first.mockResolvedValue({ ...payment, status: "expired" });
    await expect(
      repository.applyPaidPayment(
        "link-1",
        "provider-payment-1",
        2500,
        "webhook-1",
      ),
    ).resolves.toBe("applied");
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ amount_paid_cents: 2500 }),
    );
  });

  it("applies a paid callback from a superseded link", async () => {
    paymentBuilder.first.mockResolvedValue({
      ...payment,
      status: "superseded",
    });
    await expect(
      repository.applyPaidPayment(
        "link-1",
        "provider-payment-1",
        2500,
        "webhook-1",
      ),
    ).resolves.toBe("applied");
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ amount_paid_cents: 2500 }),
    );
  });

  it("does not apply a callback with a different amount from the link", async () => {
    await expect(
      repository.applyPaidPayment(
        "link-1",
        "provider-payment-1",
        2600,
        "webhook-1",
      ),
    ).resolves.toBe("conflict");
    expect(attendeeBuilder.update).not.toHaveBeenCalled();
    expect(auditBuilder.insert).not.toHaveBeenCalled();
  });
});
