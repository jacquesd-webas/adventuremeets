import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { PayfastPaymentsController } from "./payfast-payments.controller";
import { PayfastPaymentsService } from "./payfast-payments.service";

describe("PayfastPaymentsController", () => {
  let app: INestApplication;
  const payments = {
    handleNotification: jest.fn().mockResolvedValue("OK"),
    createAttendeeLink: jest.fn().mockResolvedValue({
      paymentId: "payment-1",
      link: "https://app.example.com/payments/payfast/start/payment-1",
    }),
    getLinkContext: jest.fn().mockResolvedValue({
      status: "pending",
      meetCode: "share-1",
      attendeeId: "attendee-1",
    }),
    getCheckout: jest.fn().mockResolvedValue({
      action: "https://sandbox.payfast.co.za/eng/process",
      fields: {},
    }),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PayfastPaymentsController],
      providers: [{ provide: PayfastPaymentsService, useValue: payments }],
    }).compile();
    app = module.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());

  it("receives the original form body at the ITN route", async () => {
    const body =
      "m_payment_id=ref-1&amount_gross=100.00&payment_status=COMPLETE";
    await request(app.getHttpServer())
      .post("/api/v1/payments/payfast/notify")
      .set("Content-Type", "application/x-www-form-urlencoded")
      .send(body)
      .expect(200, "OK");
    expect(payments.handleNotification).toHaveBeenCalledWith(Buffer.from(body));
  });

  it("serves checkout and payment context by reference", async () => {
    const id = "bacbd553-0dd4-48b0-8ad5-2e62afef2337";
    await request(app.getHttpServer())
      .get(`/api/v1/payments/payfast/checkout/${id}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/payments/payfast/links/${id}`)
      .expect(200);
    expect(payments.getCheckout).toHaveBeenCalledWith(id);
    expect(payments.getLinkContext).toHaveBeenCalledWith(id);
  });

  it("creates a PayFast link from an attendee status URL", async () => {
    const attendeeId = "bacbd553-0dd4-48b0-8ad5-2e62afef2337";
    await request(app.getHttpServer())
      .post(`/api/v1/payments/payfast/links/share-1/${attendeeId}`)
      .expect(201);
    expect(payments.createAttendeeLink).toHaveBeenCalledWith(
      "share-1",
      attendeeId,
    );
  });
});
