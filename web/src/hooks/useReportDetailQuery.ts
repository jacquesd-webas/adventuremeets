import { useQuery } from "@tanstack/react-query";
import { useApi } from "./useApi";
import type { MeetDetailResponse, MemberMeetsResponse } from "../types/Report";

export const reportDetailQueryKeys = {
  meet: (organizationId: string, meetId: string) =>
    ["reports", organizationId, "meet-detail", meetId] as const,
  member: (
    organizationId: string,
    memberId: string,
    startDate: string,
    endDate: string,
  ) =>
    [
      "reports",
      organizationId,
      "member-meets",
      memberId,
      startDate,
      endDate,
    ] as const,
};

export function useMeetDetailQuery(
  organizationId: string,
  meetId: string | null,
) {
  const api = useApi();
  return useQuery({
    queryKey: reportDetailQueryKeys.meet(organizationId, meetId ?? ""),
    enabled: Boolean(meetId),
    queryFn: () =>
      api.get<MeetDetailResponse>(
        `/reports/meet-detail/${meetId}?organizationId=${encodeURIComponent(organizationId)}`,
      ),
  });
}

export function useMemberMeetsQuery(
  organizationId: string,
  memberId: string | null,
  startDate: string,
  endDate: string,
) {
  const api = useApi();
  const params = new URLSearchParams({ organizationId });
  if (startDate) params.set("startDate", startDate);
  if (endDate) params.set("endDate", endDate);
  return useQuery({
    queryKey: reportDetailQueryKeys.member(
      organizationId,
      memberId ?? "",
      startDate,
      endDate,
    ),
    enabled: Boolean(memberId),
    queryFn: () =>
      api.get<MemberMeetsResponse>(
        `/reports/members/${memberId}/meets?${params.toString()}`,
      ),
  });
}
