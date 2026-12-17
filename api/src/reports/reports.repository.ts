import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import {
  ReportQueryDto,
  ReportResponse,
  ReportRow,
} from "./dto/report-query.dto";

@Injectable()
export class ReportsRepository {
  constructor(private readonly db: DatabaseService) {}

  async reportingEnabled(organizationId: string): Promise<boolean> {
    const row = await this.db
      .getClient()("org_features")
      .where({ organization_id: organizationId })
      .first("reporting_enabled");
    return Boolean(row?.reporting_enabled);
  }

  async findReport(options: ReportQueryDto): Promise<ReportResponse> {
    if (options.type === "members") return this.findMembers(options);
    if (options.type === "payments") return this.findPayments(options);
    if (options.type === "audit-log") return this.findAuditLog(options);
    const client = this.db.getClient();
    const attendees = options.type === "attendees";
    const attendeeStatus = client.raw(
      "case when m.checkin_completed and a.status = ? then ? else a.status end",
      ["confirmed", "no-show"],
    );
    const query = client("meets as m").where(
      "m.organization_id",
      options.organizationId,
    );
    if (attendees) {
      query
        .join("meet_attendees as a", "a.meet_id", "m.id")
        .leftJoin("users as u", "u.id", "a.user_id");
    } else {
      query
        .leftJoin("users as u", "u.id", "m.organizer_id")
        .join("meet_statuses as s", "s.id", "m.status_id");
    }
    if (options.startDate)
      query.where("m.start_time", ">=", `${options.startDate}T00:00:00Z`);
    if (options.endDate) {
      const end = new Date(`${options.endDate}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      query.where("m.start_time", "<", end.toISOString());
    }
    if (options.status) {
      if (attendees) {
        query.whereRaw(
          "case when m.checkin_completed and a.status = ? then ? else a.status end = ?",
          ["confirmed", "no-show", options.status],
        );
      } else {
        query.where("s.name", options.status);
      }
    }
    if (options.search?.trim()) {
      const pattern = `%${options.search.trim().replace(/[\\%_]/g, "\\$&")}%`;
      query.where(function () {
        this.whereILike("m.name", pattern).orWhereRaw(
          "concat_ws(' ', u.first_name, u.last_name) ilike ?",
          [pattern],
        );
        if (attendees)
          this.orWhereILike("a.name", pattern)
            .orWhereILike("a.email", pattern)
            .orWhereILike("u.email", pattern)
            .orWhereILike("a.org1_value", pattern)
            .orWhereILike("a.org2_value", pattern);
      });
    }
    const count = await query.clone().count({ total: "*" }).first();
    query.select("m.name as meetName", "m.start_time as startTime");
    if (attendees) {
      query
        .select(
          "a.id",
          "a.org1_value as org1Value",
          "a.org2_value as org2Value",
        )
        .select({ status: attendeeStatus })
        .select(
          client.raw(
            "coalesce(nullif(a.name, ''), nullif(concat_ws(' ', u.first_name, u.last_name), ''), 'Unknown attendee') as \"attendeeName\"",
          ),
        )
        .select(client.raw("coalesce(a.email, u.email, '') as email"));
    } else {
      const counts = client("meet_attendees")
        .select("meet_id")
        .whereIn(
          "meet_id",
          client("meets")
            .select("id")
            .where("organization_id", options.organizationId),
        )
        .select(
          client.raw("count(*) filter (where status <> ?)::int as applied", [
            "invited",
          ]),
        )
        .select(
          client.raw(
            "count(*) filter (where status in (?, ?))::int as attended",
            ["checked-in", "attended"],
          ),
        )
        .groupBy("meet_id");
      query
        .leftJoin(counts.as("counts"), "counts.meet_id", "m.id")
        .select("m.id", "s.name as status")
        .select(
          client.raw(
            "concat_ws(' ', u.first_name, u.last_name) as \"organizerName\"",
          ),
        )
        .select(
          client.raw(
            "coalesce(counts.applied, 0)::int as applied, coalesce(counts.attended, 0)::int as attended",
          ),
        );
    }
    let rowsQuery = query
      .orderBy("m.start_time", "desc", "last")
      .orderBy(attendees ? "a.id" : "m.id", "asc");
    if (options.limit)
      rowsQuery = rowsQuery
        .limit(options.limit)
        .offset((options.page - 1) * options.limit);
    const rows: ReportRow[] = await rowsQuery;
    return { rows, total: Number(count?.total || 0) };
  }

  private async findPayments(options: ReportQueryDto): Promise<ReportResponse> {
    const client = this.db.getClient();
    const query = client("attendee_payments as p")
      .join("meets as m", "m.id", "p.meet_id")
      .join("meet_attendees as a", "a.id", "p.attendee_id")
      .leftJoin("users as u", "u.id", "a.user_id")
      .leftJoin("users as creator", "creator.id", "p.created_by_user_id")
      .leftJoin("currencies as c", "c.id", "m.currency_id")
      .where("p.org_id", options.organizationId)
      .where("m.organization_id", options.organizationId);
    if (options.startDate)
      query.where("p.created_at", ">=", `${options.startDate}T00:00:00Z`);
    if (options.endDate) {
      const end = new Date(`${options.endDate}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      query.where("p.created_at", "<", end.toISOString());
    }
    if (options.status) query.where("p.status", options.status);
    if (options.search?.trim()) {
      const pattern = `%${options.search.trim().replace(/[\\%_]/g, "\\$&")}%`;
      query.where(function () {
        this.whereILike("m.name", pattern)
          .orWhereILike("a.name", pattern)
          .orWhereILike("a.email", pattern)
          .orWhereILike("u.email", pattern)
          .orWhereRaw(
            "concat_ws(' ', creator.first_name, creator.last_name) ilike ?",
            [pattern],
          )
          .orWhereILike("p.merchant_reference", pattern)
          .orWhereILike("p.provider_payment_id", pattern);
      });
    }
    const count = await query.clone().count({ total: "*" }).first();
    let rowsQuery = query
      .select(
        "p.id",
        "p.created_at as transactionAt",
        "m.name as meetName",
        "p.provider",
        "p.amount_cents as amountCents",
        "c.code as currencyCode",
        "p.status",
        "p.merchant_reference as merchantReference",
        "p.provider_payment_id as providerPaymentId",
      )
      .select(
        client.raw(
          "coalesce(nullif(a.name, ''), nullif(concat_ws(' ', u.first_name, u.last_name), ''), 'Unknown attendee') as \"attendeeName\"",
        ),
        client.raw("coalesce(a.email, u.email, '') as email"),
        client.raw(
          "case when p.provider = ? then coalesce(nullif(concat_ws(' ', creator.first_name, creator.last_name), ''), ?) else null end as \"createdByName\"",
          ["manual", "Unknown"],
        ),
      )
      .orderBy("p.created_at", "desc")
      .orderBy("p.id", "desc");
    if (options.limit)
      rowsQuery = rowsQuery
        .limit(options.limit)
        .offset((options.page - 1) * options.limit);
    const rows: ReportRow[] = await rowsQuery;
    return { rows, total: Number(count?.total || 0) };
  }

  private async findAuditLog(options: ReportQueryDto): Promise<ReportResponse> {
    const client = this.db.getClient();
    const query = client("audit_log as log")
      .leftJoin("users as actor", "actor.id", "log.user_id")
      .leftJoin("meets as m", "m.id", "log.meet_id")
      .leftJoin("meet_attendees as a", "a.id", "log.attendee_id")
      .where("log.org_id", options.organizationId);
    if (options.startDate)
      query.where("log.created_at", ">=", `${options.startDate}T00:00:00Z`);
    if (options.endDate) {
      const end = new Date(`${options.endDate}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      query.where("log.created_at", "<", end.toISOString());
    }
    if (options.search?.trim()) {
      const pattern = `%${options.search.trim().replace(/[\\%_]/g, "\\$&")}%`;
      query.where(function () {
        this.whereILike("log.description", pattern)
          .orWhereRaw(
            "concat_ws(' ', actor.first_name, actor.last_name) ilike ?",
            [pattern],
          )
          .orWhereILike("m.name", pattern)
          .orWhereILike("a.name", pattern);
      });
    }
    const count = await query.clone().count({ total: "*" }).first();
    let rowsQuery = query
      .select(
        "log.id",
        "log.created_at as timestamp",
        "log.description",
        "m.name as meetName",
        "a.name as attendeeName",
      )
      .select(
        client.raw(
          "nullif(concat_ws(' ', actor.first_name, actor.last_name), '') as \"actorName\"",
        ),
      )
      .orderBy("log.created_at", "desc")
      .orderBy("log.id", "desc");
    if (options.limit)
      rowsQuery = rowsQuery
        .limit(options.limit)
        .offset((options.page - 1) * options.limit);
    const rows: ReportRow[] = await rowsQuery;
    return { rows, total: Number(count?.total || 0) };
  }

  private async findMembers(options: ReportQueryDto): Promise<ReportResponse> {
    const client = this.db.getClient();
    const grouped = this.participantGroups(options).as("members");
    const count = await client.from(grouped).count({ total: "*" }).first();
    let rowsQuery = client
      .from(grouped)
      .select(
        "id",
        "email",
        "memberName",
        "org1Value",
        "org2Value",
        "meetCount",
      )
      .orderBy("meetCount", "desc")
      .orderBy("memberName", "asc");
    if (options.limit)
      rowsQuery = rowsQuery
        .limit(options.limit)
        .offset((options.page - 1) * options.limit);
    const rows = await rowsQuery;
    return { rows, total: Number(count?.total || 0) };
  }

  async findMemberMeets(
    organizationId: string,
    memberId: string,
    startDate?: string,
    endDate?: string,
  ): Promise<ReportRow[]> {
    const client = this.db.getClient();
    return client
      .from(
        this.participantRows({ organizationId, startDate, endDate }).as("p"),
      )
      .where("p.id", memberId)
      .whereNot("p.status", "invited")
      .select("p.meetId as id")
      .max({
        meetName: "p.meetName",
        startTime: "p.startTime",
        status: "p.status",
      })
      .select(
        client.raw(
          `string_agg(distinct nullif(p."org1Value", ''), ', ') as "org1Value"`,
        ),
      )
      .select(
        client.raw(
          `string_agg(distinct nullif(p."org2Value", ''), ', ') as "org2Value"`,
        ),
      )
      .groupBy("p.meetId")
      .orderBy("startTime", "desc");
  }

  async findMemberApplications(options: ReportQueryDto) {
    const client = this.db.getClient();
    const matchingIds = client
      .from(this.participantGroups(options).as("members"))
      .select("members.id");
    return client
      .from(this.participantRows(options).as("p"))
      .whereIn("p.id", matchingIds)
      .whereNot("p.status", "invited")
      .select("p.id as memberId", "p.meetId")
      .max({
        memberName: "p.personName",
        email: "p.email",
        meetName: "p.meetName",
        startTime: "p.startTime",
        status: "p.status",
      })
      .select(
        client.raw(
          `string_agg(distinct nullif(p."org1Value", ''), ', ') as "org1Value"`,
        ),
      )
      .select(
        client.raw(
          `string_agg(distinct nullif(p."org2Value", ''), ', ') as "org2Value"`,
        ),
      )
      .groupBy("p.id", "p.meetId")
      .orderBy("startTime", "desc");
  }

  private participantGroups(
    options: Pick<
      ReportQueryDto,
      "organizationId" | "startDate" | "endDate" | "search"
    >,
  ) {
    const client = this.db.getClient();
    const people = client
      .unionAll(
        [
          this.participantRows(options),
          this.organizationMemberRows(options.organizationId),
        ],
        true,
      )
      .as("p");
    const query = client
      .from(people)
      .select("p.id")
      .max({ memberName: "p.personName", email: "p.email" })
      .select(
        client.raw(
          `string_agg(distinct nullif(p."org1Value", ''), ', ') as "org1Value"`,
        ),
      )
      .select(
        client.raw(
          `string_agg(distinct nullif(p."org2Value", ''), ', ') as "org2Value"`,
        ),
      )
      .select(
        client.raw(
          'count(distinct p."meetId") filter (where p.status <> ?)::int as "meetCount"',
          ["invited"],
        ),
      )
      .groupBy("p.id");
    if (options.search?.trim()) {
      const pattern = `%${options.search.trim().replace(/[\\%_]/g, "\\$&")}%`;
      query.havingRaw(
        'bool_or(p."personName" ilike ? or p.email ilike ? or p.phone ilike ? or p."org1Value" ilike ? or p."org2Value" ilike ?)',
        [pattern, pattern, pattern, pattern, pattern],
      );
    }
    return query;
  }

  private participantRows(
    options: Pick<ReportQueryDto, "organizationId" | "startDate" | "endDate">,
  ) {
    const client = this.db.getClient();
    const personName =
      "coalesce(nullif(btrim(a.name), ''), nullif(btrim(concat_ws(' ', u.first_name, u.last_name)), ''), 'Unknown attendee')";
    const email =
      "coalesce(nullif(btrim(a.email), ''), nullif(btrim(u.email), ''), '')";
    const phone =
      "coalesce(nullif(btrim(a.phone), ''), nullif(btrim(u.phone), ''), '')";
    const identity = this.identitySql(
      email,
      phone,
      personName,
      "a.user_id",
      "a.id",
    );
    const query = client("meet_attendees as a")
      .join("meets as m", "m.id", "a.meet_id")
      .leftJoin("users as u", "u.id", "a.user_id")
      .where("m.organization_id", options.organizationId)
      .select(
        "m.id as meetId",
        "m.name as meetName",
        "m.start_time as startTime",
        client.raw(
          "case when m.checkin_completed and a.status = ? then ? else a.status end as status",
          ["confirmed", "no-show"],
        ),
      )
      .select(client.raw(`${identity} as id`))
      .select(client.raw(`${personName} as "personName"`))
      .select(client.raw(`${email} as email`))
      .select(client.raw(`${phone} as phone`))
      .select("a.org1_value as org1Value", "a.org2_value as org2Value");
    if (options.startDate)
      query.where("m.start_time", ">=", `${options.startDate}T00:00:00Z`);
    if (options.endDate) {
      const end = new Date(`${options.endDate}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      query.where("m.start_time", "<", end.toISOString());
    }
    return query;
  }

  private organizationMemberRows(organizationId: string) {
    const client = this.db.getClient();
    const personName =
      "coalesce(nullif(btrim(concat_ws(' ', u.first_name, u.last_name)), ''), 'Unknown attendee')";
    const email = "coalesce(nullif(btrim(u.email), ''), '')";
    const phone = "coalesce(nullif(btrim(u.phone), ''), '')";
    const identity = this.identitySql(email, phone, personName, "u.id", "u.id");
    return client("user_organization_memberships as membership")
      .join("users as u", "u.id", "membership.user_id")
      .where("membership.organization_id", organizationId)
      .where("membership.status", "active")
      .select(
        client.raw('null::uuid as "meetId"'),
        client.raw('null::text as "meetName"'),
        client.raw('null::timestamptz as "startTime"'),
        client.raw("null::text as status"),
        client.raw(`${identity} as id`),
        client.raw(`${personName} as "personName"`),
        client.raw(`${email} as email`),
        client.raw(`${phone} as phone`),
        client.raw('null::text as "org1Value"'),
        client.raw('null::text as "org2Value"'),
      );
  }

  private identitySql(
    email: string,
    phone: string,
    name: string,
    userId: string,
    attendeeId: string,
  ) {
    // Name keeps people sharing a guardian's contact details separate.
    return `md5(case when ${email} <> '' then 'email:' || lower(${email}) || ':name:' || lower(${name}) when ${phone} <> '' then 'phone:' || regexp_replace(${phone}, '[^0-9+]', '', 'g') || ':name:' || lower(${name}) when ${userId} is not null then 'user:' || ${userId}::text else 'attendee:' || ${attendeeId}::text end)`;
  }

  async findOrganizationFieldNames(organizationId: string) {
    return this.db
      .getClient()("organizations")
      .where("id", organizationId)
      .first("custom_field1_name", "custom_field2_name");
  }
}
