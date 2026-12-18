import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class PaymentsRepository {
  constructor(private readonly database: DatabaseService) {}

  findLinkContext(merchantReference: string, provider = "stitch") {
    return this.database
      .getClient()("attendee_payments as p")
      .join("meets as m", "m.id", "p.meet_id")
      .where({
        "p.merchant_reference": merchantReference,
        "p.provider": provider,
      })
      .first(
        "p.attendee_id",
        "p.status",
        "p.payment_url",
        "p.expires_at",
        "m.share_code",
      );
  }

  findPendingLinkForAttendee(
    meetId: string,
    attendeeId: string,
    paymentId: string,
  ) {
    return this.database
      .getClient()("attendee_payments")
      .where({
        id: paymentId,
        meet_id: meetId,
        attendee_id: attendeeId,
        status: "pending",
      })
      .where((query) =>
        query.whereNull("expires_at").orWhere("expires_at", ">", new Date()),
      )
      .first("payment_url", "provider");
  }

  findAttendee(meetId: string, attendeeId: string) {
    return this.database
      .getClient()("meet_attendees as a")
      .join("meets as m", "m.id", "a.meet_id")
      .join("organizations as o", "o.id", "m.organization_id")
      .leftJoin("currencies as c", "c.id", "m.currency_id")
      .where({ "a.id": attendeeId, "a.meet_id": meetId })
      .select(
        "a.id",
        "a.name",
        "a.email",
        "a.status",
        "a.amount_due_cents",
        "a.amount_paid_cents",
        "a.paid_full_at",
        "m.organization_id",
        "c.code as currency_code",
        "o.payment_provider",
        "o.payment_client_id",
        "o.payment_client_secret",
        "o.payment_baseurl",
        "o.payment_webhook_secret",
      )
      .first();
  }

  findAttendeeByStatusLink(meetCode: string, attendeeId: string) {
    return this.database
      .getClient()("meet_attendees as a")
      .join("meets as m", "m.id", "a.meet_id")
      .join("organizations as o", "o.id", "m.organization_id")
      .leftJoin("currencies as c", "c.id", "m.currency_id")
      .where({ "a.id": attendeeId, "m.share_code": meetCode })
      .select(
        "a.id",
        "a.meet_id",
        "a.name",
        "a.email",
        "a.status",
        "a.amount_due_cents",
        "a.amount_paid_cents",
        "m.organization_id",
        "c.code as currency_code",
        "o.payment_provider",
        "o.payment_client_id",
        "o.payment_client_secret",
        "o.payment_baseurl",
        "o.payment_webhook_secret",
      )
      .first();
  }

  findOpenLink(attendeeId: string, amountCents: number, provider = "stitch") {
    return this.database
      .getClient()("attendee_payments")
      .where({
        attendee_id: attendeeId,
        provider,
        status: "pending",
        amount_cents: amountCents,
      })
      .where((query) =>
        query.whereNull("expires_at").orWhere("expires_at", ">", new Date()),
      )
      .select("id", "payment_url", "provider_link_id", "expires_at")
      .orderBy("created_at", "desc")
      .first();
  }

  async expireOldLinks(attendeeId: string, provider = "stitch") {
    await this.database
      .getClient()("attendee_payments")
      .where({ attendee_id: attendeeId, provider, status: "pending" })
      .where("expires_at", "<=", new Date())
      .update({ status: "expired", updated_at: new Date() });
  }

  async supersedeOpenLinks(attendeeId: string, provider = "stitch") {
    await this.database
      .getClient()("attendee_payments")
      .where({ attendee_id: attendeeId, provider, status: "pending" })
      .update({ status: "superseded", updated_at: new Date() });
  }

  async insertInitiating(input: {
    id: string;
    orgId: string;
    meetId: string;
    attendeeId: string;
    amountCents: number;
    merchantReference: string;
    provider?: "stitch" | "payfast";
  }) {
    await this.database
      .getClient()("attendee_payments")
      .insert({
        id: input.id,
        org_id: input.orgId,
        meet_id: input.meetId,
        attendee_id: input.attendeeId,
        provider: input.provider ?? "stitch",
        merchant_reference: input.merchantReference,
        amount_cents: input.amountCents,
        status: "initiating",
      });
  }

  async markLinkPending(
    id: string,
    link: { linkId: string; url: string; expiresAt?: string | null },
  ) {
    await this.database
      .getClient()("attendee_payments")
      .where({ id })
      .update({
        provider_link_id: link.linkId,
        payment_url: link.url,
        expires_at: link.expiresAt ?? null,
        status: "pending",
        updated_at: new Date(),
      });
  }

  async markLinkFailed(id: string) {
    await this.database.getClient()("attendee_payments").where({ id }).update({
      status: "failed",
      updated_at: new Date(),
    });
  }

  findLinkWithSecret(linkId: string, provider = "stitch") {
    return this.database
      .getClient()("attendee_payments as p")
      .join("organizations as o", "o.id", "p.org_id")
      .where({ "p.provider_link_id": linkId, "p.provider": provider })
      .select(
        "p.id",
        "p.org_id",
        "p.meet_id",
        "p.attendee_id",
        "p.merchant_reference",
        "o.payment_webhook_secret",
      )
      .first();
  }

  findPayfastNotificationContext(reference: string) {
    return this.database
      .getClient()("attendee_payments as p")
      .join("organizations as o", "o.id", "p.org_id")
      .where({ "p.merchant_reference": reference, "p.provider": "payfast" })
      .first(
        "p.id",
        "p.org_id",
        "p.meet_id",
        "p.attendee_id",
        "p.merchant_reference",
        "p.amount_cents",
        "o.payment_client_id",
        "o.payment_baseurl",
        "o.payment_webhook_secret",
      );
  }

  findPayfastCheckout(id: string) {
    return this.database
      .getClient()("attendee_payments as p")
      .join("organizations as o", "o.id", "p.org_id")
      .join("meets as m", "m.id", "p.meet_id")
      .where({ "p.id": id, "p.provider": "payfast" })
      .first(
        "p.id",
        "p.status",
        "p.amount_cents",
        "p.merchant_reference",
        "p.expires_at",
        "m.name as meet_name",
        "o.payment_provider",
        "o.payment_client_id",
        "o.payment_client_secret",
        "o.payment_webhook_secret",
        "o.payment_baseurl",
      );
  }

  async markPayfastUnsuccessful(
    reference: string,
    status: "failed" | "cancelled",
    paymentId: string,
  ) {
    await this.database.getClient().transaction(async (trx) => {
      const payment = await trx("attendee_payments")
        .where({ merchant_reference: reference, provider: "payfast" })
        .forUpdate()
        .first("id", "status", "org_id", "meet_id", "attendee_id");
      if (!payment || payment.status === "paid" || payment.status === status)
        return;
      await trx("attendee_payments").where({ id: payment.id }).update({
        status,
        provider_payment_id: paymentId,
        updated_at: new Date(),
      });
      await trx("audit_log").insert({
        org_id: payment.org_id,
        meet_id: payment.meet_id,
        attendee_id: payment.attendee_id,
        description: `PayFast payment ${paymentId} ${status} (reference ${reference})`,
      });
    });
  }

  async recordVerifiedCallback(
    link: {
      org_id: string;
      meet_id: string;
      attendee_id: string;
      merchant_reference: string;
    },
    webhookId: string,
    paymentId: string,
    amountCents: number,
    provider = "Stitch",
  ) {
    await this.database
      .getClient()("audit_log")
      .insert({
        org_id: link.org_id,
        meet_id: link.meet_id,
        attendee_id: link.attendee_id,
        description: `Verified ${provider} callback ${webhookId}: payment ${paymentId}, ${amountCents} cents (reference ${link.merchant_reference})`,
      });
  }

  async applyPaidPayment(
    linkId: string,
    paymentId: string,
    amountCents: number,
    webhookId: string,
    provider = "stitch",
  ) {
    return this.database.getClient().transaction(async (trx) => {
      const payment = await trx("attendee_payments")
        .where({ provider_link_id: linkId, provider })
        .forUpdate()
        .first();
      if (!payment) return "missing" as const;
      if (payment.status === "paid") {
        return payment.provider_payment_id === paymentId
          ? ("duplicate" as const)
          : ("conflict" as const);
      }
      if (
        !["pending", "expired", "superseded"].includes(payment.status) ||
        Number(payment.amount_cents) !== amountCents
      ) {
        return "conflict" as const;
      }
      const attendee = await trx("meet_attendees")
        .where({ id: payment.attendee_id, meet_id: payment.meet_id })
        .forUpdate()
        .first(
          "amount_due_cents",
          "amount_paid_cents",
          "paid_deposit_at",
          "paid_full_at",
        );
      if (!attendee) return "missing" as const;
      const paid = Number(attendee.amount_paid_cents) + amountCents;
      const due = Number(attendee.amount_due_cents);
      if (!Number.isSafeInteger(paid) || !Number.isSafeInteger(due)) {
        return "conflict" as const;
      }
      const now = new Date();
      await trx("attendee_payments").where({ id: payment.id }).update({
        provider_payment_id: paymentId,
        status: "paid",
        paid_at: now,
        updated_at: now,
      });
      await trx("meet_attendees")
        .where({ id: payment.attendee_id })
        .update({
          amount_paid_cents: paid,
          paid_full_at:
            paid >= due
              ? (attendee.paid_full_at ?? now)
              : attendee.paid_full_at,
          paid_deposit_at:
            paid < due
              ? (attendee.paid_deposit_at ?? now)
              : attendee.paid_deposit_at,
          updated_at: now,
        });
      await trx("audit_log").insert({
        org_id: payment.org_id,
        attendee_id: payment.attendee_id,
        meet_id: payment.meet_id,
        description: `${provider === "payfast" ? "PayFast" : "Stitch"} payment ${paymentId} applied: ${amountCents} cents; total paid ${paid} of ${due} cents (reference ${payment.merchant_reference}, webhook ${webhookId})`,
      });
      return "applied" as const;
    });
  }
}
