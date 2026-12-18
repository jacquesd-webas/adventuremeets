import { MeetsService } from "./meets.service";
import { DatabaseService } from "../database/database.service";
import { ObjectStorageService } from "../storage/object-storage.service";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";

const buildBuilder = () => {
  const builder: any = {};
  builder.select = jest.fn().mockReturnValue(builder);
  builder.distinctOn = jest.fn().mockReturnValue(builder);
  builder.count = jest.fn().mockReturnValue(builder);
  builder.groupBy = jest.fn().mockReturnValue(builder);
  builder.as = jest.fn().mockReturnValue(builder);
  builder.join = jest.fn().mockReturnValue(builder);
  builder.leftJoin = jest.fn().mockReturnValue(builder);
  builder.where = jest.fn().mockReturnValue(builder);
  builder.whereNot = jest.fn().mockReturnValue(builder);
  builder.orWhere = jest.fn().mockReturnValue(builder);
  builder.andWhere = jest.fn().mockReturnValue(builder);
  builder.andWhereRaw = jest.fn().mockReturnValue(builder);
  builder.andWhereNot = jest.fn().mockReturnValue(builder);
  builder.whereIn = jest.fn().mockReturnValue(builder);
  builder.whereNotIn = jest.fn().mockReturnValue(builder);
  builder.whereNotNull = jest.fn().mockReturnValue(builder);
  builder.whereNull = jest.fn().mockReturnValue(builder);
  builder.whereRaw = jest.fn().mockReturnValue(builder);
  builder.orWhereRaw = jest.fn().mockReturnValue(builder);
  builder.orderByRaw = jest.fn().mockReturnValue(builder);
  builder.orderBy = jest.fn().mockReturnValue(builder);
  builder.modify = jest.fn().mockReturnValue(builder);
  builder.max = jest.fn().mockReturnValue(builder);
  builder.forUpdate = jest.fn().mockReturnValue(builder);
  builder.limit = jest.fn().mockReturnValue(builder);
  builder.offset = jest.fn().mockReturnValue(builder);
  builder.first = jest.fn();
  builder.pluck = jest.fn();
  builder.update = jest.fn();
  builder.insert = jest.fn();
  builder.del = jest.fn();
  builder.onConflict = jest.fn().mockReturnValue(builder);
  builder.ignore = jest.fn().mockReturnValue(builder);
  builder.merge = jest.fn().mockReturnValue(builder);
  return builder;
};

describe("MeetsService", () => {
  it("uses an active organisation member or falls back to Nobody for report organisers", async () => {
    const memberBuilder = buildBuilder();
    const nobodyBuilder = buildBuilder();
    nobodyBuilder.first.mockResolvedValue({ id: "nobody-1" });
    const client = (table: string) =>
      table === "users as u" ? memberBuilder : nobodyBuilder;
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    memberBuilder.first.mockResolvedValueOnce({ id: "member-1" });
    await expect(
      service.resolveReportOrganizerId("org-1", "Member@Example.com"),
    ).resolves.toBe("member-1");
    expect(memberBuilder.where).toHaveBeenCalledWith(
      "uom.organization_id",
      "org-1",
    );
    expect(memberBuilder.where).toHaveBeenCalledWith("uom.status", "active");
    expect(memberBuilder.whereRaw).toHaveBeenCalledWith("lower(u.email) = ?", [
      "member@example.com",
    ]);

    memberBuilder.first.mockResolvedValueOnce(undefined);
    await expect(
      service.resolveReportOrganizerId("org-1", "missing@example.com"),
    ).resolves.toBe("nobody-1");
    await expect(service.resolveReportOrganizerId("org-1", "")).resolves.toBe(
      "nobody-1",
    );
    expect(nobodyBuilder.where).toHaveBeenCalledWith({
      email: "nobody@adventuremeets.com",
    });
  });
  it("limits preview contact lookup to the selected meet", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      name: "Alex",
      email: "alex@example.com",
    });
    const db = {
      getClient: () => () => attendeeBuilder,
    } as unknown as DatabaseService;
    const service = new MeetsService(db, {} as ObjectStorageService);

    await expect(
      service.getAttendeeContactById("attendee-1", "meet-1"),
    ).resolves.toMatchObject({ email: "alex@example.com" });
    expect(attendeeBuilder.where).toHaveBeenCalledWith({ id: "attendee-1" });
    expect(attendeeBuilder.andWhere).toHaveBeenCalledWith({
      meet_id: "meet-1",
    });
  });

  it("creates an admin share code when publishing without replacing an existing one", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.update.mockResolvedValue([{ id: "meet-1" }]);
    const raw = jest.fn((sql, bindings) => ({ sql, bindings }));
    const db = {
      getClient: () => Object.assign(() => meetsBuilder, { raw }),
    } as unknown as DatabaseService;
    const service = new MeetsService(db, {} as ObjectStorageService);

    await service.updateStatus("meet-1", 2);

    const updates = meetsBuilder.update.mock.calls[0][0];
    expect(updates.admin_share_code.sql).toBe("coalesce(admin_share_code, ?)");
    expect(updates.admin_share_code.bindings[0]).toMatch(/^[a-f0-9]{48}$/);
  });

  it("only allows a valid admin code to check in confirmed attendees", async () => {
    const code = "a".repeat(48);
    const meetsBuilder = buildBuilder();
    meetsBuilder.first.mockResolvedValue({ admin_share_code: code });
    const attendeesBuilder = buildBuilder();
    attendeesBuilder.update.mockResolvedValue([
      { id: "attendee-1", name: "Alex", status: "checked-in" },
    ]);
    const client = (table: string) =>
      table === "meets" ? meetsBuilder : attendeesBuilder;
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.adminCheckinAttendee("meet-1", "attendee-1", "b".repeat(48)),
    ).rejects.toThrow("Invalid check-in link");
    expect(attendeesBuilder.update).not.toHaveBeenCalled();

    await expect(
      service.adminCheckinAttendee("meet-1", "attendee-1", code),
    ).resolves.toMatchObject({ status: "checked-in" });
    expect(attendeesBuilder.where).toHaveBeenCalledWith({
      meet_id: "meet-1",
      id: "attendee-1",
      status: "confirmed",
    });
  });

  it("includes attendee tags in the delegated check-in list", async () => {
    const code = "a".repeat(48);
    const meetsBuilder = buildBuilder();
    meetsBuilder.first.mockResolvedValue({ admin_share_code: code });
    const attendeesBuilder = buildBuilder();
    attendeesBuilder.select.mockResolvedValue([
      { id: "attendee-1", name: "Alex", status: "confirmed" },
      { id: "attendee-2", name: "Robin", status: "checked-in" },
    ]);
    const tagsBuilder = buildBuilder();
    tagsBuilder.select.mockResolvedValue([
      { attendee_id: "attendee-1", tag: "First aid" },
      { attendee_id: "attendee-1", tag: "Transport" },
    ]);
    const client = (table: string) => {
      if (table === "meets") return meetsBuilder;
      if (table === "meet_attendees") return attendeesBuilder;
      if (table === "attendee_tags") return tagsBuilder;
      throw new Error(`Unexpected table: ${table}`);
    };
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.listAdminCheckinAttendees("meet-1", code),
    ).resolves.toEqual({
      attendees: [
        {
          id: "attendee-1",
          name: "Alex",
          status: "confirmed",
          tags: ["First aid", "Transport"],
        },
        { id: "attendee-2", name: "Robin", status: "checked-in", tags: [] },
      ],
    });
    expect(tagsBuilder.where).toHaveBeenCalledWith({ meet_id: "meet-1" });
  });

  it("uses the latest matching answers from this user's adult signups in the same organization", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({ organization_id: "org-1" });
    const definitionsBuilder = buildBuilder();
    definitionsBuilder.select.mockResolvedValue([
      { field_key: "dietary", label: "Dietary notes", field_type: "text" },
      { field_key: "water", label: "Bring water?", field_type: "switch" },
    ]);
    const valuesBuilder = buildBuilder();
    valuesBuilder.select.mockResolvedValue([
      { label: "  DIETARY  notes ", field_type: "text", value: "Vegan" },
      { label: "Dietary notes", field_type: "text", value: "Vegetarian" },
      { label: "Bring water?", field_type: "switch", value: "false" },
      { label: "Unrelated", field_type: "text", value: "Ignore" },
    ]);
    const client = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_meta_definitions") return definitionsBuilder;
      if (table === "meet_meta_values as mv") return valuesBuilder;
      return buildBuilder();
    };
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.findPreviousAnswers("user-1", "meet-1"),
    ).resolves.toEqual({
      dietary: "Vegan",
      water: "false",
    });
    expect(valuesBuilder.where).toHaveBeenCalledWith("ma.user_id", "user-1");
    expect(valuesBuilder.where).toHaveBeenCalledWith("ma.is_minor", false);
    expect(valuesBuilder.where).toHaveBeenCalledWith(
      "m.organization_id",
      "org-1",
    );
    expect(valuesBuilder.whereNot).toHaveBeenCalledWith("ma.meet_id", "meet-1");

    await service.findPreviousAnswers("user-1", "meet-1", true);
    expect(valuesBuilder.where).toHaveBeenCalledWith("ma.is_minor", true);
  });

  it("marks check-in complete when completing a meet", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.update.mockResolvedValue([
      { id: "meet-1", checkin_completed: true },
    ]);
    const db = {
      getClient: () => () => meetsBuilder,
    } as unknown as DatabaseService;
    const service = new MeetsService(db, {} as ObjectStorageService);

    await service.updateStatus("meet-1", 7);

    expect(meetsBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ status_id: 7, checkin_completed: true }),
      ["*"],
    );
  });

  it("only finishes check-in on closed meets", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.update.mockResolvedValue([
      { id: "meet-1", checkin_completed: true },
    ]);
    const db = {
      getClient: () => () => meetsBuilder,
    } as unknown as DatabaseService;
    const service = new MeetsService(db, {} as ObjectStorageService);

    await service.completeCheckin("meet-1");

    expect(meetsBuilder.where).toHaveBeenCalledWith({
      id: "meet-1",
      status_id: 4,
    });
    expect(meetsBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ checkin_completed: true }),
      ["*"],
    );
  });

  it("includes each attendee's signup method and unread message status", async () => {
    const attendeesBuilder = buildBuilder();
    attendeesBuilder.select.mockResolvedValue([
      {
        id: "attendee-1",
        meet_id: "meet-1",
        has_unread_messages: true,
        indemnity_acceptance: {
          acceptedAt: "2026-09-30T10:00:00.000Z",
          confirmedAt: "2026-09-30T10:05:00.000Z",
          confirmationMethod: "email",
        },
      },
      {
        id: "attendee-2",
        meet_id: "meet-1",
        signup_method: "I",
        has_unread_messages: false,
      },
    ]);
    const metaDefinitionsBuilder = buildBuilder();
    metaDefinitionsBuilder.select.mockResolvedValue([]);
    const metaValuesBuilder = buildBuilder();
    metaValuesBuilder.select.mockResolvedValue([]);
    const attendeeTagsBuilder = buildBuilder();
    attendeeTagsBuilder.select.mockResolvedValue([
      { attendee_id: "attendee-1", tag: "First aid" },
      { attendee_id: "attendee-1", tag: "Transport" },
    ]);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeesBuilder;
      if (table === "meet_meta_definitions") return metaDefinitionsBuilder;
      if (table === "meet_meta_values") return metaValuesBuilder;
      if (table === "attendee_tags") return attendeeTagsBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn((sql: string) => sql);

    const db = { getClient: () => client } as unknown as DatabaseService;
    const service = new MeetsService(db, {} as ObjectStorageService);

    await expect(
      service.listAttendees("meet-1", undefined, true),
    ).resolves.toEqual({
      attendees: [
        expect.objectContaining({
          id: "attendee-1",
          hasUnreadMessages: true,
          tags: ["First aid", "Transport"],
          indemnityAcceptance: expect.objectContaining({
            confirmationMethod: "email",
          }),
        }),
        expect.objectContaining({
          id: "attendee-2",
          signupMethod: "I",
          hasUnreadMessages: false,
          tags: [],
        }),
      ],
    });
    expect(client.raw).toHaveBeenCalledWith(
      expect.stringContaining("messages.is_read = FALSE"),
    );
    expect(client.raw).toHaveBeenCalledWith(
      expect.stringContaining("indemnity_acceptance"),
    );
    expect(attendeeTagsBuilder.where).toHaveBeenCalledWith({
      meet_id: "meet-1",
    });
  });

  it("creates a meet with mapped fields", async () => {
    const meetsInsert = buildBuilder();
    meetsInsert.insert.mockImplementation(async (record: any) => [record]);

    const organizerBuilder = buildBuilder();
    organizerBuilder.first.mockResolvedValue({
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
      phone: "123",
    });
    const attendeeInsert = buildBuilder();
    attendeeInsert.insert.mockResolvedValue([{ id: "attendee-1" }]);

    const metaDefinitionsBuilder = buildBuilder();
    metaDefinitionsBuilder.select.mockResolvedValue([]);
    const metaValuesBuilder = buildBuilder();
    metaValuesBuilder.select.mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "meets") return meetsInsert;
      if (table === "users") return organizerBuilder;
      if (table === "meet_attendees") return attendeeInsert;
      if (table === "meet_meta_definitions") return metaDefinitionsBuilder;
      if (table === "meet_meta_values as mv") return metaValuesBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const created = await service.create({
      name: "Test meet",
      description: "Desc",
      organizerId: "org-1",
      organizationId: "org-2",
      location: "Cape Town",
      startTime: "2024-01-01T10:00:00Z",
      endTime: "2024-01-01T12:00:00Z",
      openingDate: "2023-12-20T00:00:00Z",
      closingDate: "2023-12-30T00:00:00Z",
      capacity: 25,
      waitlistSize: 5,
      statusId: 2,
      allowGuests: true,
      allowSelfCheckin: true,
      allowWalkins: true,
      maxGuests: 2,
      currencyId: 1,
      costCents: 1234,
      invitationWording: "Please join our camp.",
    });

    const insertArg = meetsInsert.insert.mock.calls[0][0];
    expect(insertArg.name).toBe("Test meet");
    expect(insertArg.organizer_id).toBe("org-1");
    expect(insertArg.organization_id).toBe("org-2");
    expect(insertArg.location).toBe("Cape Town");
    expect(insertArg.start_time).toBe("2024-01-01T10:00:00Z");
    expect(insertArg.end_time).toBe("2024-01-01T12:00:00Z");
    expect(insertArg.opening_date).toBe("2023-12-20T00:00:00Z");
    expect(insertArg.closing_date).toBe("2023-12-30T00:00:00Z");
    expect(insertArg.capacity).toBe(25);
    expect(insertArg.waitlist_size).toBe(5);
    expect(insertArg.status_id).toBe(2);
    expect(insertArg.allow_guests).toBe(true);
    expect(typeof insertArg.checkin_pin).toBe("string");
    expect(insertArg.checkin_pin).toHaveLength(6);
    expect(insertArg.allow_walkins).toBe(true);
    expect(insertArg.max_guests).toBe(2);
    expect(insertArg.currency_id).toBe(1);
    expect(insertArg.cost_cents).toBe(123400);
    expect(insertArg.invitation_wording).toBe("Please join our camp.");
    expect(typeof insertArg.share_code).toBe("string");
    expect(insertArg.share_code.length).toBeGreaterThan(0);
    expect(attendeeInsert.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "confirmed",
        signup_method: "M",
      }),
      ["*"],
    );

    expect(created.name).toBe("Test meet");
  });

  it("clears stored invitation wording when the editor leaves it blank", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.first.mockResolvedValue({
      id: "meet-1",
      invitation_wording: "Old wording",
    });
    meetsBuilder.update.mockResolvedValue([
      { id: "meet-1", invitation_wording: null },
    ]);
    const client: any = () => meetsBuilder;
    client.transaction = jest.fn(
      async (callback: (trx: typeof client) => unknown) => callback(client),
    );
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await service.update("meet-1", { invitationWording: null });

    expect(meetsBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ invitation_wording: null }),
      ["*"],
    );
  });

  it("returns primary image URL when fetching a meet", async () => {
    const meetRow = {
      id: "meet-1",
      name: "Meet",
      organizer_id: "org-1",
      organization_id: "org-2",
      status_id: 2,
      indemnity_pdfs_id: "pdf-1",
      confirmed_count: 4,
      rejected_count: 2,
      invitation_wording: "Please join our camp.",
    };
    const imageRow = {
      id: "image-1",
      meet_id: "meet-1",
      url: "https://cdn.example.com/meet.jpg",
      object_key: "meets/meet-1/meet.jpg",
      is_primary: true,
      aspect: "W",
    };

    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue(meetRow);

    const imageBuilder = buildBuilder();
    imageBuilder.select.mockResolvedValue([imageRow]);

    const metaBuilder = buildBuilder();
    metaBuilder.select = jest.fn().mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "meets as m") return meetBuilder;
      if (table === "meet_images") return imageBuilder;
      if (table === "meet_meta_definitions") return metaBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const result = await service.findOne("meet-1");
    expect(result.imageUrl).toBe(
      "http://localhost:8000/api/v1/storage/images?key=meets%2Fmeet-1%2Fmeet.jpg",
    );
    expect(result.confirmedCount).toBe(4);
    expect(result.rejectedCount).toBe(2);
    expect(client.raw).toHaveBeenCalledWith(
      "sum(case when status in ('rejected', 'cancelled') then 1 + coalesce(guests, 0) else 0 end) as rejected_count",
    );
    expect(result.invitationWording).toBe("Please join our camp.");
    expect(result.hasPdfIndemnityTemplate).toBe(true);
    expect(result.images).toEqual([
      expect.objectContaining({
        id: "image-1",
        meetId: "meet-1",
        url: "http://localhost:8000/api/v1/storage/images?key=meets%2Fmeet-1%2Fmeet.jpg",
        isPrimary: true,
        aspect: "W",
      }),
    ]);
  });

  it("classifies attendee thread messages as sent or received using the attendee email", async () => {
    const messagesBuilder = buildBuilder();
    messagesBuilder.select.mockResolvedValue([
      {
        message_id: "message-1",
        timestamp: "2026-06-19T10:00:00.000Z",
        from: "noreply@adventuremeets.apps.fringecoding.com",
        to: "Alex <alex@example.com>",
        is_read: true,
        email_status: "opened",
        opened_at: "2026-06-19T10:05:00.000Z",
        content: "Subject: Update\n\nSee you there",
        attendee_email: "alex@example.com",
      },
      {
        message_id: "message-2",
        timestamp: "2026-06-19T11:00:00.000Z",
        from: "Alex <alex@example.com>",
        to: "organizer@example.com",
        is_read: false,
        content: "Subject: Re: Update\n\nThanks",
        attendee_email: "alex@example.com",
      },
      {
        message_id: "message-3",
        timestamp: "2026-06-19T12:00:00.000Z",
        from: "organizer@example.com",
        to: "alex@example.com",
        content: [
          "Subject: Re: Update",
          "",
          "--Apple-Mail-ABC",
          "Content-Type: text/html; charset=utf-8",
          "Content-Transfer-Encoding: quoted-printable",
          "",
          "<div>It=E2=80=99s fine.</div>",
          "--Apple-Mail-ABC--",
        ].join("\n"),
        attendee_email: "alex@example.com",
      },
    ]);

    const client: any = (table: string) => {
      if (table === "messages as m") return messagesBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const result = await service.listAttendeeMessages("meet-1", "attendee-1");

    expect(result).toEqual([
      expect.objectContaining({
        id: "message-1",
        direction: "sent",
        emailStatus: "opened",
        openedAt: "2026-06-19T10:05:00.000Z",
      }),
      expect.objectContaining({
        id: "message-2",
        direction: "received",
      }),
      expect.objectContaining({
        id: "message-3",
        direction: "sent",
        content: "Subject: Re: Update\n\nIt’s fine.",
      }),
    ]);
  });

  it("returns attending attendee previews only for logged-in attendees who are going", async () => {
    const meetRow = {
      id: "meet-1",
      name: "Meet",
      organizer_id: "org-1",
      organization_id: "org-2",
      status_id: 2,
      my_attendee_status: "confirmed",
    };

    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue(meetRow);

    const attendeeCountsBuilder = buildBuilder();

    const attendingAttendeesBuilder = buildBuilder();
    attendingAttendeesBuilder.select.mockResolvedValue([
      {
        id: "attendee-1",
        name: "Guest Person",
        first_name: null,
        last_name: null,
        avatar_url: null,
      },
      {
        id: "attendee-2",
        name: null,
        first_name: "Alice",
        last_name: "Walker",
        avatar_url: "https://cdn.example.com/alice.jpg",
        avatar_object_key: "avatars/user-1/alice.jpg",
      },
    ]);

    const imageBuilder = buildBuilder();
    imageBuilder.select.mockResolvedValue([]);

    const metaBuilder = buildBuilder();
    metaBuilder.select = jest.fn().mockResolvedValue([]);

    let meetAttendeesCalls = 0;
    const client: any = (table: string) => {
      if (table === "meets as m") return meetBuilder;
      if (table === "meet_images") return imageBuilder;
      if (table === "meet_meta_definitions") return metaBuilder;
      if (table === "meet_attendees") {
        meetAttendeesCalls += 1;
        return meetAttendeesCalls === 1
          ? attendeeCountsBuilder
          : attendingAttendeesBuilder;
      }
      if (table === "meet_attendees as ma") return attendingAttendeesBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const result = await service.findOne("meet-1", "user-1");

    expect(result.attendingAttendees).toEqual([
      { id: "attendee-1", name: "Guest Person", avatarUrl: undefined },
      {
        id: "attendee-2",
        name: "Alice Walker",
        avatarUrl:
          "http://localhost:8000/api/v1/storage/images?key=avatars%2Fuser-1%2Falice.jpg",
      },
    ]);
  });

  it("returns attending attendee previews on attendee status only for attendees who are going", async () => {
    const meetRow = {
      id: "meet-1",
      name: "Meet",
      organizer_id: "org-1",
      organization_id: "org-2",
      status_id: 2,
    };

    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue(meetRow);

    const attendeeCountsBuilder = buildBuilder();

    const statusAttendeeBuilder = buildBuilder();
    statusAttendeeBuilder.first.mockResolvedValue({
      id: "attendee-1",
      status: "checked-in",
      amount_due_cents: 10000,
      amount_paid_cents: 2500,
    });

    const attendingAttendeesBuilder = buildBuilder();
    attendingAttendeesBuilder.select.mockResolvedValue([
      {
        id: "attendee-1",
        name: "Alice Walker",
        first_name: null,
        last_name: null,
        avatar_url: "https://cdn.example.com/alice.jpg",
        avatar_object_key: "avatars/user-1/alice.jpg",
      },
    ]);

    const imageBuilder = buildBuilder();
    imageBuilder.select.mockResolvedValue([]);

    const metaBuilder = buildBuilder();
    metaBuilder.select = jest.fn().mockResolvedValue([]);

    let meetAttendeesCalls = 0;
    const client: any = (table: string) => {
      if (table === "meets as m") return meetBuilder;
      if (table === "meet_images") return imageBuilder;
      if (table === "meet_meta_definitions") return metaBuilder;
      if (table === "meet_attendees") {
        meetAttendeesCalls += 1;
        if (meetAttendeesCalls === 1) return attendeeCountsBuilder;
        return statusAttendeeBuilder;
      }
      if (table === "meet_attendees as ma") return attendingAttendeesBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const result = await service.findAttendeeStatus("meet-1", "attendee-1");

    expect(result.attendee).toEqual(
      expect.objectContaining({
        amountDueCents: 10000,
        amountPaidCents: 2500,
      }),
    );

    expect(result.attendingAttendees).toEqual([
      {
        id: "attendee-1",
        name: "Alice Walker",
        avatarUrl:
          "http://localhost:8000/api/v1/storage/images?key=avatars%2Fuser-1%2Falice.jpg",
      },
    ]);
  });

  it("clones a meet as a draft without carrying over dates", async () => {
    const sourceMeet = {
      id: "meet-1",
      name: "Original meet",
      organizer_id: "organizer-1",
      organization_id: "org-1",
      description: "Desc",
      location: "Cape Town",
      location_lat: -33.9,
      location_long: 18.4,
      start_time: "2026-04-20T08:00:00Z",
      end_time: "2026-04-20T10:00:00Z",
      opening_date: "2026-04-01T00:00:00Z",
      closing_date: "2026-04-18T00:00:00Z",
      scheduled_date: "2026-04-20T08:00:00Z",
      confirm_date: "2026-04-19T00:00:00Z",
      status_id: 7,
      checkin_completed: true,
      share_code: "original-share",
      currency_id: 1,
      cost_cents: 2500,
      deposit_cents: 1000,
      allow_guests: true,
      checkin_pin: "ABC123",
      allow_walkins: true,
      indemnity_pdfs_id: "pdf-1",
      max_guests: 2,
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-02T00:00:00Z",
    };

    const meetsBuilder = buildBuilder();
    meetsBuilder.first.mockResolvedValue(sourceMeet);
    meetsBuilder.insert.mockImplementation(async (record: any) => [
      { ...record, id: "meet-2" },
    ]);

    const metaDefinitionsBuilder = buildBuilder();
    metaDefinitionsBuilder.select
      .mockResolvedValueOnce([
        {
          field_key: "fitness",
          label: "Fitness",
          field_type: "text",
          required: true,
          config: { includeInReports: true },
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { field_key: "fitness", label: "Fitness", field_type: "text" },
      ])
      .mockResolvedValueOnce([{ id: "meta-2", field_key: "fitness" }]);

    const imagesBuilder = buildBuilder();
    imagesBuilder.select.mockResolvedValue([
      {
        object_key: "meets/meet-1/image.jpg",
        url: "https://cdn.example.com/meet.jpg",
        content_type: "image/jpeg",
        size_bytes: 12345,
        aspect: "O",
        is_primary: true,
      },
    ]);

    const indemnityTemplateBuilder = buildBuilder();
    indemnityTemplateBuilder.first.mockResolvedValue({
      object_key: "meets/meet-1/indemnity/form.pdf",
      filename: "parent-consent.pdf",
    });

    const organizerBuilder = buildBuilder();
    organizerBuilder.first.mockResolvedValue({
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
      phone: "123",
    });

    const attendeesBuilder = buildBuilder();
    attendeesBuilder.insert.mockResolvedValue([{ id: "attendee-1" }]);

    const metaValuesBuilder = buildBuilder();
    metaValuesBuilder.select.mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "meets") return meetsBuilder;
      if (table === "meet_meta_definitions") return metaDefinitionsBuilder;
      if (table === "meet_images") return imagesBuilder;
      if (table === "indemnity_pdfs") return indemnityTemplateBuilder;
      if (table === "meet_indemnity_templates") return indemnityTemplateBuilder;
      if (table === "users") return organizerBuilder;
      if (table === "meet_attendees") return attendeesBuilder;
      if (table === "meet_meta_values as mv") return metaValuesBuilder;
      if (table === "meet_meta_values") return buildBuilder();
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const cloned = await service.clone("meet-1", {
      name: "Original meet Copy",
      organizerId: "organizer-2",
    });

    const clonedInsertArg = meetsBuilder.insert.mock.calls[0][0];
    expect(clonedInsertArg.name).toBe("Original meet Copy");
    expect(clonedInsertArg.organizer_id).toBe("organizer-2");
    expect(clonedInsertArg.status_id).toBe(1);
    expect(clonedInsertArg.checkin_completed).toBe(false);
    expect(clonedInsertArg.indemnity_pdfs_id).toBe("pdf-1");
    expect(indemnityTemplateBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        meet_id: "meet-2",
        object_key: "meets/meet-1/indemnity/form.pdf",
      }),
    );
    expect(clonedInsertArg.start_time).toBeNull();
    expect(clonedInsertArg.end_time).toBeNull();
    expect(clonedInsertArg.opening_date).toBeNull();
    expect(clonedInsertArg.closing_date).toBeNull();
    expect(clonedInsertArg.scheduled_date).toBeNull();
    expect(clonedInsertArg.confirm_date).toBeNull();
    expect(clonedInsertArg.share_code).not.toBe(sourceMeet.share_code);
    expect(clonedInsertArg.checkin_pin).not.toBe(sourceMeet.checkin_pin);
    expect(clonedInsertArg.checkin_pin).toHaveLength(6);

    const clonedMetaInsertArg = metaDefinitionsBuilder.insert.mock.calls[0][0];
    expect(clonedMetaInsertArg).toEqual([
      expect.objectContaining({
        meet_id: "meet-2",
        field_key: "fitness",
        label: "Fitness",
        field_type: "text",
      }),
    ]);

    const clonedImageInsertArg = imagesBuilder.insert.mock.calls[0][0];
    expect(clonedImageInsertArg).toEqual([
      expect.objectContaining({
        meet_id: "meet-2",
        object_key: "meets/meet-1/image.jpg",
        url: "https://cdn.example.com/meet.jpg",
        aspect: "O",
        is_primary: true,
      }),
    ]);

    expect(cloned.id).toBe("meet-2");
  });

  it("uses overlap filtering for calendar view and excludes drafts", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.modify.mockImplementation(
      (callback: (builder: any) => void) => {
        callback(meetsBuilder);
        return meetsBuilder;
      },
    );
    meetsBuilder.limit.mockReturnValue(meetsBuilder);
    meetsBuilder.offset.mockResolvedValue([]);

    const totalBuilder = buildBuilder();
    totalBuilder.count.mockReturnValue(totalBuilder);
    totalBuilder.then = (resolve: (value: { count: string }[]) => void) =>
      resolve([{ count: "0" }]);

    const client: any = (table: string) => {
      if (table === "meets as m") return meetsBuilder;
      if (table === "meets") return totalBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const startDate = new Date("2026-04-24T00:00:00Z");
    const endDate = new Date("2026-06-07T23:59:59Z");

    await service.findAll(
      "calendar",
      1,
      200,
      ["org-1"],
      true,
      "user-1",
      startDate,
      endDate,
      null,
    );

    expect(meetsBuilder.whereNotIn).toHaveBeenCalledWith("status_id", [1]);
    expect(totalBuilder.whereNotIn).toHaveBeenCalledWith("status_id", [1]);
    expect(meetsBuilder.whereRaw).toHaveBeenCalledWith(
      "coalesce(m.end_time, m.start_time) >= ?",
      [startDate.toISOString()],
    );
    expect(totalBuilder.whereRaw).toHaveBeenCalledWith(
      "coalesce(end_time, start_time) >= ?",
      [startDate.toISOString()],
    );
    expect(meetsBuilder.where).toHaveBeenCalledWith(
      "m.start_time",
      "<=",
      endDate.toISOString(),
    );
    expect(totalBuilder.where).toHaveBeenCalledWith(
      "start_time",
      "<=",
      endDate.toISOString(),
    );
  });

  it("shows all non-draft meets to members when the organization allows it", async () => {
    const organizationsBuilder = buildBuilder();
    organizationsBuilder.select.mockResolvedValue([
      { id: "org-1", can_view_all_meets: true },
    ]);

    const meetsBuilder = buildBuilder();
    meetsBuilder.limit.mockReturnValue(meetsBuilder);
    meetsBuilder.offset.mockResolvedValue([]);

    const totalBuilder = buildBuilder();
    totalBuilder.count.mockReturnValue(totalBuilder);
    totalBuilder.then = (resolve: (value: { count: string }[]) => void) =>
      resolve([{ count: "0" }]);

    const client: any = (table: string) => {
      if (table === "organizations") return organizationsBuilder;
      if (table === "meets as m") return meetsBuilder;
      if (table === "meets") return totalBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await service.findAll("all", 1, 20, ["org-1"], false, "user-1");

    expect(client.raw).toHaveBeenCalledWith(
      "sum(case when status in ('rejected', 'cancelled') then 1 + coalesce(guests, 0) else 0 end) as rejected_count",
    );

    expect(organizationsBuilder.whereIn).toHaveBeenCalledWith("id", ["org-1"]);
    expect(meetsBuilder.where).toHaveBeenCalledWith("m.status_id", "!=", 1);
    expect(totalBuilder.where).toHaveBeenCalledWith("status_id", "!=", 1);
    expect(meetsBuilder.where).not.toHaveBeenCalledWith("m.is_hidden", false);
    expect(totalBuilder.where).not.toHaveBeenCalledWith("is_hidden", false);
  });

  it('deduplicates "my" attendee meets when a user has both adult and minor attendee rows', async () => {
    const organizationsBuilder = buildBuilder();
    organizationsBuilder.select.mockResolvedValue([]);

    const myAttendeeStatusBuilder = buildBuilder();
    myAttendeeStatusBuilder.as.mockReturnValue(myAttendeeStatusBuilder);

    const meetsBuilder = buildBuilder();
    meetsBuilder.modify.mockImplementation(
      (callback: (builder: any) => void) => {
        callback(meetsBuilder);
        return meetsBuilder;
      },
    );
    meetsBuilder.limit.mockReturnValue(meetsBuilder);
    meetsBuilder.offset.mockResolvedValue([]);

    const totalBuilder = buildBuilder();
    totalBuilder.count.mockReturnValue(totalBuilder);
    totalBuilder.then = (resolve: (value: { count: string }[]) => void) =>
      resolve([{ count: "0" }]);

    const attendeeCountsBuilder = buildBuilder();

    const client: any = (table: string) => {
      if (table === "organizations") return organizationsBuilder;
      if (table === "meet_attendees as ua") return myAttendeeStatusBuilder;
      if (table === "meet_attendees") return attendeeCountsBuilder;
      if (table === "meets as m") return meetsBuilder;
      if (table === "meets") return totalBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn((sql: string) => sql);

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await service.findAll("my", 1, 20, ["org-1"], false, "user-1");

    expect(myAttendeeStatusBuilder.distinctOn).toHaveBeenCalledWith(
      "ua.meet_id",
    );
    expect(myAttendeeStatusBuilder.where).toHaveBeenCalledWith(
      "ua.user_id",
      "user-1",
    );
    expect(myAttendeeStatusBuilder.orderByRaw).toHaveBeenCalledWith(
      "case when coalesce(ua.is_minor, false) then 1 else 0 end asc",
    );
    expect(meetsBuilder.leftJoin).toHaveBeenCalledWith(
      myAttendeeStatusBuilder,
      "ua.meet_id",
      "m.id",
    );
  });

  it("rejects duplicate adult attendee inserts with a conflict error", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      capacity: null,
      waitlist_size: 0,
      auto_placement: false,
    });

    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({ max: 0 });
    attendeeBuilder.insert.mockRejectedValue({
      code: "23505",
      constraint: "meet_attendees_meet_id_user_id_non_minor_unique",
    });

    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.addAttendee("meet-1", {
        userId: "user-1",
        isMinor: false,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("creates a checked-in attendee when a valid check-in pin is supplied", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      capacity: null,
      waitlist_size: 0,
      auto_placement: false,
      checkin_pin: "PIN123",
    });

    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({ max: 0 });
    attendeeBuilder.insert.mockResolvedValue([
      { id: "attendee-1", status: "checked-in" },
    ]);

    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await service.addAttendee("meet-1", {
      name: "Walk In",
      org1Value: "Club 42",
      org2Value: "North",
      checkinPin: "PIN123",
    });

    expect(attendeeBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        meet_id: "meet-1",
        name: "Walk In",
        org1_value: "Club 42",
        org2_value: "North",
        status: "checked-in",
        signup_method: "W",
      }),
      ["*"],
    );
  });

  it("requires and stores each guest name for a named-guests meet", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      auto_placement: false,
      named_guests: true,
      max_guests: 2,
    });
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({ max: 0 });
    attendeeBuilder.insert.mockResolvedValue([{ id: "attendee-1" }]);
    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.addAttendee("meet-1", { name: "Host", guests: 1 }),
    ).rejects.toThrow(BadRequestException);

    await service.addAttendee("meet-1", {
      name: "Host",
      guests: 1,
      guestsList: [{ name: "  Alex  ", isMinor: false }],
    });
    expect(attendeeBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        guests: 1,
        guests_list: JSON.stringify([{ name: "Alex", isMinor: false }]),
        signup_method: "S",
      }),
      ["*"],
    );

    meetBuilder.first.mockResolvedValue({
      auto_placement: false,
      named_guests: false,
    });
    await service.addAttendee("meet-1", { name: "Another host", guests: 1 });
    expect(attendeeBuilder.insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ guests: 1, guests_list: "[]" }),
      ["*"],
    );
  });

  it("reduces the inviting attendee's guest count when a guest signs up", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({ auto_placement: false });
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.update.mockResolvedValue([{ id: "host-1" }]);
    attendeeBuilder.first.mockResolvedValue({ max: 0 });
    attendeeBuilder.insert.mockResolvedValue([
      { id: "guest-1", guest_of: "host-1" },
    ]);
    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn((sql: string) => sql);
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await service.addAttendee("meet-1", {
      name: "Guest",
      guestOf: "host-1",
    });

    expect(attendeeBuilder.where).toHaveBeenCalledWith({
      id: "host-1",
      meet_id: "meet-1",
    });
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        guests: "greatest(coalesce(guests, 0) - 1, 0)",
      }),
      ["id"],
    );
    expect(attendeeBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ guest_of: "host-1" }),
      ["*"],
    );
    expect(meetBuilder.forUpdate.mock.invocationCallOrder[0]).toBeLessThan(
      attendeeBuilder.update.mock.invocationCallOrder[0],
    );
    expect(attendeeBuilder.update.mock.invocationCallOrder[0]).toBeLessThan(
      attendeeBuilder.insert.mock.invocationCallOrder[0],
    );
  });

  it("reduces the host's guest count when a guest accepts an invitation", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({ auto_placement: false });
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.select.mockResolvedValue([
      { id: "invited-1", email: "guest@example.com" },
    ]);
    attendeeBuilder.update
      .mockResolvedValueOnce([{ id: "host-1" }])
      .mockResolvedValueOnce([{ id: "invited-1", status: "confirmed" }]);
    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn((sql: string) => sql);
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await service.addAttendee("meet-1", {
      name: "Guest",
      email: "guest@example.com",
      guestOf: "host-1",
    });

    expect(attendeeBuilder.update).toHaveBeenCalledTimes(2);
    expect(attendeeBuilder.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        guest_of: "host-1",
        status: "confirmed",
        signup_method: "I",
      }),
      ["*"],
    );
    expect(attendeeBuilder.insert).not.toHaveBeenCalled();
  });

  it("rejects a guest invite from an attendee in another meet", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({ auto_placement: false });
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.update.mockResolvedValue([]);
    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn((sql: string) => sql);
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.addAttendee("meet-1", { name: "Guest", guestOf: "host-2" }),
    ).rejects.toThrow(BadRequestException);
    expect(attendeeBuilder.where).toHaveBeenCalledWith({
      id: "host-2",
      meet_id: "meet-1",
    });
    expect(attendeeBuilder.insert).not.toHaveBeenCalled();
  });

  it("keeps indemnity unaccepted until anonymous email confirmation", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      capacity: null,
      waitlist_size: 0,
      auto_placement: false,
      checkin_pin: null,
      need_indemnity_confirmation_email: true,
    });

    const attendeeBuilder = buildBuilder();
    attendeeBuilder.select.mockResolvedValue([]);
    attendeeBuilder.first.mockResolvedValue({ max: 0 });
    attendeeBuilder.insert.mockResolvedValue([
      { id: "attendee-1", status: "pending", indemnity_accepted: false },
    ]);
    const acceptanceBuilder = buildBuilder();
    acceptanceBuilder.insert.mockResolvedValue([{}]);

    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendee_indemnity_acceptances") {
        return acceptanceBuilder;
      }
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    const result = await service.addAttendee("meet-1", {
      name: "Anonymous Walker",
      email: "walker@example.com",
      indemnityAccepted: true,
    });

    expect(attendeeBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ indemnity_accepted: false }),
      ["*"],
    );
    expect(acceptanceBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        attendee_id: "attendee-1",
        meet_id: "meet-1",
        accepted_by_name: "Anonymous Walker",
        accepted_by_email: "walker@example.com",
        confirmed_at: null,
        confirmation_method: null,
      }),
    );
    expect(result.attendee.indemnityAccepted).toBe(false);
  });

  it("expires indemnity confirmation links one day after the meet starts", () => {
    const service = new MeetsService(
      {} as DatabaseService,
      {} as ObjectStorageService,
    );
    const startTime = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const token = service.createIndemnityConfirmationToken(
      "meet-1",
      "attendee-1",
      "walker@example.com",
      startTime,
    );

    expect(Number(token.split(".")[0])).toBe(
      Math.floor(Date.parse(startTime) / 1000) + 24 * 60 * 60,
    );
    expect(() =>
      service.createIndemnityConfirmationToken(
        "meet-1",
        "attendee-1",
        "walker@example.com",
        undefined,
      ),
    ).toThrow(BadRequestException);
  });

  it("confirms indemnity without changing attendee status", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      id: "meet-1",
      indemnity: "Waiver text",
      time_zone: "Africa/Johannesburg",
      has_indemnity: true,
      need_indemnity_confirmation_email: true,
    });
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      id: "attendee-1",
      email: "walker@example.com",
      phone: "+27123456789",
      name: "Trail Walker",
      guardian_name: null,
      is_minor: false,
      indemnity_accepted: false,
    });
    attendeeBuilder.update.mockResolvedValue(1);
    const acceptanceBuilder = buildBuilder();
    acceptanceBuilder.first.mockResolvedValue({ id: "acceptance-1" });
    acceptanceBuilder.update.mockResolvedValue(1);

    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendee_indemnity_acceptances") {
        return acceptanceBuilder;
      }
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );
    const token = service.createIndemnityConfirmationToken(
      "meet-1",
      "attendee-1",
      "walker@example.com",
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    );

    await expect(
      service.confirmIndemnityAcceptance("meet-1", "attendee-1", token),
    ).resolves.toEqual({ indemnityAccepted: true });

    expect(attendeeBuilder.update).toHaveBeenCalledWith({
      indemnity_accepted: true,
      updated_at: expect.any(String),
    });
    expect(attendeeBuilder.update.mock.calls[0][0]).not.toHaveProperty(
      "status",
    );
    expect(acceptanceBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        confirmed_at: expect.any(String),
        confirmation_method: "email",
      }),
    );
    expect(acceptanceBuilder.insert).not.toHaveBeenCalled();
  });

  it("records acceptance from a requested electronic indemnity link", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      id: "meet-1",
      indemnity: "Waiver text",
      has_indemnity: true,
      need_indemnity_confirmation_email: false,
    });
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      id: "attendee-1",
      email: "walker@example.com",
      name: "Trail Walker",
      indemnity_accepted: false,
    });
    const acceptanceBuilder = buildBuilder();
    acceptanceBuilder.first.mockResolvedValue(undefined);
    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendee_indemnity_acceptances") {
        return acceptanceBuilder;
      }
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );
    const token = service.createIndemnityConfirmationToken(
      "meet-1",
      "attendee-1",
      "walker@example.com",
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    );

    await expect(
      service.confirmIndemnityAcceptance("meet-1", "attendee-1", token),
    ).resolves.toEqual({ indemnityAccepted: true });

    expect(attendeeBuilder.update).toHaveBeenCalledWith({
      indemnity_accepted: true,
      updated_at: expect.any(String),
    });
    expect(acceptanceBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        attendee_id: "attendee-1",
        confirmation_method: "email",
        indemnity_text_hash: expect.any(String),
      }),
    );
  });

  it("does not accept a PDF indemnity through an electronic link", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      id: "meet-1",
      has_indemnity: true,
      indemnity_pdfs_id: "pdf-1",
    });
    const attendeeBuilder = buildBuilder();
    const client: any = (table: string) => {
      if (table === "meets") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.confirmIndemnityAcceptance("meet-1", "attendee-1", "token"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(attendeeBuilder.update).not.toHaveBeenCalled();
  });

  it("rejects duplicate adult attendee updates with a conflict error", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.update.mockRejectedValue({
      code: "23505",
      constraint: "meet_attendees_meet_id_user_id_non_minor_unique",
    });

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.updateAttendee("meet-1", "attendee-1", {
        userId: "user-1",
        isMinor: false,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("allows amount due changes while an attendee has an open payment link", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      amount_due_cents: 5000,
      amount_paid_cents: 0,
    });
    attendeeBuilder.update.mockResolvedValue([{ id: "attendee-1" }]);
    const paymentBuilder = buildBuilder();
    paymentBuilder.first.mockResolvedValue({ id: "payment-1" });
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      organization_id: "org-1",
      currency_code: "ZAR",
    });
    const auditBuilder = buildBuilder();
    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "attendee_payments") return paymentBuilder;
      if (table === "meets") return meetBuilder;
      if (table === "audit_log") return auditBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await expect(
      service.updateAttendee("meet-1", "attendee-1", {
        amountDueCents: 6000,
      }),
    ).resolves.toBeDefined();
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({ amount_due_cents: 6000 }),
      ["*"],
    );
    expect(auditBuilder.insert).toHaveBeenCalled();
  });

  it.each(["ZAR", "USD"])(
    "adjusts attendee payments and writes amounts in %s to the audit record",
    async (currencyCode) => {
      const attendeeBuilder = buildBuilder();
      attendeeBuilder.first.mockResolvedValue({
        amount_due_cents: 10000,
        amount_paid_cents: 0,
        paid_full_at: null,
        paid_deposit_at: null,
      });
      attendeeBuilder.update.mockResolvedValue([
        {
          id: "attendee-1",
          meet_id: "meet-1",
          amount_due_cents: 10000,
          amount_paid_cents: 5000,
        },
      ]);
      const paymentBuilder = buildBuilder();
      paymentBuilder.first.mockResolvedValue(null);
      const meetBuilder = buildBuilder();
      meetBuilder.first.mockResolvedValue({
        organization_id: "org-1",
        currency_code: currencyCode,
      });
      const userBuilder = buildBuilder();
      userBuilder.first.mockResolvedValue({
        first_name: "Jane",
        last_name: "Smith",
      });
      const auditBuilder = buildBuilder();
      const client: any = (table: string) => {
        if (table === "meet_attendees") return attendeeBuilder;
        if (table === "attendee_payments") return paymentBuilder;
        if (table === "meets") return meetBuilder;
        if (table === "users") return userBuilder;
        if (table === "audit_log") return auditBuilder;
        return buildBuilder();
      };
      client.transaction = jest.fn(async (callback: any) => callback(client));
      const service = new MeetsService(
        { getClient: () => client } as unknown as DatabaseService,
        {} as ObjectStorageService,
      );

      await service.updateAttendee(
        "meet-1",
        "attendee-1",
        { amountDueCents: 10000, amountPaidCents: 5000 },
        { paymentAdjustmentUserId: "user-1" },
      );
      expect(meetBuilder.leftJoin).toHaveBeenCalledWith(
        "currencies as c",
        "c.id",
        "meets.currency_id",
      );
      expect(meetBuilder.first).toHaveBeenCalledWith(
        "meets.organization_id",
        "c.code as currency_code",
      );
      expect(attendeeBuilder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          amount_due_cents: 10000,
          amount_paid_cents: 5000,
          paid_deposit_at: expect.any(Date),
          paid_full_at: null,
        }),
        ["*"],
      );
      expect(auditBuilder.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          org_id: "org-1",
          user_id: "user-1",
          description: expect.stringContaining(
            "Jane Smith manually changed payment",
          ),
        }),
      );
      expect(auditBuilder.insert.mock.calls[0][0].description).toBe(
        `Jane Smith manually changed payment: due ${currencyCode} 100.00 to ${currencyCode} 100.00, paid ${currencyCode} 0.00 to ${currencyCode} 50.00`,
      );
      expect(paymentBuilder.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "manual",
          created_by_user_id: "user-1",
          amount_cents: 5000,
          status: "paid",
        }),
      );
    },
  );

  it("marks an attendee paid in full when a manual amount adjustment covers the balance", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      amount_due_cents: 10000,
      amount_paid_cents: 5000,
      paid_full_at: null,
      paid_deposit_at: new Date("2026-01-01T00:00:00Z"),
    });
    attendeeBuilder.update.mockResolvedValue([
      { id: "attendee-1", amount_due_cents: 10000, amount_paid_cents: 10000 },
    ]);
    const paymentBuilder = buildBuilder();
    paymentBuilder.first.mockResolvedValue(null);
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      organization_id: "org-1",
      currency_code: "ZAR",
    });
    const auditBuilder = buildBuilder();
    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "attendee_payments") return paymentBuilder;
      if (table === "meets") return meetBuilder;
      if (table === "audit_log") return auditBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await service.updateAttendee("meet-1", "attendee-1", {
      amountDueCents: 10000,
      amountPaidCents: 10000,
    });
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        paid_full_at: expect.any(Date),
        paid_deposit_at: new Date("2026-01-01T00:00:00Z"),
      }),
      ["*"],
    );
  });

  it("records a manual reversal when a paid status is cleared", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      amount_due_cents: 10000,
      amount_paid_cents: 10000,
      paid_full_at: new Date("2026-12-01T10:00:00Z"),
      paid_deposit_at: null,
    });
    attendeeBuilder.update.mockResolvedValue([
      { id: "attendee-1", amount_due_cents: 10000, amount_paid_cents: 0 },
    ]);
    const paymentBuilder = buildBuilder();
    paymentBuilder.first.mockResolvedValue(null);
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      organization_id: "org-1",
      currency_code: "ZAR",
    });
    const auditBuilder = buildBuilder();
    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "attendee_payments") return paymentBuilder;
      if (table === "meets") return meetBuilder;
      if (table === "audit_log") return auditBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (callback: any) => callback(client));
    const service = new MeetsService(
      { getClient: () => client } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );

    await service.updateAttendee("meet-1", "attendee-1", {
      amountPaidCents: 0,
    });
    expect(paymentBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "manual",
        amount_cents: -10000,
        status: "reversed",
      }),
    );
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_paid_cents: 0,
        paid_full_at: null,
      }),
      ["*"],
    );
  });

  it("resets confirmed attendees to invited while excluding the organizer attendee", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.update.mockResolvedValue(3);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const result = await service.resetConfirmedAttendeesToInvited(
      "meet-1",
      "organizer-1",
    );

    expect(attendeeBuilder.where).toHaveBeenCalledWith({
      meet_id: "meet-1",
      status: "confirmed",
    });
    expect(attendeeBuilder.andWhere).toHaveBeenCalledWith(expect.any(Function));

    const filterBuilder = {
      whereNull: jest.fn().mockReturnThis(),
      orWhereNot: jest.fn().mockReturnThis(),
    };
    const filterCallback = (attendeeBuilder.andWhere as jest.Mock).mock
      .calls[0][0];
    filterCallback(filterBuilder);

    expect(filterBuilder.whereNull).toHaveBeenCalledWith("user_id");
    expect(filterBuilder.orWhereNot).toHaveBeenCalledWith(
      "user_id",
      "organizer-1",
    );
    expect(attendeeBuilder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "invited",
        updated_at: expect.any(String),
      }),
    );
    expect(result).toEqual({ updated: 3 });
  });

  it("detects missing attendee fields for required reconfirmation details", async () => {
    const meetBuilder = buildBuilder();
    meetBuilder.first.mockResolvedValue({
      id: "meet-1",
      name: "Meet",
      has_indemnity: true,
    });

    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      id: "attendee-1",
      meet_id: "meet-1",
      name: "Sam",
      email: "sam@example.com",
      phone: "",
      indemnity_accepted: false,
    });

    const metaValuesBuilder = buildBuilder();
    metaValuesBuilder.select.mockResolvedValue([]);

    const metaDefinitionsBuilder = buildBuilder();
    metaDefinitionsBuilder.select.mockResolvedValue([
      {
        id: "meta-1",
        field_key: "fitness",
        label: "Fitness",
        field_type: "text",
        required: true,
        position: 1,
        config: null,
      },
    ]);

    const client: any = (table: string) => {
      if (table === "meets as m") return meetBuilder;
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_meta_values as mv") return metaValuesBuilder;
      if (table === "meet_meta_definitions") return metaDefinitionsBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.attendeeHasMissingFields("meet-1", "attendee-1"),
    ).resolves.toBe(true);
  });

  it("does not require electronic acceptance when a meet has a PDF indemnity", async () => {
    const service = new MeetsService(
      { getClient: jest.fn() } as unknown as DatabaseService,
      {} as ObjectStorageService,
    );
    jest.spyOn(service, "findOne").mockResolvedValue({
      id: "meet-1",
      hasIndemnity: true,
      hasPdfIndemnityTemplate: true,
      metaDefinitions: [],
    } as any);
    jest.spyOn(service, "findAttendeeForEdit").mockResolvedValue({
      attendee: {
        id: "attendee-1",
        name: "Sam",
        email: "sam@example.com",
        phone: "+27123456789",
        indemnityAccepted: false,
        metaValues: [],
      },
    } as any);

    await expect(
      service.attendeeHasMissingFields("meet-1", "attendee-1"),
    ).resolves.toBe(false);
  });

  it("skips exact email-name duplicates and returns email conflicts with different names", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.select.mockResolvedValue([
      {
        id: "attendee-existing-1",
        name: "Existing Person",
        email: "existing@example.com",
        phone: "+27110000000",
        is_minor: false,
      },
    ]);
    attendeeBuilder.first.mockResolvedValue({ max: 4 });
    attendeeBuilder.insert.mockResolvedValue([{ id: "attendee-new-1" }]);

    const metaValuesBuilder = buildBuilder();

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_meta_values") return metaValuesBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.addInvitedAttendees("meet-1", [
        {
          rowNumber: 2,
          name: "Existing Person",
          email: "EXISTING@example.com",
          phone: "+27110000000",
        },
        {
          rowNumber: 3,
          name: "New Person",
          email: "new@example.com",
          phone: "+27220000000",
          org1Value: "Trail Crew",
          org2Value: "Team Red",
        },
        {
          rowNumber: 4,
          name: "Different Person",
          email: "EXISTING@example.com",
          phone: "+27330000000",
          org1Value: "Trail Crew",
        },
        {
          rowNumber: 5,
          name: "Manual Person",
          email: "manual@example.com",
          phone: "+27440000000",
          status: "confirmed",
        },
      ]),
    ).resolves.toEqual({
      created: 2,
      skipped: 1,
      conflicts: [
        {
          rowNumber: 4,
          email: "EXISTING@example.com",
          uploadedName: "Different Person",
          conflictingNames: ["Existing Person"],
          existingAttendeeId: "attendee-existing-1",
          attendee: {
            rowNumber: 4,
            name: "Different Person",
            email: "EXISTING@example.com",
            phone: "+27330000000",
            org1Value: "Trail Crew",
            metaValues: undefined,
          },
        },
      ],
    });

    expect(attendeeBuilder.insert).toHaveBeenCalledTimes(2);
    expect(attendeeBuilder.insert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        meet_id: "meet-1",
        name: "New Person",
        email: "new@example.com",
        phone: "+27220000000",
        org1_value: "Trail Crew",
        org2_value: "Team Red",
        status: "invited",
        signup_method: "I",
        sequence: 5,
      }),
      ["id"],
    );
    expect(attendeeBuilder.insert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        name: "Manual Person",
        status: "confirmed",
        signup_method: "M",
        sequence: 6,
      }),
      ["id"],
    );
    expect(metaValuesBuilder.insert).not.toHaveBeenCalled();
  });

  it("resolves uploaded attendee conflicts by replacing or adding a minor", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first
      .mockResolvedValueOnce({ max: 7 })
      .mockResolvedValueOnce({
        id: "attendee-existing-1",
        name: "Existing Person",
        status: "invited",
        signup_method: "I",
      })
      .mockResolvedValueOnce({
        id: "attendee-existing-2",
        name: "Alex Adult",
        status: "invited",
      });
    attendeeBuilder.insert.mockResolvedValue([{ id: "attendee-new-minor" }]);
    attendeeBuilder.update.mockResolvedValue([{ id: "attendee-existing-1" }]);

    const metaValuesBuilder = buildBuilder();
    metaValuesBuilder.insert.mockResolvedValue(undefined);
    metaValuesBuilder.del.mockResolvedValue(undefined);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_meta_values") return metaValuesBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.resolveInvitedAttendeeUploadConflicts("meet-1", [
        {
          action: "replace",
          existingAttendeeId: "attendee-existing-1",
          attendee: {
            name: "Updated Person",
            email: "updated@example.com",
            phone: "+27111111111",
            org1Value: "Trail Crew",
            status: "confirmed",
            metaValues: [{ definitionId: "meta-1", value: "Strong" }],
          },
        },
        {
          action: "add_as_minor",
          existingAttendeeId: "attendee-existing-2",
          attendee: {
            name: "Alex Child",
            email: "alex@example.com",
            phone: "+27222222222",
            org2Value: "Team Red",
            status: "checked-in",
            metaValues: [{ definitionId: "meta-2", value: "Vegetarian" }],
          },
        },
      ]),
    ).resolves.toEqual({
      replaced: 1,
      addedAsMinor: 1,
      ignored: 0,
    });

    expect(attendeeBuilder.update).toHaveBeenCalledWith({
      name: "Updated Person",
      phone: "+27111111111",
      org1_value: "Trail Crew",
      email: "updated@example.com",
      is_minor: false,
      guardian_name: null,
      status: "confirmed",
      updated_at: expect.any(String),
    });
    expect(attendeeBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        meet_id: "meet-1",
        name: "Alex Child",
        email: "alex@example.com",
        phone: "+27222222222",
        org2_value: "Team Red",
        status: "checked-in",
        signup_method: "M",
        sequence: 8,
        is_minor: true,
        guardian_name: "Alex Adult",
      }),
      ["id"],
    );
    expect(metaValuesBuilder.del).toHaveBeenCalled();
    expect(metaValuesBuilder.insert).toHaveBeenNthCalledWith(1, [
      {
        meet_id: "meet-1",
        attendee_id: "attendee-existing-1",
        meta_definition_id: "meta-1",
        value: "Strong",
      },
    ]);
    expect(metaValuesBuilder.insert).toHaveBeenNthCalledWith(2, [
      {
        meet_id: "meet-1",
        attendee_id: "attendee-new-minor",
        meta_definition_id: "meta-2",
        value: "Vegetarian",
      },
    ]);
  });

  it("matches attendees by name and sorts unchecked matches before checked-in ones", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.select.mockResolvedValue([
      {
        id: "attendee-checked",
        meet_id: "meet-1",
        name: "Sam Trail",
        email: null,
        phone: null,
        status: "checked-in",
      },
      {
        id: "attendee-confirmed",
        meet_id: "meet-1",
        name: "Sam Trail",
        email: null,
        phone: null,
        status: "confirmed",
      },
    ]);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const result = await service.findAttendeeByContact(
      "meet-1",
      undefined,
      undefined,
      "Sam Trail",
      { includeInvited: false },
    );

    expect(result.attendee?.id).toBe("attendee-confirmed");
    expect(result.attendees?.map((attendee) => attendee.id)).toEqual([
      "attendee-confirmed",
      "attendee-checked",
    ]);
  });

  it("preserves existing meet meta definition ids when editing questions", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.first.mockResolvedValue({ id: "meet-1", checkin_pin: null });
    meetsBuilder.update.mockResolvedValue([{ id: "meet-1" }]);

    const metaDefinitionsBuilder = buildBuilder();
    metaDefinitionsBuilder.select.mockResolvedValue([
      {
        id: "meta-1",
        field_key: "fitness",
        category: "M",
        pdf_form_field_id: "Fitness level",
      },
      { id: "meta-2", field_key: "dietary" },
    ]);
    metaDefinitionsBuilder.update.mockResolvedValue([]);
    metaDefinitionsBuilder.insert.mockResolvedValue([]);
    metaDefinitionsBuilder.del.mockResolvedValue(1);

    const client: any = (table: string) => {
      if (table === "meets") return meetsBuilder;
      if (table === "meet_meta_definitions") return metaDefinitionsBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));
    client.raw = jest.fn(() => "raw");
    client.fn = { now: jest.fn(() => "now") };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await service.update("meet-1", {
      metaDefinitions: [
        {
          id: "meta-1",
          fieldKey: "fitness",
          label: "How would you rate your fitness?",
          fieldType: "text",
          category: "T",
          required: true,
        },
        {
          fieldKey: "pace",
          label: "Pace",
          fieldType: "select",
          required: false,
          config: { options: ["Slow", "Fast"] },
        },
        {
          fieldKey: "instructions",
          label: "Bring a hat and water.",
          fieldType: "static-text",
          required: true,
          config: { includeInReports: true },
        },
      ],
    } as any);

    expect(metaDefinitionsBuilder.whereIn).toHaveBeenCalledWith("id", [
      "meta-2",
    ]);
    expect(metaDefinitionsBuilder.del).toHaveBeenCalled();
    expect(metaDefinitionsBuilder.update).toHaveBeenNthCalledWith(1, {
      field_key: "tmp_sync_meta-1",
      updated_at: "now",
    });
    expect(metaDefinitionsBuilder.update).toHaveBeenNthCalledWith(2, {
      field_key: "fitness",
      label: "How would you rate your fitness?",
      field_type: "text",
      required: true,
      category: "T",
      pdf_form_field_id: "Fitness level",
      position: 0,
      config: {},
      updated_at: "now",
    });
    expect(metaDefinitionsBuilder.insert).toHaveBeenCalledWith([
      expect.objectContaining({
        meet_id: "meet-1",
        field_key: "pace",
        label: "Pace",
        field_type: "select",
        required: false,
        category: "N",
        position: 1,
        config: { options: ["Slow", "Fast"] },
      }),
      expect.objectContaining({
        meet_id: "meet-1",
        field_key: "instructions",
        field_type: "static-text",
        required: false,
        position: 2,
        config: { includeInReports: false },
      }),
    ]);
  });

  it("returns a user-friendly error when removing a question that already has answers", async () => {
    const meetsBuilder = buildBuilder();
    meetsBuilder.first.mockResolvedValue({ id: "meet-1", checkin_pin: null });
    meetsBuilder.update.mockResolvedValue([{ id: "meet-1" }]);

    const metaDefinitionsBuilder = buildBuilder();
    metaDefinitionsBuilder.select.mockResolvedValue([
      { id: "meta-1", field_key: "fitness" },
      { id: "meta-2", field_key: "dietary" },
    ]);

    const metaValuesBuilder = buildBuilder();
    metaValuesBuilder.first.mockResolvedValue({
      meta_definition_id: "meta-2",
    });

    const client: any = (table: string) => {
      if (table === "meets") return meetsBuilder;
      if (table === "meet_meta_definitions") return metaDefinitionsBuilder;
      if (table === "meet_meta_values") return metaValuesBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));
    client.raw = jest.fn(() => "raw");
    client.fn = { now: jest.fn(() => "now") };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.update("meet-1", {
        metaDefinitions: [
          {
            id: "meta-1",
            fieldKey: "fitness",
            label: "Fitness",
            fieldType: "text",
            required: true,
          },
        ],
      } as any),
    ).rejects.toThrow(
      new BadRequestException(
        "You cannot remove a meet question that already has attendee answers.",
      ),
    );

    expect(metaValuesBuilder.whereIn).toHaveBeenCalledWith(
      "meta_definition_id",
      ["meta-2"],
    );
    expect(metaDefinitionsBuilder.del).not.toHaveBeenCalled();
  });

  it("lists meet images with the primary image first", async () => {
    const imageBuilder = buildBuilder();
    imageBuilder.select.mockResolvedValue([
      {
        id: "image-1",
        meet_id: "meet-1",
        url: "https://cdn.example.com/primary.jpg",
        is_primary: true,
        aspect: "W",
        content_type: "image/jpeg",
        size_bytes: 123,
      },
      {
        id: "image-2",
        meet_id: "meet-1",
        url: "https://cdn.example.com/secondary.jpg",
        is_primary: false,
        aspect: "O",
        content_type: "image/jpeg",
        size_bytes: 456,
      },
    ]);

    const client: any = (table: string) => {
      if (table === "meet_images") return imageBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(service.listImages("meet-1")).resolves.toEqual({
      images: [
        expect.objectContaining({
          id: "image-1",
          meetId: "meet-1",
          isPrimary: true,
          aspect: "W",
        }),
        expect.objectContaining({
          id: "image-2",
          meetId: "meet-1",
          isPrimary: false,
          aspect: "O",
        }),
      ],
    });
  });

  it("promotes a meet image to primary", async () => {
    const imageBuilder = buildBuilder();
    imageBuilder.first.mockResolvedValue({
      id: "image-2",
      meet_id: "meet-1",
      is_primary: false,
      aspect: "O",
      url: "https://cdn.example.com/secondary.jpg",
    });
    imageBuilder.update.mockResolvedValueOnce(1).mockResolvedValueOnce([
      {
        id: "image-2",
        meet_id: "meet-1",
        is_primary: true,
        aspect: "O",
        url: "https://cdn.example.com/secondary.jpg",
      },
    ]);

    const client: any = (table: string) => {
      if (table === "meet_images") return imageBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.updateImage("meet-1", "image-2", { isPrimary: true }),
    ).resolves.toEqual({
      image: expect.objectContaining({
        id: "image-2",
        meetId: "meet-1",
        isPrimary: true,
        aspect: "O",
      }),
    });

    expect(imageBuilder.update).toHaveBeenNthCalledWith(1, {
      is_primary: false,
    });
    expect(imageBuilder.update).toHaveBeenNthCalledWith(
      2,
      { is_primary: true },
      ["*"],
    );
  });

  it("deletes a meet image and promotes a replacement when needed", async () => {
    const imageBuilder = buildBuilder();
    imageBuilder.first
      .mockResolvedValueOnce({
        id: "image-1",
        meet_id: "meet-1",
        is_primary: true,
        object_key: "meets/meet-1/primary.jpg",
      })
      .mockResolvedValueOnce({
        id: "image-2",
      });
    imageBuilder.del.mockResolvedValue(1);

    const client: any = (table: string) => {
      if (table === "meet_images") return imageBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {
      remove: jest.fn().mockResolvedValue(undefined),
    } as unknown as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(service.removeImage("meet-1", "image-1")).resolves.toEqual({
      removed: true,
    });

    expect(imageBuilder.del).toHaveBeenCalled();
    expect(imageBuilder.update).toHaveBeenCalledWith({ is_primary: true });
    expect(objectStorage.remove as jest.Mock).toHaveBeenCalledWith(
      "meets/meet-1/primary.jpg",
    );
  });

  it("detects and stores the uploaded image aspect", async () => {
    const imageBuilder = buildBuilder();
    imageBuilder.first.mockResolvedValue({ id: "image-existing" });
    imageBuilder.insert.mockResolvedValue([
      {
        id: "image-3",
        meet_id: "meet-1",
        url: "https://cdn.example.com/uploaded.png",
        is_primary: false,
        aspect: "P",
      },
    ]);

    const client: any = (table: string) => {
      if (table === "meet_images") return imageBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (cb: any) => cb(client));

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {
      upload: jest.fn().mockResolvedValue({
        objectKey: "meets/meet-1/uploaded.png",
        url: "https://cdn.example.com/uploaded.png",
      }),
    } as unknown as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const portraitPng = Buffer.from(
      "89504e470d0a1a0a0000000d494844520000012c00000258080600000072b60d240000000049454e44ae426082",
      "hex",
    );

    await expect(
      service.addImage(
        "meet-1",
        {
          mimetype: "image/png",
          size: portraitPng.length,
          buffer: portraitPng,
        },
        { isPrimary: false },
      ),
    ).resolves.toEqual({
      image: expect.objectContaining({
        id: "image-3",
        meetId: "meet-1",
        aspect: "P",
      }),
    });

    expect(imageBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        meet_id: "meet-1",
        aspect: "P",
      }),
      ["*"],
    );
  });

  it("creates a wall item with a photo upload and detected aspect", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first.mockResolvedValue({
      id: "wall-1",
      meet_id: "meet-1",
      created_by: "user-1",
      attendee_id: "attendee-1",
      attendee_name: "Alice",
      comment: "Great day out",
      stars: 5,
      url: "https://cdn.example.com/wall.png",
      object_key: "wall/meet-1/item.png",
      content_type: "image/png",
      size_bytes: 1234,
      aspect: "P",
      favourite: 0,
    });
    wallItemBuilder.insert.mockResolvedValue([
      {
        id: "wall-1",
        meet_id: "meet-1",
        created_by: "user-1",
        attendee_id: "attendee-1",
        attendee_name: "Alice",
        comment: "Great day out",
        stars: 5,
        url: "https://cdn.example.com/wall.png",
        object_key: "wall/meet-1/item.png",
        content_type: "image/png",
        size_bytes: 1234,
        aspect: "P",
        favourite: 0,
      },
    ]);

    const client: any = (table: string) => {
      if (table === "wall_item" || table === "wall_item as wi") {
        return wallItemBuilder;
      }
      if (table === "wall_item_likes") {
        const likesBuilder = buildBuilder();
        likesBuilder.select.mockResolvedValue([]);
        return likesBuilder;
      }
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {
      upload: jest.fn().mockResolvedValue({
        objectKey: "wall/meet-1/item.png",
        url: "https://cdn.example.com/wall.png",
      }),
    } as unknown as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    const portraitPng = Buffer.from(
      "89504e470d0a1a0a0000000d494844520000012c00000258080600000072b60d240000000049454e44ae426082",
      "hex",
    );

    await expect(
      service.createWallItem(
        "meet-1",
        { comment: "Great day out", stars: 5 },
        {
          originalname: "item.png",
          mimetype: "image/png",
          size: portraitPng.length,
          buffer: portraitPng,
        },
        {
          userId: "user-1",
          attendeeId: "attendee-1",
        },
      ),
    ).resolves.toEqual({
      wallItem: expect.objectContaining({
        id: "wall-1",
        meetId: "meet-1",
        createdBy: "user-1",
        attendeeId: "attendee-1",
        authorName: "Alice",
        stars: 5,
        aspect: "P",
        likesCount: 0,
        dislikesCount: 0,
        heartsCount: 0,
        likedByMe: false,
      }),
    });

    expect(objectStorage.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^wall\/meet-1\//),
      portraitPng,
      "image/png",
    );
    expect(wallItemBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        meet_id: "meet-1",
        created_by: "user-1",
        attendee_id: "attendee-1",
        comment: "Great day out",
        stars: 5,
        aspect: "P",
      }),
      ["*"],
    );
  });

  it("lists wall items with separate reaction counts and reaction state", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.select.mockResolvedValue([
      {
        id: "wall-1",
        meet_id: "meet-1",
        comment: "Nice route",
        favourite: 2,
        attendee_name: "Alice",
        created_at: "2026-04-29T08:00:00.000Z",
      },
      {
        id: "wall-2",
        meet_id: "meet-1",
        stars: 4,
        favourite: 0,
        author_first_name: "Bob",
        author_last_name: "Stone",
        created_at: "2026-04-29T07:00:00.000Z",
      },
    ]);

    const likesBuilder = buildBuilder();
    likesBuilder.select.mockResolvedValue([
      { wall_item_id: "wall-1", user_id: "user-1", reaction: "like" },
      { wall_item_id: "wall-1", user_id: "user-2", reaction: "like" },
      { wall_item_id: "wall-1", user_id: "user-4", reaction: "dislike" },
      { wall_item_id: "wall-1", user_id: "user-5", reaction: "heart" },
      { wall_item_id: "wall-2", user_id: "user-3", reaction: "dislike" },
    ]);

    const client: any = (table: string) => {
      if (table === "wall_item as wi") return wallItemBuilder;
      if (table === "wall_item_likes") return likesBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.listWallItems("meet-1", { userId: "user-1" }),
    ).resolves.toEqual({
      wallItems: [
        expect.objectContaining({
          id: "wall-1",
          attendeeId: null,
          authorName: "Alice",
          likesCount: 2,
          dislikesCount: 1,
          heartsCount: 1,
          likedByMe: true,
          myReaction: "like",
          favourite: 2,
        }),
        expect.objectContaining({
          id: "wall-2",
          authorName: "Bob Stone",
          likesCount: 0,
          dislikesCount: 1,
          heartsCount: 0,
          likedByMe: false,
          stars: 4,
        }),
      ],
    });
  });

  it("only returns attendeeId on wall items that belong to the current actor", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.select.mockResolvedValue([
      {
        id: "wall-1",
        meet_id: "meet-1",
        attendee_id: "attendee-1",
        attendee_name: "Alice",
        favourite: 0,
        created_at: "2026-04-29T08:00:00.000Z",
      },
      {
        id: "wall-2",
        meet_id: "meet-1",
        attendee_id: "attendee-2",
        attendee_name: "Bob",
        favourite: 0,
        created_at: "2026-04-29T07:00:00.000Z",
      },
    ]);

    const likesBuilder = buildBuilder();
    likesBuilder.select.mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "wall_item as wi") return wallItemBuilder;
      if (table === "wall_item_likes") return likesBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.listWallItems("meet-1", { attendeeId: "attendee-1" }),
    ).resolves.toEqual({
      wallItems: [
        expect.objectContaining({
          id: "wall-1",
          attendeeId: "attendee-1",
        }),
        expect.objectContaining({
          id: "wall-2",
          attendeeId: null,
        }),
      ],
    });
  });

  it("reorders meet wall favourites and resets previous favourite ranks", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.pluck.mockResolvedValue(["wall-2", "wall-1"]);

    const transactionBuilder = buildBuilder();
    transactionBuilder.update.mockResolvedValue(1);

    const transactionClient: any = (table: string) => {
      if (table === "wall_item") return transactionBuilder;
      return buildBuilder();
    };

    const client: any = (table: string) => {
      if (table === "wall_item") return wallItemBuilder;
      return buildBuilder();
    };
    client.transaction = jest.fn(async (callback: any) =>
      callback(transactionClient),
    );

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);
    const listWallItemsSpy = jest
      .spyOn(service, "listWallItems")
      .mockResolvedValue({
        wallItems: [
          { id: "wall-2", favourite: 2 } as any,
          { id: "wall-1", favourite: 1 } as any,
          { id: "wall-3", favourite: 0 } as any,
        ],
      });

    await expect(
      service.orderWallItemFavourites("meet-1", ["wall-2", "wall-1"]),
    ).resolves.toEqual({
      wallItems: [
        { id: "wall-2", favourite: 2 },
        { id: "wall-1", favourite: 1 },
      ],
    });

    expect(transactionBuilder.update).toHaveBeenNthCalledWith(1, {
      favourite: 0,
    });
    expect(transactionBuilder.update).toHaveBeenNthCalledWith(2, {
      favourite: 2,
    });
    expect(transactionBuilder.update).toHaveBeenNthCalledWith(3, {
      favourite: 1,
    });
    expect(listWallItemsSpy).toHaveBeenCalledWith("meet-1");
  });

  it("updates a wall item comment for the original author", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first
      .mockResolvedValueOnce({
        id: "wall-1",
        meet_id: "meet-1",
        created_by: "user-1",
        attendee_id: "attendee-1",
        comment: "Original comment",
      })
      .mockResolvedValueOnce({
        id: "wall-1",
        meet_id: "meet-1",
        created_by: "user-1",
        attendee_id: "attendee-1",
        attendee_name: "Alice",
        comment: "Updated comment",
        favourite: 0,
      });

    const likesBuilder = buildBuilder();
    likesBuilder.select.mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "wall_item" || table === "wall_item as wi") {
        return wallItemBuilder;
      }
      if (table === "wall_item_likes") {
        return likesBuilder;
      }
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.updateWallItemComment("meet-1", "wall-1", "  Updated comment  ", {
        userId: "user-1",
        attendeeId: "attendee-1",
      }),
    ).resolves.toEqual({
      wallItem: expect.objectContaining({
        id: "wall-1",
        comment: "Updated comment",
      }),
    });

    expect(wallItemBuilder.update).toHaveBeenCalledWith({
      comment: "Updated comment",
    });
  });

  it("rejects wall item comment editing for non-authors", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first.mockResolvedValue({
      id: "wall-1",
      meet_id: "meet-1",
      created_by: "user-1",
      attendee_id: "attendee-1",
      comment: "Original comment",
    });

    const client: any = (table: string) => {
      if (table === "wall_item") {
        return wallItemBuilder;
      }
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.updateWallItemComment("meet-1", "wall-1", "Updated comment", {
        userId: "user-2",
      }),
    ).rejects.toThrow("You do not have permission to edit this wall item");
  });

  it("removes a wall item for the original author", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first.mockResolvedValue({
      id: "wall-1",
      meet_id: "meet-1",
      created_by: "user-1",
      attendee_id: "attendee-1",
    });
    wallItemBuilder.del.mockResolvedValue(1);

    const client: any = (table: string) => {
      if (table === "wall_item") {
        return wallItemBuilder;
      }
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.removeWallItem("meet-1", "wall-1", { userId: "user-1" }),
    ).resolves.toEqual({
      deleted: true,
    });
  });

  it("rejects wall item deletion for non-authors", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first.mockResolvedValue({
      id: "wall-1",
      meet_id: "meet-1",
      created_by: "user-1",
      attendee_id: "attendee-1",
    });

    const client: any = (table: string) => {
      if (table === "wall_item") {
        return wallItemBuilder;
      }
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.removeWallItem("meet-1", "wall-1", { userId: "user-2" }),
    ).rejects.toThrow("You do not have permission to remove this wall item");
  });

  it("updates a wall item reaction idempotently and returns the updated reaction", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first
      .mockResolvedValueOnce({
        id: "wall-1",
        meet_id: "meet-1",
        comment: "Solid hike",
        favourite: 0,
        author_first_name: "Sam",
        author_last_name: "Trail",
      })
      .mockResolvedValueOnce({
        id: "wall-1",
        meet_id: "meet-1",
        comment: "Solid hike",
        favourite: 0,
        author_first_name: "Sam",
        author_last_name: "Trail",
      });

    const likesBuilder = buildBuilder();
    likesBuilder.select.mockResolvedValue([
      { wall_item_id: "wall-1", user_id: "user-1", reaction: "heart" },
      { wall_item_id: "wall-1", user_id: "user-2", reaction: "like" },
    ]);
    likesBuilder.first.mockResolvedValue({ id: "like-1" });

    const client: any = (table: string) => {
      if (table === "wall_item" || table === "wall_item as wi") {
        return wallItemBuilder;
      }
      if (table === "wall_item_likes") return likesBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.updateWallItemReaction(
        "meet-1",
        "wall-1",
        { userId: "user-1" },
        "heart",
      ),
    ).resolves.toEqual({
      wallItem: expect.objectContaining({
        id: "wall-1",
        authorName: "Sam Trail",
        likesCount: 1,
        dislikesCount: 0,
        heartsCount: 1,
        likedByMe: false,
        myReaction: "heart",
      }),
    });

    expect(likesBuilder.update).toHaveBeenCalledWith({ reaction: "heart" });
  });

  it("creates attendee-based reactions and returns attendee reaction state", async () => {
    const wallItemBuilder = buildBuilder();
    wallItemBuilder.first
      .mockResolvedValueOnce({
        id: "wall-1",
        meet_id: "meet-1",
        comment: "Solid hike",
        favourite: 0,
        author_first_name: "Sam",
        author_last_name: "Trail",
      })
      .mockResolvedValueOnce({
        id: "wall-1",
        meet_id: "meet-1",
        comment: "Solid hike",
        favourite: 0,
        author_first_name: "Sam",
        author_last_name: "Trail",
      });

    const likesBuilder = buildBuilder();
    likesBuilder.first.mockResolvedValue(undefined);
    likesBuilder.insert.mockResolvedValue([{ id: "like-1" }]);
    likesBuilder.select.mockResolvedValue([
      {
        wall_item_id: "wall-1",
        attendee_id: "attendee-1",
        reaction: "dislike",
      },
      { wall_item_id: "wall-1", user_id: "user-2", reaction: "like" },
    ]);

    const client: any = (table: string) => {
      if (table === "wall_item" || table === "wall_item as wi") {
        return wallItemBuilder;
      }
      if (table === "wall_item_likes") return likesBuilder;
      return buildBuilder();
    };

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.updateWallItemReaction(
        "meet-1",
        "wall-1",
        { attendeeId: "attendee-1" },
        "dislike",
      ),
    ).resolves.toEqual({
      wallItem: expect.objectContaining({
        id: "wall-1",
        likesCount: 1,
        dislikesCount: 1,
        likedByMe: false,
        myReaction: "dislike",
      }),
    });

    expect(likesBuilder.insert).toHaveBeenCalledWith(
      {
        wall_item_id: "wall-1",
        user_id: null,
        attendee_id: "attendee-1",
        reaction: "dislike",
      },
      ["id"],
    );
  });

  it("returns attendee history by matching email across other meets", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      email: "alex@example.com",
      organization_id: "org-1",
    });

    const historyBuilder = buildBuilder();
    historyBuilder.select.mockResolvedValue([
      {
        meet_id: "meet-2",
        checkin_completed: true,
        start_time: "2026-03-20T08:00:00.000Z",
        name: "Cliff Walk",
        status: "confirmed",
      },
      {
        meet_id: "meet-3",
        checkin_completed: false,
        start_time: "2026-02-01T09:00:00.000Z",
        name: "Trail Run",
        status: "confirmed",
      },
    ]);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendees as ma") return historyBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.listAttendeeHistory("meet-1", "attendee-1"),
    ).resolves.toEqual([
      {
        meetId: "meet-2",
        date: "2026-03-20T08:00:00.000Z",
        meetName: "Cliff Walk",
        attendeeStatus: "no-show",
      },
      {
        meetId: "meet-3",
        date: "2026-02-01T09:00:00.000Z",
        meetName: "Trail Run",
        attendeeStatus: "confirmed",
      },
    ]);

    expect(historyBuilder.andWhere).toHaveBeenCalledWith(
      "m.organization_id",
      "org-1",
    );
    expect(historyBuilder.andWhere).toHaveBeenCalledWith("ma.is_minor", false);
  });

  it("returns empty attendee history when the attendee has no email address", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      email: null,
      organization_id: "org-1",
    });

    const historyBuilder = buildBuilder();

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendees as ma") return historyBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.listAttendeeHistory("meet-1", "attendee-1"),
    ).resolves.toEqual([]);

    expect(historyBuilder.select).not.toHaveBeenCalled();
  });

  it("throws when attendee history is requested for a missing attendee", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue(undefined);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await expect(
      service.listAttendeeHistory("meet-1", "missing-attendee"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("excludes the current attendee row when listing attendee history", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      email: "alex@example.com",
      organization_id: "org-1",
    });

    const historyBuilder = buildBuilder();
    historyBuilder.select.mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendees as ma") return historyBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await service.listAttendeeHistory("meet-1", "attendee-1");

    expect(historyBuilder.andWhereNot).toHaveBeenCalledWith(
      "ma.id",
      "attendee-1",
    );
  });

  it("does not include attendee history from a different organization", async () => {
    const attendeeBuilder = buildBuilder();
    attendeeBuilder.first.mockResolvedValue({
      email: "alex@example.com",
      organization_id: "org-1",
    });

    const historyBuilder = buildBuilder();
    historyBuilder.select.mockResolvedValue([]);

    const client: any = (table: string) => {
      if (table === "meet_attendees") return attendeeBuilder;
      if (table === "meet_attendees as ma") return historyBuilder;
      return buildBuilder();
    };
    client.raw = jest.fn(() => "raw");

    const db = { getClient: () => client } as unknown as DatabaseService;
    const objectStorage = {} as ObjectStorageService;
    const service = new MeetsService(db, objectStorage);

    await service.listAttendeeHistory("meet-1", "attendee-1");

    expect(historyBuilder.andWhere).toHaveBeenCalledWith(
      "m.organization_id",
      "org-1",
    );
  });
});
