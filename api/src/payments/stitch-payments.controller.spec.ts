import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { StitchPaymentsController } from "./stitch-payments.controller";
import { StitchPaymentsService } from "./stitch-payments.service";

describe("StitchPaymentsController", () => {
  let app: INestApplication;
  const payments = {
    handleCallback: jest.fn().mockResolvedValue({ ok: true }),
    createLink: jest.fn(),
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

  it("receives the exact raw callback body at the requested route", async () => {
    const body = JSON.stringify({
      id: "payment-1",
      linkId: "link-1",
      amount: 5000,
    });
    await request(app.getHttpServer())
      .post("/api/v1/payments/stitch/callback")
      .set("Content-Type", "application/json")
      .set("svix-id", "msg-1")
      .send(body)
      .expect(201, { ok: true });
    expect(payments.handleCallback).toHaveBeenCalledWith(
      Buffer.from(body),
      expect.objectContaining({ "svix-id": "msg-1" }),
    );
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
});
