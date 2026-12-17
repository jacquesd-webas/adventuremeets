import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class ReportQueryDto {
  @IsUUID()
  organizationId!: string;

  @IsIn([
    "attendees",
    "meets",
    "members",
    "payments",
    "audit-log",
    "meet-details",
  ])
  type!:
    | "attendees"
    | "meets"
    | "members"
    | "payments"
    | "audit-log"
    | "meet-details";

  @IsOptional()
  @IsUUID()
  meetId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}

export type ReportRow = {
  id: string;
  meetName: string;
  startTime: string | null;
  status: string;
  attendeeName?: string;
  email?: string;
  organizerName?: string;
  applied?: number;
  attended?: number;
  memberName?: string;
  meetCount?: number;
  org1Value?: string;
  org2Value?: string;
  transactionAt?: string;
  provider?: string;
  amountCents?: number;
  currencyCode?: string;
  merchantReference?: string;
  providerPaymentId?: string;
  createdByName?: string | null;
  timestamp?: string;
  description?: string;
  actorName?: string | null;
};

export type ReportOrganizationFields = { org1?: string; org2?: string };

export type ReportResponse = {
  rows: ReportRow[];
  total: number;
  organizationFields?: ReportOrganizationFields;
};

export type MemberMeetsResponse = {
  rows: ReportRow[];
  organizationFields: ReportOrganizationFields;
};

export type MeetDetailResponse = {
  meetName: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | boolean | null>[];
};
