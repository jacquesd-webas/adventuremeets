import { createHmac } from "crypto";
import { StitchPaymentsService } from "./stitch-payments.service";
import { PaymentsRepository } from "./payments.repository";
import { StitchClient } from "./stitch.client";
import { AuthService } from "../auth/auth.service";
import { UserProfile } from "../users/dto/user-profile.dto";

describe("StitchPaymentsService", () => {
  const repository = {
    findAttendee: jest.fn(),
    findAttendeeByStatusLink: jest.fn(),
    findLinkContext: jest.fn(),
    findOpenLink: jest.fn(),
    expireOldLinks: jest.fn(),
    supersedeOpenLinks: jest.fn(),
    insertInitiating: jest.fn(),
    markLinkPending: jest.fn(),
    markLinkFailed: jest.fn(),
    findLinkWithSecret: jest.fn(),
    recordVerifiedCallback: jest.fn(),
    applyPaidPayment: jest.fn(),
  } as unknown as PaymentsRepository;
  const client = { createPaymentLink: jest.fn() } as unknown as StitchClient;
  const auth = { hasRole: jest.fn() } as unknown as AuthService;
  const user = { id: "user-1" } as UserProfile;
  const service = new StitchPaymentsService(repository, client, auth);

  beforeEach(() => {
    jest.resetAllMocks();
    (auth.hasRole as jest.Mock).mockReturnValue(true);
    (repository.findAttendee as jest.Mock).mockResolvedValue({
      id: "attendee-1",
      name: "Jane",
      status: "confirmed",
      organization_id: "org-1",
      currency_code: "ZAR",
      payment_provider: "stitch",
      payment_client_id: "client-id",
      payment_client_secret: "secret",
      payment_webhook_secret: "whsec_test",
      payment_baseurl: "https://express.stitch.money",
      amount_due_cents: 10000,
      amount_paid_cents: 2500,
    });
    (repository.findOpenLink as jest.Mock).mockResolvedValue(null);
  });

  it("creates a link for the outstanding amount using organisation credentials", async () => {
    (client.createPaymentLink as jest.Mock).mockResolvedValue({
      linkId: "link-1",
      url: "https://express.stitch.money/pay",
      expiresAt: "2026-12-31T00:00:00Z",
    });
    const result = await service.createLink(user, "meet-1", "attendee-1");

    expect(client.createPaymentLink).toHaveBeenCalledWith(
      {
        clientId: "client-id",
        clientSecret: "secret",
        baseUrl: "https://express.stitch.money",
      },
      expect.objectContaining({ amount: 7500, payerName: "Jane" }),
    );
    expect(repository.markLinkPending).toHaveBeenCalledWith(
      result.paymentId,
      expect.objectContaining({ linkId: "link-1" }),
    );
    expect(repository.supersedeOpenLinks).toHaveBeenCalledWith("attendee-1");
  });

  it("returns the meet and attendee for a payment reference without treating the return as payment", async () => {
    (repository.findLinkContext as jest.Mock).mockResolvedValue({
      attendee_id: "attendee-1",
      share_code: "share-1",
      status: "pending",
      payment_url: "https://express.stitch.money/pay",
      expires_at: null,
    });

    await expect(service.getLinkContext("payment-1")).resolves.toEqual({
      meetCode: "share-1",
      attendeeId: "attendee-1",
      status: "pending",
      link: "https://express.stitch.money/pay",
    });
    expect(repository.applyPaidPayment).not.toHaveBeenCalled();
    expect(repository.recordVerifiedCallback).not.toHaveBeenCalled();
  });

  it("keeps the application link available after payment without reopening checkout", async () => {
    (repository.findLinkContext as jest.Mock).mockResolvedValue({
      attendee_id: "attendee-1",
      share_code: "share-1",
      status: "paid",
      payment_url: "https://express.stitch.money/pay",
      expires_at: null,
    });

    await expect(service.getLinkContext("payment-1")).resolves.toEqual({
      meetCode: "share-1",
      attendeeId: "attendee-1",
      status: "paid",
      link: null,
    });
  });

  it("does not let a non-organiser create an attendee payment link", async () => {
    (auth.hasRole as jest.Mock).mockReturnValue(false);
    await expect(
      service.createLink(user, "meet-1", "attendee-1"),
    ).rejects.toThrow("Only organizers can create payment links");
    expect(client.createPaymentLink).not.toHaveBeenCalled();
  });

  it.each([
    { override: { payment_provider: null }, reason: "provider is missing" },
    {
      override: { payment_client_secret: null },
      reason: "credentials are incomplete",
    },
    {
      override: { payment_webhook_secret: null },
      reason: "webhook signing secret is missing",
    },
  ])(
    "returns a generic configuration error when $reason",
    async ({ override }) => {
      const configuredAttendee = await repository.findAttendee(
        "meet-1",
        "attendee-1",
      );
      (repository.findAttendee as jest.Mock).mockResolvedValueOnce({
        ...configuredAttendee,
        ...override,
      });

      await expect(
        service.createLink(user, "meet-1", "attendee-1"),
      ).rejects.toThrow("No payment gateways configured for this organisation");
      expect(client.createPaymentLink).not.toHaveBeenCalled();
    },
  );

  it("creates an attendee link only when the status URL identifies that attendee", async () => {
    (repository.findAttendeeByStatusLink as jest.Mock).mockResolvedValue({
      ...(await repository.findAttendee("meet-1", "attendee-1")),
      meet_id: "meet-1",
    });
    (client.createPaymentLink as jest.Mock).mockResolvedValue({
      linkId: "link-1",
      url: "https://express.stitch.money/pay",
      expiresAt: "2026-12-31T00:00:00Z",
    });

    await expect(
      service.createAttendeeLink("share-1", "attendee-1"),
    ).resolves.toEqual(
      expect.objectContaining({ link: "https://express.stitch.money/pay" }),
    );
    expect(repository.findAttendeeByStatusLink).toHaveBeenCalledWith(
      "share-1",
      "attendee-1",
    );
    expect(auth.hasRole).not.toHaveBeenCalled();

    (repository.findAttendeeByStatusLink as jest.Mock).mockResolvedValueOnce(
      null,
    );
    await expect(
      service.createAttendeeLink("wrong-share", "attendee-1"),
    ).rejects.toThrow("Attendee not found");
  });

  it("does not create a second link when another request is already initiating one", async () => {
    (repository.insertInitiating as jest.Mock).mockRejectedValue({
      code: "23505",
    });
    await expect(
      service.createLink(user, "meet-1", "attendee-1"),
    ).rejects.toThrow("A payment link is already being created");
    expect(client.createPaymentLink).not.toHaveBeenCalled();
  });

  it("verifies the webhook signature before applying a payment", async () => {
    const secret = `whsec_${Buffer.from("test-signing-key").toString("base64")}`;
    const body = Buffer.from(
      JSON.stringify({
        amount: 7500,
        id: "payment-1",
        status: "PAID",
        type: "LINK",
        linkId: "link-1",
      }),
    );
    const id = "msg-1";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", Buffer.from("test-signing-key"))
      .update(`${id}.${timestamp}.${body.toString()}`)
      .digest("base64");
    (repository.findLinkWithSecret as jest.Mock).mockResolvedValue({
      payment_webhook_secret: secret,
    });
    (repository.applyPaidPayment as jest.Mock).mockResolvedValue("applied");

    await expect(
      service.handleNotification(body, {
        "svix-id": id,
        "svix-timestamp": timestamp,
        "svix-signature": `v1,${signature}`,
      }),
    ).resolves.toEqual({ ok: true });
    expect(repository.applyPaidPayment).toHaveBeenCalledWith(
      "link-1",
      "payment-1",
      7500,
      "msg-1",
    );
    expect(repository.recordVerifiedCallback).toHaveBeenCalledTimes(1);

    await expect(
      service.handleNotification(body, {
        "svix-id": id,
        "svix-timestamp": timestamp,
        "svix-signature": "v1,bad",
      }),
    ).rejects.toThrow("Invalid webhook signature");
    const oldTimestamp = String(Number(timestamp) - 3600);
    const oldSignature = createHmac("sha256", Buffer.from("test-signing-key"))
      .update(`${id}.${oldTimestamp}.${body.toString()}`)
      .digest("base64");
    await expect(
      service.handleNotification(body, {
        "svix-id": id,
        "svix-timestamp": oldTimestamp,
        "svix-signature": `v1,${oldSignature}`,
      }),
    ).rejects.toThrow("Invalid webhook signature");
    expect(repository.applyPaidPayment).toHaveBeenCalledTimes(1);
  });
});
