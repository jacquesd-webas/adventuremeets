import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { AuthService } from "../auth/auth.service";
import { UserProfile } from "../users/dto/user-profile.dto";
import { PaymentsRepository } from "./payments.repository";
import {
  payfastAmountCents,
  payfastParamString,
  payfastSignature,
  verifyPayfastSignature,
} from "./payfast-checkout";

@Injectable()
export class PayfastPaymentsService {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly auth: AuthService,
  ) {}

  private processUrl(baseUrl: string): string {
    let url: URL;
    try {
      url = new URL(baseUrl);
    } catch {
      throw new BadRequestException("Invalid PayFast base URL");
    }
    if (
      url.protocol !== "https:" ||
      !["www.payfast.co.za", "sandbox.payfast.co.za"].includes(url.hostname) ||
      url.pathname !== "/" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new BadRequestException("Invalid PayFast base URL");
    }
    return `${url.origin}/eng/process`;
  }

  private frontendUrl(path: string): string {
    return new URL(
      path,
      `${(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "")}/`,
    ).toString();
  }

  async getLinkContext(paymentId: string) {
    const link = await this.repository.findLinkContext(paymentId, "payfast");
    if (!link) throw new NotFoundException("Payment link not found");
    return {
      meetCode: link.share_code,
      attendeeId: link.attendee_id,
      status: link.status,
      link: link.status === "pending" ? link.payment_url : null,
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
      attendee.payment_provider !== "payfast" ||
      !attendee.payment_client_id ||
      !attendee.payment_client_secret ||
      !attendee.payment_webhook_secret
    ) {
      throw new BadRequestException(
        "No payment gateways configured for this organisation",
      );
    }
    if (!/^\d{8}$/.test(attendee.payment_client_id)) {
      throw new BadRequestException("Invalid PayFast merchant ID");
    }
    if (attendee.currency_code !== "ZAR") {
      throw new BadRequestException("PayFast payments require a ZAR meet");
    }
    if (!["confirmed", "checked-in", "attended"].includes(attendee.status)) {
      throw new BadRequestException("Attendee must be accepted before payment");
    }
    const amount =
      Number(attendee.amount_due_cents) - Number(attendee.amount_paid_cents);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException("No payment is due");
    }
    this.processUrl(
      attendee.payment_baseurl || "https://sandbox.payfast.co.za",
    );
    await this.repository.expireOldLinks(attendeeId, "payfast");
    const existing = await this.repository.findOpenLink(
      attendeeId,
      amount,
      "payfast",
    );
    if (existing) {
      return {
        paymentId: existing.id,
        link: existing.payment_url,
        expiresAt: null,
      };
    }
    await this.repository.supersedeOpenLinks(attendeeId, "payfast");
    const id = randomUUID();
    const link = this.frontendUrl(`/payments/payfast/start/${id}`);
    try {
      await this.repository.insertInitiating({
        id,
        orgId: attendee.organization_id,
        meetId,
        attendeeId,
        amountCents: amount,
        merchantReference: id,
        provider: "payfast",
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
      await this.repository.markLinkPending(id, {
        linkId: id,
        url: link,
        expiresAt: null,
      });
    } catch (error) {
      await this.repository.markLinkFailed(id);
      throw error;
    }
    return { paymentId: id, link, expiresAt: null };
  }

  async getCheckout(paymentId: string) {
    const payment = await this.repository.findPayfastCheckout(paymentId);
    if (!payment || payment.status !== "pending") {
      throw new NotFoundException("Payment link is no longer available");
    }
    if (
      payment.payment_provider !== "payfast" ||
      !payment.payment_client_id ||
      !payment.payment_client_secret ||
      !payment.payment_webhook_secret
    ) {
      throw new BadRequestException(
        "No payment gateways configured for this organisation",
      );
    }
    if (!/^\d{8}$/.test(payment.payment_client_id)) {
      throw new BadRequestException("Invalid PayFast merchant ID");
    }
    const action = this.processUrl(
      payment.payment_baseurl || "https://sandbox.payfast.co.za",
    );
    const callback = this.frontendUrl(
      `/payments/payfast/callback?reference=${encodeURIComponent(paymentId)}`,
    );
    const frontendOrigin = (
      process.env.FRONTEND_URL || "http://localhost:5173"
    ).replace(/\/+$/, "");
    const fields = {
      merchant_id: payment.payment_client_id,
      merchant_key: payment.payment_client_secret,
      return_url: callback,
      cancel_url: `${callback}&cancelled=1`,
      notify_url: new URL(
        "/api/v1/payments/payfast/notify",
        frontendOrigin,
      ).toString(),
      m_payment_id: payment.merchant_reference,
      amount: (Number(payment.amount_cents) / 100).toFixed(2),
      item_name: payment.meet_name.slice(0, 100),
    };
    return {
      action,
      fields: {
        ...fields,
        signature: payfastSignature(fields, payment.payment_webhook_secret),
      },
    };
  }

  async handleNotification(rawBody?: Buffer) {
    if (!rawBody)
      throw new BadRequestException("Missing PayFast notification body");
    const params = new URLSearchParams(rawBody.toString("utf8"));
    const fields: Record<string, string> = Object.create(null);
    for (const [key, value] of params) {
      if (Object.prototype.hasOwnProperty.call(fields, key)) {
        throw new BadRequestException("Duplicate PayFast field");
      }
      fields[key] = value;
    }
    const reference = fields.m_payment_id;
    const paymentId = fields.pf_payment_id;
    const amount = payfastAmountCents(fields.amount_gross ?? "");
    if (!reference || !paymentId || amount === null) {
      throw new BadRequestException("Invalid PayFast notification");
    }
    const payment =
      await this.repository.findPayfastNotificationContext(reference);
    if (!payment) throw new NotFoundException("Payment not found");
    if (
      fields.merchant_id !== payment.payment_client_id ||
      amount !== Number(payment.amount_cents) ||
      !verifyPayfastSignature(fields, payment.payment_webhook_secret || "")
    ) {
      throw new ForbiddenException("Invalid PayFast notification");
    }
    const baseUrl = payment.payment_baseurl || "https://sandbox.payfast.co.za";
    this.processUrl(baseUrl);
    let response: Response;
    try {
      response = await fetch(
        `${baseUrl.replace(/\/+$/, "")}/eng/query/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: payfastParamString(fields),
          signal: AbortSignal.timeout(10000),
        },
      );
    } catch {
      throw new BadGatewayException("PayFast notification validation failed");
    }
    if (!response.ok || (await response.text()).trim() !== "VALID") {
      throw new ForbiddenException("PayFast notification validation failed");
    }
    await this.repository.recordVerifiedCallback(
      payment,
      paymentId,
      paymentId,
      amount,
      "PayFast",
    );
    if (fields.payment_status === "COMPLETE") {
      const result = await this.repository.applyPaidPayment(
        reference,
        paymentId,
        amount,
        paymentId,
        "payfast",
      );
      if (result === "missing")
        throw new NotFoundException("Payment not found");
      if (result === "conflict")
        throw new BadRequestException("Payment does not match the link");
    } else if (
      fields.payment_status === "FAILED" ||
      fields.payment_status === "CANCELLED"
    ) {
      await this.repository.markPayfastUnsuccessful(
        reference,
        fields.payment_status.toLowerCase() as "failed" | "cancelled",
        paymentId,
      );
    }
    return "OK";
  }
}
