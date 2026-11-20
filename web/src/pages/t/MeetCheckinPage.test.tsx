import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import MeetCheckinPage from "../MeetCheckinPage";
import AttendeeStatusEnum from "../../types/AttendeeStatusEnum";

let mockMeet: Record<string, any> = { organizerId: "organizer-1" };
let mockUser = { id: "organizer-1" };
let mockAttendees: Array<{
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  status?: string;
}> = [];
let mockCheckinState = {
  checkinAttendeesAsync: vi.fn(),
  queuedStatusByAttendeeId: {},
  failedStatusByAttendeeId: {},
  isOffline: false,
  pendingCount: 0,
  failedCount: 0,
};
const attendeeCheckinItemSpy = vi.fn();
const completeCheckinAsync = vi.fn();
const enableFeatureAsync = vi.fn();
let mockAdminShareCode: string | null = null;

vi.mock("../../hooks/useAdminShareCode", () => ({
  useAdminShareCode: () => ({
    data: { adminShareCode: mockAdminShareCode },
    isLoading: false,
  }),
}));

vi.mock("../../hooks/useEnableMeetCheckinFeature", () => ({
  useEnableMeetCheckinFeature: () => ({
    mutateAsync: enableFeatureAsync,
    isPending: false,
    isError: false,
  }),
}));

vi.mock("../../hooks/useCompleteMeetCheckin", () => ({
  useCompleteMeetCheckin: () => ({
    mutateAsync: completeCheckinAsync,
    isPending: false,
    error: null,
  }),
}));

vi.mock("../../hooks/useFetchMeet", () => ({
  useFetchMeet: () => ({
    data: mockMeet,
  }),
}));

vi.mock("../../hooks/useFetchMeetAttendees", () => ({
  useFetchMeetAttendees: () => ({
    data: mockAttendees,
    isLoading: false,
    isOfflineData: false,
    error: null,
  }),
}));

vi.mock("../../hooks/useCheckinAttendees", () => ({
  useCheckinAttendees: () => mockCheckinState,
}));

vi.mock("../../context/authContext", () => ({
  useAuth: () => ({
    user: mockUser,
  }),
}));

vi.mock("../../components/attendeeCheckin/AttendeeCheckinItem", () => ({
  AttendeeCheckinItem: (props: any) => {
    attendeeCheckinItemSpy(props);
    return (
      <div>
        <button onClick={() => props.onCheckin(props.attendee.id)}>
          {props.attendee.name || props.attendee.id}
        </button>
        <button onClick={() => props.onUndo(props.attendee)}>
          undo {props.attendee.name || props.attendee.id}
        </button>
      </div>
    );
  },
}));

vi.mock("qrcode.react", () => ({
  QRCodeSVG: ({ value }: { value: string }) => (
    <div data-testid="checkin-qr-code" data-value={value} />
  ),
}));

describe("MeetCheckinPage", () => {
  const setMobileMatchMedia = (matches: boolean) => {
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
    mockMeet = { organizerId: "organizer-1" };
    mockUser = { id: "organizer-1" };
    mockAttendees = [];
    mockCheckinState = {
      checkinAttendeesAsync: vi.fn().mockResolvedValue(undefined),
      queuedStatusByAttendeeId: {},
      failedStatusByAttendeeId: {},
      isOffline: false,
      pendingCount: 0,
      failedCount: 0,
    };
    attendeeCheckinItemSpy.mockClear();
    completeCheckinAsync.mockReset().mockResolvedValue(undefined);
    enableFeatureAsync.mockReset().mockResolvedValue(undefined);
    mockAdminShareCode = null;
    setMobileMatchMedia(false);
  });

  it("returns to the dashboard when closing in tests", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
          <Route path="/" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByLabelText("Close check-in"));

    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
  });

  it("returns to the launching route when returnTo state is provided", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/meet/meet-1/checkin",
            state: { returnTo: "/plan" },
          },
        ]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
          <Route path="/plan" element={<div>List Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByLabelText("Close check-in"));

    expect(await screen.findByText("List Page")).toBeInTheDocument();
  });

  it("returns to the launching route when returnTo is provided in the url", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin?returnTo=%2Fplan%3Fview%3Dlist"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
          <Route path="/plan" element={<div>List Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByLabelText("Close check-in"));

    expect(await screen.findByText("List Page")).toBeInTheDocument();
  });

  it("returns to the dashboard when finishing check-in", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
          <Route path="/" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Finish Check-In" }));

    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
    expect(completeCheckinAsync).toHaveBeenCalledWith("meet-1");
  });

  it("keeps check-in open until queued changes have synced", async () => {
    mockCheckinState.pendingCount = 1;
    render(
      <MemoryRouter initialEntries={["/meet/meet-1/checkin"]}>
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("button", { name: "Finish Check-In" }),
    ).toBeDisabled();
    expect(completeCheckinAsync).not.toHaveBeenCalled();
  });

  it("shows an unlock control for an org admin who did not organize the meet", async () => {
    mockMeet = {
      organizerId: "organizer-1",
      organizationId: "org-1",
    };
    mockUser = {
      id: "admin-1",
      organizations: { "org-1": "admin" },
    };

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByLabelText("Unlock meet")).toBeInTheDocument();
  });

  it("keeps the attendee list in its own scroll container on mobile", () => {
    setMobileMatchMedia(true);

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId("meet-checkin-layout")).toHaveStyle({
      flex: "1",
      minHeight: "0",
    });
    expect(screen.getByTestId("meet-checkin-scroll-container")).toHaveStyle({
      flex: "1",
      overflowY: "auto",
      minHeight: "0",
    });
  });

  it("offers to enable walk-ins and self check-in from their icons", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Enable walk-ins" }));
    expect(screen.getByText("Enable walk-ins?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enable" }));
    expect(enableFeatureAsync).toHaveBeenCalledWith("walkins");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: "Enable self check-in" }),
    );
    expect(screen.getByText("Enable self check-in?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enable" }));
    expect(enableFeatureAsync).toHaveBeenCalledWith("self-checkin");
    expect(
      screen.getByTestId("meet-checkin-scroll-container"),
    ).toBeInTheDocument();
  });

  it("shows self check-in actions next to search when enabled", async () => {
    const user = userEvent.setup();
    mockMeet = {
      organizerId: "organizer-1",
      shareCode: "share-123",
      checkinPin: "ABC123",
      allowSelfCheckin: true,
      allowWalkins: true,
    };
    mockAdminShareCode = "a".repeat(48);

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByLabelText("Show self check-in QR code"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Show walk-in QR code")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Show self check-in QR code"));

    expect(screen.getByText("Self check-in QR code")).toBeInTheDocument();
    expect(screen.getByTestId("checkin-qr-code")).toHaveAttribute(
      "data-value",
      `${window.location.origin}/meets/share-123/checkin?pin=ABC123`,
    );

    await user.click(screen.getByRole("button", { name: "Delegate" }));
    expect(screen.getByText("Delegate check-in QR code")).toBeInTheDocument();
    expect(screen.getByTestId("checkin-qr-code")).toHaveAttribute(
      "data-value",
      `${window.location.origin}/meets/share-123/checkin?adminShareCode=${"a".repeat(48)}`,
    );

    await user.click(screen.getByRole("button", { name: "Self check-in" }));
    expect(screen.getByTestId("checkin-qr-code")).toHaveAttribute(
      "data-value",
      `${window.location.origin}/meets/share-123/checkin?pin=ABC123`,
    );

    await user.click(screen.getByLabelText("Close self check-in QR code"));
    await waitFor(() => {
      expect(
        screen.queryByText("Self check-in QR code"),
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByLabelText("Show walk-in QR code"));
    expect(screen.getByText("Walk-in signup QR code")).toBeInTheDocument();
    expect(screen.getByTestId("checkin-qr-code")).toHaveAttribute(
      "data-value",
      `${window.location.origin}/meets/share-123?pin=ABC123`,
    );
    expect(
      screen.getByLabelText("Close walk-in signup QR code"),
    ).toBeInTheDocument();
  });

  it("does not set the row checking spinner while offline", async () => {
    mockAttendees = [
      {
        id: "attendee-1",
        name: "Alex Example",
        tags: ["First aid"],
        status: AttendeeStatusEnum.Confirmed,
      },
    ];
    mockCheckinState = {
      checkinAttendeesAsync: vi.fn().mockResolvedValue(undefined),
      queuedStatusByAttendeeId: {
        "attendee-1": AttendeeStatusEnum.CheckedIn,
      },
      failedStatusByAttendeeId: {},
      isOffline: true,
      pendingCount: 1,
      failedCount: 0,
    };

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole("button", { name: "Alex Example" });

    expect(attendeeCheckinItemSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attendee: expect.objectContaining({
          id: "attendee-1",
          tags: ["First aid"],
        }),
        isCheckingIn: false,
        isChecked: true,
      }),
    );
    expect(mockCheckinState.checkinAttendeesAsync).not.toHaveBeenCalled();
  });

  it("optimistically marks an attendee checked immediately after an offline click", async () => {
    const user = userEvent.setup();
    mockAttendees = [
      {
        id: "attendee-1",
        name: "Alex Example",
        status: AttendeeStatusEnum.Confirmed,
      },
    ];
    mockCheckinState = {
      checkinAttendeesAsync: vi.fn().mockResolvedValue(undefined),
      queuedStatusByAttendeeId: {},
      failedStatusByAttendeeId: {},
      isOffline: true,
      pendingCount: 0,
      failedCount: 0,
    };

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Alex Example" }));

    expect(mockCheckinState.checkinAttendeesAsync).toHaveBeenCalledWith({
      meetId: "meet-1",
      attendeeIds: ["attendee-1"],
    });
    expect(attendeeCheckinItemSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attendee: expect.objectContaining({ id: "attendee-1" }),
        isCheckingIn: false,
        isChecked: true,
      }),
    );
  });

  it("closes the undo dialog immediately while offline", async () => {
    const user = userEvent.setup();
    mockAttendees = [
      {
        id: "attendee-1",
        name: "Alex Example",
        status: AttendeeStatusEnum.Confirmed,
      },
    ];
    mockCheckinState = {
      checkinAttendeesAsync: vi
        .fn()
        .mockImplementation(() => new Promise(() => undefined)),
      queuedStatusByAttendeeId: {
        "attendee-1": AttendeeStatusEnum.CheckedIn,
      },
      failedStatusByAttendeeId: {},
      isOffline: true,
      pendingCount: 1,
      failedCount: 0,
    };

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "undo Alex Example" }));
    expect(screen.getByText("Undo check-in?")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo check-in" }));

    await waitFor(() => {
      expect(screen.queryByText("Undo check-in?")).not.toBeInTheDocument();
    });
    expect(mockCheckinState.checkinAttendeesAsync).toHaveBeenCalledWith({
      meetId: "meet-1",
      attendeeIds: ["attendee-1"],
      status: "confirmed",
    });
  });

  it("shows the undo drawer on a phone", async () => {
    setMobileMatchMedia(true);
    mockAttendees = [
      {
        id: "attendee-1",
        name: "Alex Example",
        status: AttendeeStatusEnum.CheckedIn,
      },
    ];
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/meet/meet-1/checkin"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/meet/:id/checkin" element={<MeetCheckinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "undo Alex Example" }));

    const drawer = screen
      .getByText("Undo check-in?")
      .closest(".MuiDrawer-root");
    expect(drawer).toBeVisible();
    expect(screen.getByText("Undo check-in for Alex Example?")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Undo check-in" }));
    expect(mockCheckinState.checkinAttendeesAsync).toHaveBeenCalledWith({
      meetId: "meet-1",
      attendeeIds: ["attendee-1"],
      status: "confirmed",
    });
  });
});
