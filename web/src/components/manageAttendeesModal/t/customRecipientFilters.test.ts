import AttendeeStatusEnum from "../../../types/AttendeeStatusEnum";
import { matchesCustomRecipientFilters } from "../customRecipientFilters";

describe("matchesCustomRecipientFilters", () => {
  it.each([
    ["I", true],
    ["S", false],
    ["W", true],
    ["M", true],
    [undefined, false],
  ] as const)(
    "matches the selected origins for %s",
    (signupMethod, expected) => {
      expect(
        matchesCustomRecipientFilters(
          { status: AttendeeStatusEnum.Confirmed, signupMethod },
          {
            statuses: [
              AttendeeStatusEnum.Confirmed,
              AttendeeStatusEnum.Waitlisted,
            ],
            origins: ["I", "W", "M"],
          },
        ),
      ).toBe(expected);
    },
  );

  it("requires a matching status as well as a matching origin", () => {
    expect(
      matchesCustomRecipientFilters(
        { status: AttendeeStatusEnum.Cancelled, signupMethod: "I" },
        {
          statuses: [AttendeeStatusEnum.Confirmed],
          origins: ["I"],
        },
      ),
    ).toBe(false);
  });

  it("does not constrain an unselected field", () => {
    expect(
      matchesCustomRecipientFilters(
        { status: AttendeeStatusEnum.NoShow, signupMethod: "M" },
        { statuses: [AttendeeStatusEnum.NoShow], origins: [] },
      ),
    ).toBe(true);
  });
});
