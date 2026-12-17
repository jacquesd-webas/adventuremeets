import knex, { Knex } from "knex";
import { ReportsRepository } from "./reports.repository";
import { DatabaseService } from "../database/database.service";
import { ReportQueryDto } from "./dto/report-query.dto";

describe("ReportsRepository queries", () => {
  let client: Knex;
  let queries: Knex.Sql[];
  let repository: ReportsRepository;

  beforeEach(() => {
    client = knex({ client: "pg" });
    queries = [];
    // Compile real Knex SQL without connecting to a database.
    jest.spyOn(client.client, "runner").mockImplementation(
      (builder) =>
        ({
          run: async () => {
            const query = (builder as Knex.QueryBuilder).toSQL();
            queries.push(query);
            return query.method === "first" ? { total: "4" } : [];
          },
        }) as ReturnType<typeof client.client.runner>,
    );
    repository = new ReportsRepository({
      getClient: () => client,
    } as DatabaseService);
  });

  afterEach(async () => {
    await client.destroy();
  });

  it("scopes attendee rows and totals, uses the full end day, and paginates", async () => {
    const filters = Object.assign(new ReportQueryDto(), {
      organizationId: "org-a",
      type: "attendees",
      startDate: "2026-09-01",
      endDate: "2026-09-15",
      search: "Alice%",
      status: "attended",
      page: 2,
      limit: 25,
    });
    const result = await repository.findReport(filters);
    expect(result.total).toBe(4);
    expect(queries).toHaveLength(2);
    for (const query of queries) {
      expect(query.sql).toContain('"m"."organization_id" = ?');
      expect(query.sql).toContain('"m"."start_time" < ?');
      expect(query.bindings).toEqual(
        expect.arrayContaining([
          "org-a",
          "2026-09-01T00:00:00Z",
          "2026-09-16T00:00:00.000Z",
          "attended",
          "%Alice\\%%",
        ]),
      );
    }
    expect(queries[1].sql).toContain("limit ? offset ?");
    expect(queries[1].sql).toContain('"a"."org1_value" as "org1Value"');
    expect(queries[1].sql).toContain('"a"."org2_value" as "org2Value"');
    expect(queries[1].bindings.slice(-2)).toEqual([25, 25]);
  });

  it("scopes payment transactions and exports all statuses with an inclusive date range", async () => {
    const result = await repository.findReport(
      Object.assign(new ReportQueryDto(), {
        organizationId: "org-a",
        type: "payments",
        search: "ref%",
        status: "reversed",
        startDate: "2026-12-01",
        endDate: "2026-12-02",
        page: 2,
        limit: 25,
      }),
    );
    expect(result.total).toBe(4);
    expect(queries).toHaveLength(2);
    for (const query of queries) {
      expect(query.sql).toContain('"p"."org_id" = ?');
      expect(query.sql).toContain('"m"."organization_id" = ?');
      expect(query.sql).toContain('"p"."created_at" < ?');
      expect(query.bindings).toEqual(
        expect.arrayContaining([
          "org-a",
          "reversed",
          "2026-12-01T00:00:00Z",
          "2026-12-03T00:00:00.000Z",
          "%ref\\%%",
        ]),
      );
    }
    expect(queries[1].sql).toContain('"p"."amount_cents" as "amountCents"');
    expect(queries[1].sql).toContain(
      '"creator"."id" = "p"."created_by_user_id"',
    );
    expect(queries[1].sql).toContain('as "createdByName"');
    expect(queries[1].sql).toContain(
      '"p"."provider_payment_id" as "providerPaymentId"',
    );
    expect(queries[1].bindings.slice(-2)).toEqual([25, 25]);
  });

  it("scopes audit actions to the organisation and filters by action or actor", async () => {
    const result = await repository.findReport(
      Object.assign(new ReportQueryDto(), {
        organizationId: "org-a",
        type: "audit-log",
        search: "Jane%",
        startDate: "2026-12-01",
        endDate: "2026-12-02",
        page: 2,
        limit: 25,
      }),
    );
    expect(result.total).toBe(4);
    expect(queries).toHaveLength(2);
    for (const query of queries) {
      expect(query.sql).toContain('"log"."org_id" = ?');
      expect(query.sql).toContain('"log"."created_at" < ?');
      expect(query.sql).toContain('"log"."description" ilike ?');
      expect(query.bindings).toEqual(
        expect.arrayContaining([
          "org-a",
          "2026-12-01T00:00:00Z",
          "2026-12-03T00:00:00.000Z",
          "%Jane\\%%",
        ]),
      );
    }
    expect(queries[1].sql).toContain('"log"."description"');
    expect(queries[1].sql).toContain('as "actorName"');
    expect(queries[1].bindings.slice(-2)).toEqual([25, 25]);
  });

  it("retains meets with no attendees and separates registrations from attendance", async () => {
    await repository.findReport(
      Object.assign(new ReportQueryDto(), {
        organizationId: "org-a",
        type: "meets",
      }),
    );
    const query = queries[1];
    expect(query.sql).toContain("left join (select");
    expect(query.sql).toContain(
      "count(*) filter (where status <> ?)::int as applied",
    );
    expect(query.sql).toContain(
      "count(*) filter (where status in (?, ?))::int as attended",
    );
    expect(query.sql).toContain("coalesce(counts.applied, 0)");
    expect(query.sql).toContain("coalesce(counts.attended, 0)");
    expect(query.bindings).toEqual(
      expect.arrayContaining(["org-a", "invited", "checked-in", "attended"]),
    );
  });

  it("filters and displays no-shows only after check-in is completed", async () => {
    await repository.findReport(
      Object.assign(new ReportQueryDto(), {
        organizationId: "org-a",
        type: "attendees",
        status: "no-show",
        page: 1,
        limit: 25,
      }),
    );
    expect(queries[0].sql).toContain(
      "case when m.checkin_completed and a.status = ? then ? else a.status end = ?",
    );
    expect(queries[1].sql).toContain('as "status"');
    expect(queries[0].bindings).toEqual(
      expect.arrayContaining(["confirmed", "no-show"]),
    );
  });

  it("counts distinct applied meets for attendees and includes active members", async () => {
    await repository.findReport(
      Object.assign(new ReportQueryDto(), {
        organizationId: "org-a",
        type: "members",
        search: "Alice",
        startDate: "2026-09-01",
        endDate: "2026-09-15",
      }),
    );
    expect(queries).toHaveLength(2);
    expect(queries[1].sql).toContain('"org1Value", "org2Value", "meetCount"');
    for (const query of queries) {
      expect(query.sql).toContain('"m"."organization_id" = ?');
      expect(query.sql).toContain("meet_attendees");
      expect(query.sql).toContain("user_organization_memberships");
      expect(query.sql).toContain('count(distinct p."meetId")');
      expect(query.sql).toContain('string_agg(distinct nullif(p."org1Value"');
      expect(query.sql).toContain('string_agg(distinct nullif(p."org2Value"');
      expect(query.sql).toContain("where p.status <> ?");
      expect(query.sql).toContain('"m"."start_time" >= ?');
      expect(query.sql).toContain('"m"."start_time" < ?');
      expect(query.bindings).toEqual(
        expect.arrayContaining([
          "org-a",
          "active",
          "invited",
          "%Alice%",
          "2026-09-01T00:00:00Z",
          "2026-09-16T00:00:00.000Z",
        ]),
      );
    }
  });

  it("scopes member export details to the same organisation", async () => {
    await repository.findMemberApplications(
      Object.assign(new ReportQueryDto(), {
        organizationId: "org-a",
        type: "members",
        search: "Alice",
      }),
    );
    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain("meet_attendees");
    expect(queries[0].sql).toContain("user_organization_memberships");
    expect(queries[0].sql).toContain('"m"."organization_id" = ?');
    expect(queries[0].sql).toContain(
      'string_agg(distinct nullif(p."org1Value"',
    );
    expect(queries[0].bindings).toEqual(
      expect.arrayContaining(["org-a", "active", "%Alice%"]),
    );
  });

  it("finds applications and statuses for an unlinked attendee identity", async () => {
    await repository.findMemberMeets("org-a", "a".repeat(32));
    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toContain('"p"."id" = ?');
    expect(queries[0].sql).not.toContain("user_organization_memberships");
    expect(queries[0].sql).toContain('as "status"');
    expect(queries[0].sql).toContain(
      'string_agg(distinct nullif(p."org2Value"',
    );
    expect(queries[0].bindings).toEqual(
      expect.arrayContaining(["org-a", "a".repeat(32), "invited"]),
    );
  });
});
