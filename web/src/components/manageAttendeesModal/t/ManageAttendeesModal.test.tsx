import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ManageAttendeesModal } from "../ManageAttendeesModal";
import AttendeeStatusEnum from "../../../types/AttendeeStatusEnum";
import MeetStatusEnum from "../../../types/MeetStatusEnum";

const updateMeetAttendeeAsync = vi.fn();
const createPaymentLinkAsync = vi.fn();
const notifyAttendeeAsync = vi.fn();
const refetch = vi.fn();
const onClose = vi.fn();

let mockAttendees: any[] = [
  {
    id: "a1",
    name: "Alex",
    status: AttendeeStatusEnum.Pending,
    email: "alex@example.com",
  },
];

let mockMeet: any = {
  id: "m1",
  organizerId: "org-1",
  statusId: MeetStatusEnum.Open,
};
let mockOrganization: any = null;

vi.mock("../../../hooks/useFetchOrganization", () => ({
  useFetchOrganization: () => ({ data: mockOrganization }),
}));

vi.mock("../../../hooks/useCreateStitchPaymentLink", () => ({
  useCreateStitchPaymentLink: () => ({ mutateAsync: createPaymentLinkAsync }),
}));

vi.mock("../../../hooks/useFetchMeetAttendees", () => ({
  useFetchMeetAttendees: () => ({
    data: mockAttendees,
    isLoading: false,
    refetch,
  }),
}));

vi.mock("../../../hooks/useFetchMeet", () => ({
  useFetchMeet: () => ({
    data: mockMeet,
  }),
}));

vi.mock("../../../hooks/useUpdateMeetAttendee", () => ({
  useUpdateMeetAttendee: () => ({
    updateMeetAttendeeAsync,
  }),
}));

vi.mock("../../../hooks/useNotifyAttendee", () => ({
  useNotifyAttendee: () => ({
    notifyAttendeeAsync,
    isLoading: false,
  }),
}));

vi.mock("../../../hooks/useFetchAttendeeMessages", () => ({
  useFetchAttendeeMessages: () => ({
    data: [],
    isLoading: false,
    error: null,
  }),
}));

vi.mock("../../../hooks/useFetchAttendeeHistory", () => ({
  useFetchAttendeeHistory: () => ({
    data: [],
    isLoading: false,
    error: null,
  }),
}));

vi.mock("../../../hooks/useAttendeeTags", () => ({
  useAttendeeTags: () => ({
    data: { notes: "", tags: [] },
    isLoading: false,
    isError: false,
  }),
  useMeetAttendeeTags: () => ({ data: { tags: [] }, isError: false }),
  useSaveAttendeeNotesAndTags: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    reset: vi.fn(),
  }),
}));

vi.mock("../MessageModal", () => ({
  MessageModal: ({
    open,
    defaultSubject,
    defaultBody,
    paymentId,
  }: {
    open: boolean;
    defaultSubject?: string;
    defaultBody?: string;
    paymentId?: string;
  }) =>
    open ? (
      <div>
        <span>Message modal</span>
        <span>{defaultSubject}</span>
        <span>{defaultBody}</span>
        <span>{paymentId}</span>
      </div>
    ) : null,
}));

vi.mock("../ConfirmClosedStatusDialog", () => ({
  ConfirmClosedStatusDialog: ({ open }: { open: boolean }) =>
    open ? <div>Confirm dialog</div> : null,
}));

vi.mock("../../../hooks/useNotistack", () => ({
  useNotistack: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

vi.mock("notistack", () => ({
  useSnackbar: () => ({
    enqueueSnackbar: vi.fn(),
  }),
  SnackbarProvider: ({ children }: { children: any }) => children,
}));

vi.mock("../attendeeUploadWorkbook", () => ({
  inspectAttendeeWorkbook: vi.fn(async () => ({
    columns: [
      { columnIndex: 0, header: "Name", previewValues: ["Alex"] },
      {
        columnIndex: 1,
        header: "Email",
        previewValues: ["alex@example.com"],
      },
      { columnIndex: 2, header: "Phone", previewValues: ["+27123456789"] },
    ],
    headerRowIndex: 0,
    workbook: {},
    worksheetName: "Attendees",
  })),
  guessAttendeeColumnAssignments: vi.fn(() => ["name", "email", "phone"]),
  assignmentsMatchRequiredHeaders: vi.fn(() => true),
  hasUnrecognizedAttendeeColumns: vi.fn(() => false),
  createMappedAttendeeWorkbook: vi.fn(),
  attendeeColumnLabels: {
    name: "Name",
    email: "Email",
    phone: "Phone",
    status: "Status",
  },
  attendeeColumnRoles: ["name", "email", "phone", "status"],
  requiredAttendeeColumnRoles: ["name", "email"],
}));

describe("ManageAttendeesModal", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  });

  const setMatchMedia = (matches: boolean) => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  };

  beforeEach(() => {
    sessionStorage.clear();
    setMatchMedia(false);
    vi.stubGlobal("fetch", vi.fn());
    (fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          created: 0,
          skipped: 0,
          conflicts: [],
        }),
      ),
    });
    vi.useRealTimers();
    updateMeetAttendeeAsync.mockReset();
    createPaymentLinkAsync.mockReset();
    notifyAttendeeAsync.mockReset();
    refetch.mockReset();
    onClose.mockReset();
    mockOrganization = null;
    mockAttendees = [
      {
        id: "a1",
        name: "Alex",
        status: AttendeeStatusEnum.Pending,
        email: "alex@example.com",
      },
    ];
    mockMeet = {
      id: "m1",
      organizerId: "org-1",
      statusId: MeetStatusEnum.Open,
      name: "River Hike",
      confirmMessage: "Confirmed custom body",
      waitlistMessage: "Waitlisted custom body",
      rejectMessage: "Rejected custom body",
    };
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks for an amount due and accepts without a payment provider", async () => {
    mockMeet.costCents = 5000;
    mockMeet.currencySymbol = "R";
    updateMeetAttendeeAsync.mockResolvedValue({});
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    const list = await screen.findByRole("list");
    const listItem = within(list).getByRole("button", { name: /Alex/i });
    fireEvent.click(listItem);
    expect(screen.getByText("Payment:")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("Accept"));

    expect(
      screen.getByRole("dialog", { name: "Confirm amount due" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Please confirm the amount the attendee should pay in full (including any guests, wildcard discounts and children).",
      ),
    ).toBeInTheDocument();
    expect(updateMeetAttendeeAsync).not.toHaveBeenCalled();
    expect(
      screen.getByRole("spinbutton", { name: "Amount due (R)" }),
    ).toHaveValue(50);
    fireEvent.click(screen.getByRole("button", { name: "Accept attendee" }));

    await waitFor(() => {
      expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
        meetId: "m1",
        attendeeId: "a1",
        status: AttendeeStatusEnum.Confirmed,
        amountDueCents: 5000,
      });
    });
    expect(createPaymentLinkAsync).not.toHaveBeenCalled();
  });

  it.each([
    {
      button: "PAID DEP",
      paidDepositAt: undefined,
      amountPaidCents: 0,
      expectedPaidCents: 5000,
    },
    {
      button: "PAID FULL",
      paidDepositAt: "2026-12-01T10:00:00Z",
      amountPaidCents: 5000,
      expectedPaidCents: 10000,
    },
  ])(
    "records the $button action as a manual amount change",
    async (scenario) => {
      mockMeet.costCents = 10000;
      mockMeet.depositCents = 5000;
      mockAttendees = [
        {
          id: "a1",
          name: "Alex",
          status: AttendeeStatusEnum.Confirmed,
          email: "alex@example.com",
          amountDueCents: 10000,
          amountPaidCents: scenario.amountPaidCents,
          paidDepositAt: scenario.paidDepositAt,
        },
      ];
      updateMeetAttendeeAsync.mockResolvedValue({});
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ManageAttendeesModal
            open
            onClose={onClose}
            meetId="m1"
            isOrganizer
            canManageMeet
          />
        </QueryClientProvider>,
      );

      fireEvent.click(
        within(await screen.findByRole("list")).getByRole("button", {
          name: /Alex/i,
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: scenario.button }));

      await waitFor(() => {
        expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
          meetId: "m1",
          attendeeId: "a1",
          amountDueCents: 10000,
          amountPaidCents: scenario.expectedPaidCents,
        });
      });
    },
  );

  it("uses the meet cost for later acceptances in the same session when the prompt is skipped", async () => {
    mockMeet.costCents = 5000;
    mockAttendees = [
      ...mockAttendees,
      {
        id: "a2",
        name: "Sam",
        status: AttendeeStatusEnum.Pending,
        email: "sam@example.com",
      },
    ];
    updateMeetAttendeeAsync.mockResolvedValue({});
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    const list = await screen.findByRole("list");
    fireEvent.click(within(list).getByRole("button", { name: /Alex/i }));
    fireEvent.click(await screen.findByText("Accept"));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Amount due" }), {
      target: { value: "25.00" },
    });
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Do not prompt again" }),
    );
    expect(
      screen.getByText(
        "Future acceptances for this meet will use the meet cost during this browser session. Costs can be edited later if necessary.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept attendee" }));
    await waitFor(() => {
      expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
        meetId: "m1",
        attendeeId: "a1",
        status: AttendeeStatusEnum.Confirmed,
        amountDueCents: 2500,
      });
    });

    fireEvent.click(await within(list).findByRole("button", { name: /Sam/i }));
    fireEvent.click(await screen.findByText("Accept"));
    expect(
      screen.queryByRole("dialog", { name: "Confirm amount due" }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
        meetId: "m1",
        attendeeId: "a2",
        status: AttendeeStatusEnum.Confirmed,
        amountDueCents: 5000,
      });
    });
  });

  it("accepts a Stitch attendee without creating a payment link", async () => {
    mockMeet.organizationId = "org-1";
    mockMeet.costCents = 5000;
    mockOrganization = { paymentProvider: "stitch" };
    updateMeetAttendeeAsync.mockResolvedValue({});
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(
      within(await screen.findByRole("list")).getByRole("button", {
        name: /Alex/i,
      }),
    );
    fireEvent.click(await screen.findByText("Accept"));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Amount due" }), {
      target: { value: "25.50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Accept attendee" }));

    await waitFor(() => {
      expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
        meetId: "m1",
        attendeeId: "a1",
        status: AttendeeStatusEnum.Confirmed,
        amountDueCents: 2550,
      });
    });
    expect(createPaymentLinkAsync).not.toHaveBeenCalled();
  });

  it("opens a payment request draft from PAYMENT LINK beside the badge", async () => {
    mockMeet.name = "Hike";
    mockAttendees = [
      {
        id: "a1",
        name: "Alex",
        email: "alex@example.com",
        status: AttendeeStatusEnum.Confirmed,
        amountDueCents: 5000,
        amountPaidCents: 0,
      },
    ];
    createPaymentLinkAsync.mockResolvedValue({
      paymentId: "bacbd553-0dd4-48b0-8ad5-2e62afef2337",
      link: "https://express.stitch.money/link",
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(
      within(await screen.findByRole("list")).getByRole("button", {
        name: /Alex/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "PAYMENT LINK" }));

    await waitFor(() =>
      expect(createPaymentLinkAsync).toHaveBeenCalledWith({
        meetId: "m1",
        attendeeId: "a1",
      }),
    );
    expect(screen.getByText("Message modal")).toBeInTheDocument();
    expect(screen.getByText("Payment requested for Hike")).toBeInTheDocument();
    expect(
      screen.getByText(
        /\/payments\/stitch\/start\/bacbd553-0dd4-48b0-8ad5-2e62afef2337/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("bacbd553-0dd4-48b0-8ad5-2e62afef2337"),
    ).toBeInTheDocument();
  });

  it.each([
    { costCents: 0, paymentProvider: "stitch" },
    { costCents: undefined, paymentProvider: undefined },
  ])(
    "accepts without an amount prompt when meet cost is $costCents and provider is $paymentProvider",
    async ({ costCents, paymentProvider }) => {
      mockMeet.costCents = costCents;
      mockOrganization = paymentProvider ? { paymentProvider } : null;
      updateMeetAttendeeAsync.mockResolvedValue({});
      const queryClient = new QueryClient();
      render(
        <QueryClientProvider client={queryClient}>
          <ManageAttendeesModal
            open
            onClose={onClose}
            meetId="m1"
            isOrganizer
            canManageMeet
          />
        </QueryClientProvider>,
      );

      fireEvent.click(
        within(await screen.findByRole("list")).getByRole("button", {
          name: /Alex/i,
        }),
      );
      expect(screen.queryByText("Payment:")).not.toBeInTheDocument();
      fireEvent.click(await screen.findByText("Accept"));

      expect(
        screen.queryByRole("dialog", { name: "Confirm amount due" }),
      ).not.toBeInTheDocument();
      await waitFor(() => {
        expect(updateMeetAttendeeAsync).toHaveBeenCalledWith({
          meetId: "m1",
          attendeeId: "a1",
          status: AttendeeStatusEnum.Confirmed,
          amountDueCents: 0,
        });
      });
    },
  );

  it("opens the amount due dialog above the attendee drawer on mobile", async () => {
    setMatchMedia(true);
    mockMeet.organizationId = "org-1";
    mockMeet.costCents = 5000;
    mockOrganization = { paymentProvider: "stitch" };
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(
      within(await screen.findByRole("list")).getByRole("button", {
        name: /Alex/i,
      }),
    );
    fireEvent.click(await screen.findByText("Accept"));

    const amountDialog = screen.getByRole("dialog", {
      name: "Confirm amount due",
    });
    const amountRoot = amountDialog.closest(".MuiDialog-root");
    const drawer = document.querySelector(".MuiDrawer-root");
    expect(amountRoot).not.toBeNull();
    expect(drawer).not.toBeNull();
    expect(Number(getComputedStyle(amountRoot!).zIndex)).toBeGreaterThan(
      Number(getComputedStyle(drawer!).zIndex),
    );
  });

  it("opens the message modal from footer action", () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByText("Send Message to All Attendees"));
    expect(screen.getByText("Message modal")).toBeInTheDocument();
  });

  it("closes the mobile attendee drawer before opening the message modal", async () => {
    setMatchMedia(true);
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Alex/i }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Message Alex/i }),
    );

    expect(screen.queryByText("Message modal")).not.toBeInTheDocument();

    expect(await screen.findByText("Message modal")).toBeInTheDocument();
  });

  it("closes immediately without notify prompt when the user is not the organizer", () => {
    mockAttendees = [
      {
        id: "a1",
        name: "Alex",
        status: AttendeeStatusEnum.Confirmed,
        email: "alex@example.com",
      },
    ];

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal open onClose={onClose} meetId="m1" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByTestId("close-attendees-modal"));

    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText("Notify attendees?")).not.toBeInTheDocument();
  });

  it("closes immediately without notify prompt when the meet is completed", () => {
    mockAttendees = [
      {
        id: "a1",
        name: "Alex",
        status: AttendeeStatusEnum.Confirmed,
        email: "alex@example.com",
      },
    ];
    mockMeet = {
      id: "m1",
      organizerId: "org-1",
      statusId: MeetStatusEnum.Completed,
    };

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByTestId("close-attendees-modal"));

    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText("Notify attendees?")).not.toBeInTheDocument();
  });

  it("groups close notifications by attendee status", async () => {
    mockAttendees = [
      {
        id: "invited-1",
        name: "Invited Person",
        status: AttendeeStatusEnum.Invited,
        email: "invited@example.com",
      },
      {
        id: "confirmed-1",
        name: "Confirmed Person",
        status: AttendeeStatusEnum.Confirmed,
        email: "confirmed@example.com",
      },
      {
        id: "waitlisted-1",
        name: "Waitlisted Person",
        status: AttendeeStatusEnum.Waitlisted,
        email: "waitlisted@example.com",
      },
      {
        id: "rejected-1",
        name: "Rejected Person",
        status: AttendeeStatusEnum.Rejected,
        email: "rejected@example.com",
      },
    ];

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByTestId("close-attendees-modal"));
    fireEvent.click(await screen.findByRole("button", { name: "Notify now" }));

    await waitFor(() => {
      expect(notifyAttendeeAsync).toHaveBeenCalledTimes(4);
    });

    expect(notifyAttendeeAsync).toHaveBeenNthCalledWith(1, {
      meetId: "m1",
      subject: "Invitation: River Hike",
      text: "You have been invited to join this meet. Please open your meet link to confirm or update your attendance.",
      attendeeIds: ["invited-1"],
      sendPaymentRequest: true,
    });
    expect(notifyAttendeeAsync).toHaveBeenNthCalledWith(2, {
      meetId: "m1",
      subject: "Confirmed: River Hike",
      text: "Confirmed custom body",
      attendeeIds: ["confirmed-1"],
      sendPaymentRequest: true,
    });
    expect(notifyAttendeeAsync).toHaveBeenNthCalledWith(3, {
      meetId: "m1",
      subject: "Waitlist: River Hike",
      text: "Waitlisted custom body",
      attendeeIds: ["waitlisted-1"],
      sendPaymentRequest: true,
    });
    expect(notifyAttendeeAsync).toHaveBeenNthCalledWith(4, {
      meetId: "m1",
      subject: "Update: River Hike",
      text: "Rejected custom body",
      attendeeIds: ["rejected-1"],
      sendPaymentRequest: true,
    });
  });

  it("shows the notify dialog for invited attendees who have not been notified", async () => {
    mockAttendees = [
      {
        id: "invited-1",
        name: "Invited Person",
        status: AttendeeStatusEnum.Invited,
        email: "invited@example.com",
      },
    ];

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByTestId("close-attendees-modal"));

    expect(await screen.findByText("Notify attendees?")).toBeInTheDocument();
  });

  it("disables attendee uploads until a non-organizer unlocks the meet", async () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          canManageMeet
        />
      </QueryClientProvider>,
    );

    const uploadButton = screen.getByRole("button", {
      name: "Upload attendees",
    });
    expect(uploadButton).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(screen.getByLabelText("Unlock meet"));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Upload attendees" }),
      ).not.toHaveAttribute("aria-disabled");
    });
  });

  it("shows upload conflicts returned by the attendee upload endpoint", async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          created: 1,
          skipped: 0,
          conflicts: [
            {
              rowNumber: 4,
              email: "alex@example.com",
              uploadedName: "Alex Rider",
              conflictingNames: ["Alex"],
              existingAttendeeId: "a1",
              attendee: {
                rowNumber: 4,
                name: "Alex Rider",
                email: "alex@example.com",
                phone: "+27123456789",
              },
            },
          ],
        }),
      ),
    });
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: vi.fn().mockResolvedValue(
        JSON.stringify({
          replaced: 1,
          addedAsMinor: 0,
          ignored: 0,
        }),
      ),
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    const uploadButton = screen.getByRole("button", {
      name: "Upload attendees",
    });
    const fileInput = uploadButton.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement | null;

    expect(fileInput).not.toBeNull();

    fireEvent.change(fileInput!, {
      target: {
        files: [
          new File(["sheet"], "attendees.xlsx", {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        ],
      },
    });

    expect(
      await screen.findByText("Conflicting attendee rows"),
    ).toBeInTheDocument();
    expect(screen.getByText("Row 4")).toBeInTheDocument();
    expect(screen.getByText("Email: alex@example.com")).toBeInTheDocument();
    expect(screen.getByText("Imported name: Alex Rider")).toBeInTheDocument();
    expect(screen.getByText("Existing name: Alex")).toBeInTheDocument();

    expect(screen.getByRole("combobox", { name: "Action" })).toHaveTextContent(
      "Ignore",
    );

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Action" }));
    fireEvent.click(screen.getByRole("option", { name: "Replace" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply actions" }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    const resolveCall = (fetch as any).mock.calls[1];
    expect(resolveCall[0]).toContain(
      "/api/v1/meets/m1/attendees/upload-conflicts/resolve",
    );
    expect(JSON.parse(resolveCall[1].body)).toEqual({
      resolutions: [
        {
          action: "replace",
          existingAttendeeId: "a1",
          attendee: {
            rowNumber: 4,
            name: "Alex Rider",
            email: "alex@example.com",
            phone: "+27123456789",
          },
        },
      ],
    });

    await waitFor(() => {
      expect(
        screen.queryByText("Conflicting attendee rows"),
      ).not.toBeInTheDocument();
    });
  });

  it("shows an upload error dialog when attendee upload fails", async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: vi
        .fn()
        .mockResolvedValue(
          "Upload failed with 1 invalid row(s). Row 2: name and email are required for each attendee.",
        ),
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ManageAttendeesModal
          open
          onClose={onClose}
          meetId="m1"
          isOrganizer
          canManageMeet
        />
      </QueryClientProvider>,
    );

    const uploadButton = screen.getByRole("button", {
      name: "Upload attendees",
    });
    const fileInput = uploadButton.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement | null;

    expect(fileInput).not.toBeNull();

    fireEvent.change(fileInput!, {
      target: {
        files: [
          new File(["sheet"], "attendees.xlsx", {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        ],
      },
    });

    expect(
      await screen.findByText(
        "The uploaded document could not be imported. Use a valid .xlsx or .xls workbook and ensure each attendee row contains a name and email address.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Unfamiliar column headings can be matched to Name, Email, and Phone before the file is uploaded.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(
        screen.queryByText(
          "The uploaded document could not be imported. Use a valid .xlsx or .xls workbook and ensure each attendee row contains a name and email address.",
        ),
      ).not.toBeInTheDocument();
    });
  });
});
