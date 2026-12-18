import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { StitchPaymentsController } from "./stitch-payments.controller";
import { StitchPaymentsService } from "./stitch-payments.service";

describe("StitchPaymentsController", () => {
  let app: INestApplication;
  const payments = {
    handleNotification: jest.fn().mockResolvedValue({ ok: true }),
    createLink: jest.fn(),
    getLinkContext: jest.fn().mockResolvedValue({
      meetCode: "share-1",
      attendeeId: "attendee-1",
      status: "pending",
      link: "https://express.stitch.money/pay",
    }),
    createAttendeeLink: jest
      .fn()
      .mockResolvedValue({ link: "https://express.stitch.money/pay" }),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [StitchPaymentsController],
      providers: [{ provide: StitchPaymentsService, useValue: payments }],
    }).compile();
    app = module.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("receives the exact raw webhook body at the notify route", async () => {
    const body = JSON.stringify({
      id: "payment-1",
      linkId: "link-1",
      amount: 5000,
    });
    await request(app.getHttpServer())
      .post("/api/v1/payments/stitch/notify")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg-1")
      .send(body)
      .expect(201, { ok: true });
    expect(payments.handleNotification).toHaveBeenCalledWith(
      Buffer.from(body),
      expect.objectContaining({ "svix-id": "msg-1" }),
    );
  });

  it("does not treat a browser callback as a webhook", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/payments/stitch/callback")
      .send({})
      .expect(404);
    expect(payments.handleNotification).not.toHaveBeenCalled();
  });

  it("routes an attendee status link request to Stitch", async () => {
    const attendeeId = "bacbd553-0dd4-48b0-8ad5-2e62afef2337";
    await request(app.getHttpServer())
      .post(`/api/v1/payments/stitch/links/share-1/${attendeeId}`)
      .expect(201, { link: "https://express.stitch.money/pay" });
    expect(payments.createAttendeeLink).toHaveBeenCalledWith(
      "share-1",
      attendeeId,
    );
  });

  it("looks up return context by payment reference", async () => {
    const paymentId = "bacbd553-0dd4-48b0-8ad5-2e62afef2337";
    await request(app.getHttpServer())
      .get(`/api/v1/payments/stitch/links/${paymentId}`)
      .expect(200, {
        meetCode: "share-1",
        attendeeId: "attendee-1",
        status: "pending",
        link: "https://express.stitch.money/pay",
      });
    expect(payments.getLinkContext).toHaveBeenCalledWith(paymentId);
    expect(payments.handleNotification).not.toHaveBeenCalled();
  });
});
