import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";
import type { Attendee } from "../../types/AttendeeModel";

export type RecipientOrigin = "I" | "S" | "W" | "M";

export type CustomRecipientFilters = {
  statuses: AttendeeStatusEnum[];
  origins: RecipientOrigin[];
};

export function matchesCustomRecipientFilters(
  attendee: Pick<Attendee, "signupMethod"> & { status?: string },
  filters: CustomRecipientFilters,
) {
  if (
    filters.statuses.length &&
    !filters.statuses.includes(attendee.status as AttendeeStatusEnum)
  ) {
    return false;
  }

  if (!filters.origins.length) return true;
  return filters.origins.includes(attendee.signupMethod as RecipientOrigin);
}
