import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { AuthService } from "../auth/auth.service";
import { MeetsService } from "../meets/meets.service";
import { UserProfile } from "../users/dto/user-profile.dto";
import {
  MeetDetailResponse,
  ReportOrganizationFields,
  ReportQueryDto,
  ReportResponse,
} from "./dto/report-query.dto";
import { ReportsRepository } from "./reports.repository";

@Injectable()
export class ReportsService {
  constructor(
    private readonly repository: ReportsRepository,
    private readonly auth: AuthService,
    private readonly meets: MeetsService,
  ) {}

  async findReport(
    query: ReportQueryDto,
    user?: UserProfile,
  ): Promise<ReportResponse> {
    if (!user) throw new UnauthorizedException();
    if (!this.auth.hasRole(user, query.organizationId, "admin")) {
      throw new ForbiddenException(
        "Only organisation admins can access reports",
      );
    }
    const statuses =
      query.type === "attendees"
        ? [
            "pending",
            "invited",
            "confirmed",
            "rejected",
            "waitlisted",
            "checked-in",
            "no-show",
            "attended",
            "cancelled",
          ]
        : query.type === "members"
          ? []
          : query.type === "audit-log"
            ? []
            : query.type === "payments"
              ? [
                  "initiating",
                  "pending",
                  "paid",
                  "failed",
                  "expired",
                  "superseded",
                  "reversed",
                ]
              : [
                  "Draft",
                  "Published",
                  "Open",
                  "Closed",
                  "Cancelled",
                  "Postponed",
                  "Completed",
                ];
    if (query.status && !statuses.includes(query.status))
      throw new BadRequestException("Invalid report status");
    this.validateDates(query.startDate, query.endDate);
    if (!(await this.repository.reportingEnabled(query.organizationId))) {
      throw new ForbiddenException(
        "Advanced reporting is not enabled for this organisation",
      );
    }
    const report = await this.repository.findReport(query);
    if (query.type !== "attendees" && query.type !== "members") return report;
    return {
      ...report,
      organizationFields: await this.getOrganizationFields(
        query.organizationId,
      ),
    };
  }

  private validateDates(startDate?: string, endDate?: string) {
    for (const date of [startDate, endDate]) {
      if (
        date &&
        (Number.isNaN(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date)
      ) {
        throw new BadRequestException("Invalid report date");
      }
    }
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException("Start date must be before end date");
    }
  }

  async findMemberMeets(
    organizationId: string,
    memberId: string,
    startDate?: string,
    endDate?: string,
    user?: UserProfile,
  ) {
    await this.assertAccess(organizationId, user);
    if (!/^[a-f0-9]{32}$/.test(memberId)) {
      throw new BadRequestException("Invalid attendee identifier");
    }
    this.validateDates(startDate, endDate);
    const [rows, organizationFields] = await Promise.all([
      this.repository.findMemberMeets(
        organizationId,
        memberId,
        startDate,
        endDate,
      ),
      this.getOrganizationFields(organizationId),
    ]);
    return { rows, organizationFields };
  }

  async findMeetDetail(
    organizationId: string,
    meetId: string,
    user?: UserProfile,
  ): Promise<MeetDetailResponse> {
    await this.assertAccess(organizationId, user);
    const meet = await this.meets.findOne(meetId);
    if (!meet || meet.organizationId !== organizationId)
      throw new NotFoundException("Meet not found");
    const { attendees, metaDefinitions } =
      await this.meets.getReportData(meetId);
    const fieldNames = await this.getOrganizationFields(organizationId);
    const columns = [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "status", label: "Status" },
      { key: "signupMethod", label: "Origin" },
      { key: "guests", label: "Guests" },
      ...(fieldNames.org1
        ? [{ key: "org1Value", label: fieldNames.org1 }]
        : []),
      ...(fieldNames.org2
        ? [{ key: "org2Value", label: fieldNames.org2 }]
        : []),
      { key: "paidDepositAt", label: "Paid deposit at" },
      { key: "paidFullAt", label: "Paid full at" },
      ...metaDefinitions.map((definition: { id: string; label: string }) => ({
        key: `meta_${definition.id}`,
        label: definition.label,
      })),
    ];
    const rows = attendees.map((attendee: any) => {
      const row: Record<string, string | number | boolean | null> = {};
      for (const column of columns)
        row[column.key] = attendee[column.key] ?? null;
      row.status =
        meet.checkinCompleted && attendee.status === "confirmed"
          ? "no-show"
          : (attendee.status ?? null);
      for (const value of attendee.metaValues ?? [])
        row[`meta_${value.definitionId}`] = value.value ?? null;
      return row;
    });
    return { meetName: meet.name ?? "Meet", columns, rows };
  }

  async exportReport(
    query: ReportQueryDto,
    user?: UserProfile,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(
      {
        attendees: "All attendance",
        meets: "All meets summary",
        members: "Member summary",
        payments: "Payments",
        "audit-log": "Audit log",
        "meet-details": "Meet detail",
      }[query.type],
    );
    const safeCell = (value: unknown) =>
      typeof value === "string" && /^[\s]*[=+\-@]/.test(value)
        ? `'${value}`
        : (value ?? "");
    if (query.type === "meet-details") {
      if (!query.meetId)
        throw new BadRequestException("Select a meet to export");
      const detail = await this.findMeetDetail(
        query.organizationId,
        query.meetId,
        user,
      );
      worksheet.addRow([safeCell(detail.meetName)]);
      worksheet.addRow(detail.columns.map((column) => safeCell(column.label)));
      for (const row of detail.rows)
        worksheet.addRow(
          detail.columns.map((column) => safeCell(row[column.key])),
        );
    } else {
      const result = await this.findReport(
        { ...query, page: 1, limit: 0 },
        user,
      );
      const organizationColumns = [
        ...(result.organizationFields?.org1
          ? [["org1Value", result.organizationFields.org1]]
          : []),
        ...(result.organizationFields?.org2
          ? [["org2Value", result.organizationFields.org2]]
          : []),
      ];
      const columns =
        query.type === "attendees"
          ? [
              ["attendeeName", "Attendee"],
              ["email", "Email"],
              ...organizationColumns,
              ["meetName", "Meet"],
              ["startTime", "Meet date"],
              ["status", "Status"],
            ]
          : query.type === "members"
            ? [
                ["memberName", "Person"],
                ["email", "Email"],
                ...organizationColumns,
                ["meetCount", "Meets"],
              ]
            : query.type === "payments"
              ? [
                  ["transactionAt", "Transaction date"],
                  ["meetName", "Meet"],
                  ["attendeeName", "Attendee"],
                  ["email", "Email"],
                  ["provider", "Provider"],
                  ["createdByName", "Recorded by"],
                  ["amountCents", "Amount (cents)"],
                  ["currencyCode", "Currency"],
                  ["status", "Status"],
                  ["merchantReference", "Merchant reference"],
                  ["providerPaymentId", "Provider payment ID"],
                ]
              : query.type === "audit-log"
                ? [
                    ["timestamp", "Date"],
                    ["actorName", "User"],
                    ["description", "Action"],
                    ["meetName", "Meet"],
                    ["attendeeName", "Attendee"],
                  ]
                : [
                    ["meetName", "Meet"],
                    ["organizerName", "Organiser"],
                    ["startTime", "Meet date"],
                    ["status", "Status"],
                    ["applied", "Applied"],
                    ["attended", "Attended"],
                  ];
      worksheet.addRow(columns.map(([, label]) => safeCell(label)));
      for (const row of result.rows)
        worksheet.addRow(
          columns.map(([key]) =>
            safeCell((row as unknown as Record<string, unknown>)[key]),
          ),
        );
      if (query.type === "members") {
        const details = await this.repository.findMemberApplications(query);
        const detailSheet = workbook.addWorksheet("Meet applications");
        detailSheet.addRow([
          "Person",
          "Email",
          ...organizationColumns.map(([, label]) => safeCell(label)),
          "Meet",
          "Meet date",
          "Status",
        ]);
        for (const detail of details) {
          detailSheet.addRow([
            safeCell(detail.memberName),
            safeCell(detail.email),
            ...organizationColumns.map(([key]) =>
              safeCell(detail[key as "org1Value" | "org2Value"]),
            ),
            safeCell(detail.meetName),
            safeCell(detail.startTime),
            safeCell(detail.status),
          ]);
        }
        detailSheet.getRow(1).font = { bold: true };
        detailSheet.columns.forEach((column) => {
          column.width = 24;
        });
      }
    }
    worksheet.getRow(query.type === "meet-details" ? 2 : 1).font = {
      bold: true,
    };
    worksheet.columns.forEach((column) => {
      column.width = 24;
    });
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.isBuffer(buffer)
      ? buffer
      : Buffer.from(buffer as ArrayBuffer);
  }

  private async assertAccess(organizationId: string, user?: UserProfile) {
    if (!user) throw new UnauthorizedException();
    if (!this.auth.hasRole(user, organizationId, "admin"))
      throw new ForbiddenException(
        "Only organisation admins can access reports",
      );
    if (!(await this.repository.reportingEnabled(organizationId)))
      throw new ForbiddenException(
        "Advanced reporting is not enabled for this organisation",
      );
  }

  private async getOrganizationFields(
    organizationId: string,
  ): Promise<ReportOrganizationFields> {
    const names =
      await this.repository.findOrganizationFieldNames(organizationId);
    return {
      org1: names?.custom_field1_name?.trim() || undefined,
      org2: names?.custom_field2_name?.trim() || undefined,
    };
  }
}
