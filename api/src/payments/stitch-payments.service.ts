import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { AuthService } from "../auth/auth.service";
import { UserProfile } from "../users/dto/user-profile.dto";
import { PaymentsRepository } from "./payments.repository";
import { StitchClient } from "./stitch.client";
import { verifyStitchWebhook } from "./verify-stitch-webhook";

@Injectable()
export class StitchPaymentsService {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly client: StitchClient,
    private readonly auth: AuthService,
  ) {}

  async getLinkContext(paymentId: string) {
    const link = await this.repository.findLinkContext(paymentId);
    if (!link) throw new NotFoundException("Payment link not found");
    const canOpen =
      link.status === "pending" &&
      link.payment_url &&
      (!link.expires_at || new Date(link.expires_at).getTime() > Date.now());
    return {
      meetCode: link.share_code,
      attendeeId: link.attendee_id,
      status: link.status,
      link: canOpen ? link.payment_url : null,
    };
  }

  async createLink(user: UserProfile, meetId: string, attendeeId: string) {
    const attendee = await this.repository.findAttendee(meetId, attendeeId);
    if (!attendee) throw new NotFoundException("Attendee not found");
    if (!this.auth.hasRole(user, attendee.organization_id, "organizer")) {
      throw new ForbiddenException("Only organizers can create payment links");
    }
    return this.createLinkForAttendee(attendee, meetId, attendeeId);
  }

  async createAttendeeLink(meetCode: string, attendeeId: string) {
    const attendee = await this.repository.findAttendeeByStatusLink(
      meetCode,
      attendeeId,
    );
    if (!attendee) throw new NotFoundException("Attendee not found");
    return this.createLinkForAttendee(attendee, attendee.meet_id, attendeeId);
  }

  private async createLinkForAttendee(
    attendee: Awaited<ReturnType<PaymentsRepository["findAttendee"]>>,
    meetId: string,
    attendeeId: string,
  ) {
    if (
      attendee.payment_provider !== "stitch" ||
      !attendee.payment_client_id ||
      !attendee.payment_client_secret ||
      !attendee.payment_webhook_secret
    ) {
      throw new BadRequestException(
        "No payment gateways configured for this organisation",
      );
    }
    if (attendee.currency_code !== "ZAR") {
      throw new BadRequestException("Stitch payments require a ZAR meet");
    }
    if (!["confirmed", "checked-in", "attended"].includes(attendee.status)) {
      throw new BadRequestException("Attendee must be accepted before payment");
    }
    const amount =
      Number(attendee.amount_due_cents) - Number(attendee.amount_paid_cents);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException("No payment is due");
    }
    await this.repository.expireOldLinks(attendeeId);
    const existing = await this.repository.findOpenLink(attendeeId, amount);
    if (existing) {
      return {
        paymentId: existing.id,
        link: existing.payment_url,
        expiresAt: existing.expires_at,
      };
    }
    await this.repository.supersedeOpenLinks(attendeeId);
    const baseUrl = attendee.payment_baseurl || "https://express.stitch.money";
    const url = new URL(baseUrl);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "express.stitch.money" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    ) {
      throw new BadRequestException("Invalid Stitch base URL");
    }
    const id = randomUUID();
    const merchantReference = id;
    try {
      await this.repository.insertInitiating({
        id,
        orgId: attendee.organization_id,
        meetId,
        attendeeId,
        amountCents: amount,
        merchantReference,
      });
    } catch (error: any) {
      if (error?.code === "23505") {
        throw new ConflictException(
          "A payment link is already being created for this attendee",
        );
      }
      throw error;
    }
    try {
      const link = await this.client.createPaymentLink(
        {
          clientId: attendee.payment_client_id,
          clientSecret: attendee.payment_client_secret,
          baseUrl,
        },
        {
          amount,
          payerName:
            attendee.name?.trim() || attendee.email?.trim() || "Attendee",
          merchantReference,
        },
      );
      await this.repository.markLinkPending(id, link);
      return {
        paymentId: id,
        link: link.url,
        expiresAt: link.expiresAt ?? null,
      };
    } catch (error) {
      await this.repository.markLinkFailed(id);
      throw error;
    }
  }

  async handleNotification(
    rawBody: Buffer | undefined,
    headers: Record<string, string | string[] | undefined>,
  ) {
    if (!rawBody) throw new BadRequestException("Missing webhook body");
    let payload: any;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new BadRequestException("Invalid webhook body");
    }
    if (
      payload?.type !== "LINK" ||
      payload?.status !== "PAID" ||
      typeof payload?.linkId !== "string" ||
      typeof payload?.id !== "string" ||
      !Number.isSafeInteger(payload?.amount) ||
      payload.amount <= 0
    ) {
      throw new BadRequestException("Unsupported payment event");
    }
    const link = await this.repository.findLinkWithSecret(payload.linkId);
    if (!link) throw new NotFoundException("Payment link not found");
    if (!link.payment_webhook_secret) {
      throw new ServiceUnavailableException(
        "Webhook signing secret is not configured",
      );
    }
    if (!verifyStitchWebhook(rawBody, headers, link.payment_webhook_secret)) {
      throw new ForbiddenException("Invalid webhook signature");
    }
    await this.repository.recordVerifiedCallback(
      link,
      headers["svix-id"] as string,
      payload.id,
      payload.amount,
    );
    const result = await this.repository.applyPaidPayment(
      payload.linkId,
      payload.id,
      payload.amount,
      headers["svix-id"] as string,
    );
    if (result === "missing") throw new NotFoundException("Payment not found");
    if (result === "conflict")
      throw new BadRequestException("Payment does not match the link");
    return { ok: true };
  }
}
