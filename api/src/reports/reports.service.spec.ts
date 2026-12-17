import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ReportsService } from "./reports.service";
import { ReportsRepository } from "./reports.repository";
import { AuthService } from "../auth/auth.service";
import { UserProfile } from "../users/dto/user-profile.dto";
import { MeetsService } from "../meets/meets.service";
import { ReportQueryDto } from "./dto/report-query.dto";
import * as ExcelJS from "exceljs";

describe("ReportsService", () => {
  const user = { id: "admin" } as UserProfile;
  const query = Object.assign(new ReportQueryDto(), {
    organizationId: "org",
    type: "meets",
  });
  const repository = {
    reportingEnabled: jest.fn(),
    findReport: jest.fn(),
    findMemberApplications: jest.fn(),
    findOrganizationFieldNames: jest.fn(),
  };
  const auth = { hasRole: jest.fn() };
  const meets = { findOne: jest.fn(), getReportData: jest.fn() };
  const service = new ReportsService(
    repository as unknown as ReportsRepository,
    auth as unknown as AuthService,
    meets as unknown as MeetsService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    auth.hasRole.mockReturnValue(true);
    repository.reportingEnabled.mockResolvedValue(true);
    repository.findReport.mockResolvedValue({ rows: [], total: 0 });
    repository.findMemberApplications.mockResolvedValue([]);
    repository.findOrganizationFieldNames.mockResolvedValue({
      custom_field1_name: "Club",
      custom_field2_name: "Team",
    });
  });

  it("rejects unauthenticated requests before reading data", async () => {
    await expect(service.findReport(query)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(repository.findReport).not.toHaveBeenCalled();
  });

  it("checks admin access for the requested organisation", async () => {
    auth.hasRole.mockReturnValue(false);
    await expect(service.findReport(query, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(auth.hasRole).toHaveBeenCalledWith(user, "org", "admin");
    expect(repository.reportingEnabled).not.toHaveBeenCalled();
  });

  it("rejects organisations without reporting", async () => {
    repository.reportingEnabled.mockResolvedValue(false);
    await expect(service.findReport(query, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.findReport).not.toHaveBeenCalled();
  });

  it.each([
    { startDate: "2026-02-30" },
    { startDate: "2026-09-20", endDate: "2026-09-01" },
    { status: "attended" },
  ])("rejects invalid filters %j", async (filters) => {
    await expect(
      service.findReport({ ...query, ...filters }, user),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.findReport).not.toHaveBeenCalled();
  });

  it("accepts a single-day date range and passes all filters to the repository", async () => {
    const filters = {
      ...query,
      startDate: "2026-09-15",
      endDate: "2026-09-15",
      search: "hike",
      status: "Completed",
      page: 2,
    };
    await service.findReport(filters, user);
    expect(repository.findReport).toHaveBeenCalledWith(filters);
  });

  it("accepts payment statuses and exports transaction details", async () => {
    const filters = { ...query, type: "payments" as const, status: "reversed" };
    repository.findReport.mockResolvedValue({
      rows: [
        {
          id: "payment-1",
          transactionAt: "2026-12-01T12:00:00Z",
          meetName: "Walk",
          attendeeName: "Alice",
          email: "alice@example.com",
          provider: "manual",
          createdByName: "Jane Smith",
          amountCents: -5000,
          currencyCode: "ZAR",
          status: "reversed",
          merchantReference: "manual-1",
          providerPaymentId: null,
        },
      ],
      total: 1,
    });
    await service.findReport(filters, user);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      (await service.exportReport(filters, user)) as unknown as Parameters<
        typeof workbook.xlsx.load
      >[0],
    );
    const rows = workbook.getWorksheet("Payments")!;
    expect(rows.getRow(1).values).toContain("Amount (cents)");
    expect(rows.getRow(2).values).toContain(-5000);
    expect(rows.getRow(2).values).toContain("reversed");
    expect(rows.getRow(2).values).toContain("Jane Smith");
  });

  it("exports all audit actions for the requested organisation", async () => {
    const filters = { ...query, type: "audit-log" as const, search: "payment" };
    repository.findReport.mockResolvedValue({
      rows: [
        {
          id: "audit-1",
          timestamp: "2026-12-01T12:00:00Z",
          actorName: "Jane Smith",
          description: "Jane Smith manually changed payment",
          meetName: "Walk",
          attendeeName: "Alice",
        },
      ],
      total: 1,
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      (await service.exportReport(filters, user)) as unknown as Parameters<
        typeof workbook.xlsx.load
      >[0],
    );
    expect(auth.hasRole).toHaveBeenCalledWith(user, "org", "admin");
    const rows = workbook.getWorksheet("Audit log")!;
    expect(rows.getRow(1).values).toContain("Action");
    expect(rows.getRow(2).values).toContain(
      "Jane Smith manually changed payment",
    );
  });

  it("validates report type, organisation ID and pagination", async () => {
    const dto = plainToInstance(ReportQueryDto, {
      organizationId: "bad",
      type: "unknown",
      page: "0",
      limit: "101",
    });
    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(["organizationId", "type", "page", "limit"]),
    );
  });

  it("includes fields hidden from the standard meet report in meet detail", async () => {
    meets.findOne.mockResolvedValue({
      id: "meet-1",
      name: "Morning walk",
      organizationId: "org",
      checkinCompleted: true,
    });
    meets.getReportData.mockResolvedValue({
      metaDefinitions: [
        {
          id: "hidden-field",
          label: "Private question",
          config: { includeInReports: false },
        },
      ],
      attendees: [
        {
          name: "Alice",
          status: "confirmed",
          org1Value: "Hikers",
          metaValues: [{ definitionId: "hidden-field", value: "Yes" }],
        },
      ],
    });

    const detail = await service.findMeetDetail("org", "meet-1", user);

    expect(detail.columns).toEqual(
      expect.arrayContaining([
        { key: "org1Value", label: "Club" },
        { key: "meta_hidden-field", label: "Private question" },
      ]),
    );
    expect(detail.rows[0]).toMatchObject({
      status: "no-show",
      org1Value: "Hikers",
      "meta_hidden-field": "Yes",
    });
    const buffer = await service.exportReport(
      { ...query, type: "meet-details", meetId: "meet-1" },
      user,
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    expect(workbook.worksheets[0].getRow(2).values).toContain(
      "Private question",
    );
    expect(workbook.worksheets[0].getRow(3).values).toContain("Yes");
  });

  it("does not expose a meet from another organisation", async () => {
    meets.findOne.mockResolvedValue({
      id: "meet-1",
      organizationId: "other-org",
    });

    await expect(
      service.findMeetDetail("org", "meet-1", user),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(meets.getReportData).not.toHaveBeenCalled();
  });

  it("exports all filtered rows and escapes spreadsheet formulas", async () => {
    repository.findReport.mockResolvedValue({
      rows: [
        {
          attendeeName: '=HYPERLINK("bad")',
          meetName: "Morning walk",
          status: "attended",
          org1Value: "12345",
          org2Value: "Hikers",
        },
      ],
      total: 1,
    });
    const buffer = await service.exportReport(
      { ...query, type: "attendees", limit: 25, page: 2 },
      user,
    );
    expect(repository.findReport).toHaveBeenCalledWith(
      expect.objectContaining({ type: "attendees", limit: 0, page: 1 }),
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    expect(workbook.worksheets[0].getRow(2).getCell(1).value).toBe(
      '\'=HYPERLINK("bad")',
    );
    expect(workbook.worksheets[0].getRow(1).getCell(3).value).toBe("Club");
    expect(workbook.worksheets[0].getRow(1).getCell(4).value).toBe("Team");
    expect(workbook.worksheets[0].getRow(2).getCell(3).value).toBe("12345");
    expect(workbook.worksheets[0].getRow(2).getCell(4).value).toBe("Hikers");
  });

  it("includes each meet application and status in the member summary workbook", async () => {
    repository.findReport.mockResolvedValue({
      rows: [
        {
          id: "member-1",
          memberName: "Alice",
          email: "alice@example.com",
          meetCount: 1,
          org1Value: "12345",
          org2Value: "Hikers",
        },
      ],
      total: 1,
    });
    repository.findMemberApplications.mockResolvedValue([
      {
        memberName: "Alice",
        email: "alice@example.com",
        org1Value: "12345",
        org2Value: "Hikers",
        meetName: "Morning walk",
        startTime: "2026-09-15T09:00:00Z",
        status: "waitlisted",
      },
    ]);

    const buffer = await service.exportReport(
      { ...query, type: "members" },
      user,
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Member summary",
      "Meet applications",
    ]);
    expect(workbook.worksheets[1].getRow(2).getCell(5).value).toBe(
      "Morning walk",
    );
    expect(workbook.worksheets[0].getRow(2).getCell(5).value).toBe(1);
    expect(workbook.worksheets[1].getRow(2).getCell(7).value).toBe(
      "waitlisted",
    );
    for (const sheet of workbook.worksheets) {
      expect(sheet.getRow(1).getCell(3).value).toBe("Club");
      expect(sheet.getRow(1).getCell(4).value).toBe("Team");
      expect(sheet.getRow(2).getCell(3).value).toBe("12345");
      expect(sheet.getRow(2).getCell(4).value).toBe("Hikers");
    }
  });

  it("checks report access before exporting member attendance", async () => {
    auth.hasRole.mockReturnValue(false);

    await expect(
      service.exportReport({ ...query, type: "members" }, user),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.findMemberApplications).not.toHaveBeenCalled();
  });
});
