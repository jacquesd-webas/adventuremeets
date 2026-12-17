import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { Response } from "express";
import { ApiTags } from "@nestjs/swagger";
import { User } from "../auth/decorators/user.decorator";
import { UserProfile } from "../users/dto/user-profile.dto";
import { ReportQueryDto, ReportResponse } from "./dto/report-query.dto";
import { ReportsService } from "./reports.service";

@ApiTags("Reports")
@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  findReport(
    @Query() query: ReportQueryDto,
    @User() user?: UserProfile,
  ): Promise<ReportResponse> {
    return this.reports.findReport(query, user);
  }

  @Get("members/:memberId/meets")
  findMemberMeets(
    @Param("memberId") memberId: string,
    @Query("organizationId", ParseUUIDPipe) organizationId: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @User() user?: UserProfile,
  ) {
    return this.reports.findMemberMeets(
      organizationId,
      memberId,
      startDate,
      endDate,
      user,
    );
  }

  @Get("meet-detail/:meetId")
  findMeetDetail(
    @Param("meetId", ParseUUIDPipe) meetId: string,
    @Query("organizationId", ParseUUIDPipe) organizationId: string,
    @User() user?: UserProfile,
  ) {
    return this.reports.findMeetDetail(organizationId, meetId, user);
  }

  @Get("export")
  async exportReport(
    @Query() query: ReportQueryDto,
    @User() user: UserProfile | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const buffer = await this.reports.exportReport(query, user);
    response.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="${
        {
          attendees: "all-attendance-report",
          meets: "all-meets-summary",
          members: "member-summary",
          payments: "payments-report",
          "audit-log": "audit-log-report",
          "meet-details": "meet-detail-report",
        }[query.type]
      }.xlsx"`,
    );
    response.setHeader("Cache-Control", "private, no-store");
    return new StreamableFile(buffer);
  }
}
