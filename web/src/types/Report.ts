export type ReportType =
  | "attendees"
  | "meets"
  | "members"
  | "payments"
  | "audit-log"
  | "meet-details";

export type ReportFilters = {
  organizationId: string;
  type: ReportType;
  search: string;
  status: string;
  startDate: string;
  endDate: string;
  page: number;
  limit: number;
};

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
