import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { MeetActionsMenu } from "../MeetActionsMenu";
import MeetStatusEnum from "../../../types/MeetStatusEnum";
import { SnackbarProvider } from "notistack";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

describe("MeetActionsMenu", () => {
  const setMatchMedia = (matches: boolean) => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  };

  const renderMenu = (props?: {
    statusId?: number;
    isUpcoming?: boolean;
    startTime?: string | null;
    reportingEnabled?: boolean;
    canViewMeet?: boolean;
    canManageMeet?: boolean;
    canAccessManageMenu?: boolean;
  }) => {
    const setSelectedMeetId = vi.fn();
    const setPendingAction = vi.fn();
    render(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <MeetActionsMenu
          meetId="meet-1"
          statusId={props?.statusId ?? MeetStatusEnum.Draft}
          isUpcoming={props?.isUpcoming ?? false}
          startTime={props?.startTime}
          reportingEnabled={props?.reportingEnabled}
          canAccessManageMenu={props?.canAccessManageMenu}
          canViewMeet={props?.canViewMeet}
          canManageMeet={props?.canManageMeet ?? true}
          setSelectedMeetId={setSelectedMeetId}
          setPendingAction={setPendingAction}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button"));
    return { setSelectedMeetId, setPendingAction };
  };

  beforeEach(() => {
    setMatchMedia(false);
    vi.useRealTimers();
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
  });

  it("shows Delete for draft meets when user can manage the meet", () => {
    renderMenu({ statusId: MeetStatusEnum.Draft, canManageMeet: true });
    expect(screen.getByText("Delete")).toBeInTheDocument();
    expect(screen.getByText("Create a copy")).toBeInTheDocument();
    expect(screen.getByText("Preview")).toBeInTheDocument();
  });

  it("does not show Delete for non-draft meets", () => {
    renderMenu({ statusId: MeetStatusEnum.Open, canManageMeet: true });
    expect(screen.queryByText("Delete")).not.toBeInTheDocument();
  });

  it("shows a limited menu for users who can view but not manage the meet", () => {
    renderMenu({
      statusId: MeetStatusEnum.Published,
      canViewMeet: true,
      canAccessManageMenu: false,
      canManageMeet: false,
    });

    expect(screen.getByText("Meet details")).toBeInTheDocument();
    expect(screen.getByText("Copy link")).toBeInTheDocument();
    expect(screen.queryByText("Preview")).not.toBeInTheDocument();
    expect(screen.queryByText("Attendees")).not.toBeInTheDocument();
    expect(screen.queryByText("Create a copy")).not.toBeInTheDocument();
    expect(screen.queryByText("Apply to meet")).not.toBeInTheDocument();
  });

  it("shows the full menu for organizers on other people's meets, with mutating actions disabled", () => {
    renderMenu({
      statusId: MeetStatusEnum.Open,
      isUpcoming: true,
      canViewMeet: true,
      canAccessManageMenu: true,
      canManageMeet: false,
    });

    expect(screen.getByText("Meet details")).toBeInTheDocument();
    expect(screen.getByText("Copy link")).toBeInTheDocument();
    expect(screen.getByText("Edit")).toBeInTheDocument();
    expect(
      screen.getByText("Attendees").closest('[role="menuitem"]'),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("Close meet").closest('[role="menuitem"]'),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("Postpone").closest('[role="menuitem"]'),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("Cancel meet").closest('[role="menuitem"]'),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("does not show Preview for non-draft and non-published meets", () => {
    renderMenu({
      statusId: MeetStatusEnum.Open,
      canViewMeet: true,
      canManageMeet: false,
    });

    expect(screen.queryByText("Preview")).not.toBeInTheDocument();
  });

  it("shows the menu button even when the user cannot view or manage the meet", () => {
    render(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <MeetActionsMenu
          meetId="meet-1"
          statusId={MeetStatusEnum.Open}
          isUpcoming={true}
          startTime={null}
          canAccessManageMenu={false}
          canViewMeet={false}
          canManageMeet={false}
          setSelectedMeetId={vi.fn()}
          setPendingAction={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("copies the public share url using /share/:code", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText,
      },
    });

    render(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <MeetActionsMenu
          meetId="meet-1"
          statusId={MeetStatusEnum.Open}
          isUpcoming={true}
          startTime={null}
          canAccessManageMenu={true}
          canViewMeet={true}
          canManageMeet={true}
          previewLinkCode="share-123"
          setSelectedMeetId={vi.fn()}
          setPendingAction={vi.fn()}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText("Copy link"));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/share/share-123`,
      );
    });
  });

  it("opens Share from a published meet menu", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <SnackbarProvider>
          <MemoryRouter
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            <MeetActionsMenu
              meet={{
                id: "meet-1",
                name: "Mountain walk",
                organizerId: "organizer-1",
                shareCode: "share-123",
              }}
              meetId="meet-1"
              statusId={MeetStatusEnum.Published}
              isUpcoming
              canViewMeet
              canManageMeet
              previewLinkCode="share-123"
              setSelectedMeetId={vi.fn()}
              setPendingAction={vi.fn()}
            />
          </MemoryRouter>
        </SnackbarProvider>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText("Share..."));
    expect(
      screen.getByRole("dialog", { name: "Share Mountain walk" }),
    ).toBeInTheDocument();
    expect(screen.getByText("WhatsApp")).toBeInTheDocument();
  });

  it("opens the share cards from the mobile Share action", async () => {
    setMatchMedia(true);
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <SnackbarProvider>
          <MemoryRouter
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            <MeetActionsMenu
              meet={{
                id: "meet-1",
                name: "Mountain walk",
                organizerId: "organizer-1",
                shareCode: "share-123",
                location: "Table Mountain",
              }}
              meetId="meet-1"
              statusId={MeetStatusEnum.Published}
              isUpcoming
              canViewMeet
              canManageMeet
              setSelectedMeetId={vi.fn()}
              setPendingAction={vi.fn()}
            />
          </MemoryRouter>
        </SnackbarProvider>
      </QueryClientProvider>,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button"));
    expect(screen.queryByText("More sharing options")).not.toBeInTheDocument();
    await user.click(screen.getByText("Share..."));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "QR Code" }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "More..." })).toBeInTheDocument();
    expect(share).not.toHaveBeenCalled();
  });

  it("shows Report for closed meets on the same day when advanced reporting is enabled", () => {
    const now = new Date();
    const sameDayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      0,
      0,
    ).toISOString();

    renderMenu({
      statusId: MeetStatusEnum.Closed,
      isUpcoming: true,
      startTime: sameDayStart,
      reportingEnabled: true,
      canManageMeet: true,
    });

    expect(screen.getByText("Report")).toBeInTheDocument();
  });

  it("shows Report for a closed meet before its start date", () => {
    renderMenu({
      statusId: MeetStatusEnum.Closed,
      isUpcoming: true,
      startTime: "2099-01-01T10:00:00.000Z",
      reportingEnabled: true,
    });

    expect(screen.getByText("Report")).toBeInTheDocument();
  });

  it("hides Report when advanced reporting is disabled", () => {
    const now = new Date();
    const sameDayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      0,
      0,
    ).toISOString();

    renderMenu({
      statusId: MeetStatusEnum.Closed,
      isUpcoming: true,
      startTime: sameDayStart,
      reportingEnabled: false,
      canManageMeet: true,
    });

    expect(screen.queryByText("Report")).not.toBeInTheDocument();
  });

  it("can complete a closed meet when advanced reporting is disabled", () => {
    const { setSelectedMeetId, setPendingAction } = renderMenu({
      statusId: MeetStatusEnum.Closed,
      startTime: "2020-01-01T10:00:00.000Z",
      reportingEnabled: false,
      canManageMeet: true,
    });

    fireEvent.click(screen.getByText("Complete meet"));

    expect(setSelectedMeetId).toHaveBeenCalledWith("meet-1");
    expect(setPendingAction).toHaveBeenCalledWith("complete");
  });

  it("does not offer completion before the meet day", () => {
    renderMenu({
      statusId: MeetStatusEnum.Closed,
      startTime: "2099-01-01T10:00:00.000Z",
      canManageMeet: true,
    });
    expect(screen.queryByText("Complete meet")).not.toBeInTheDocument();
  });

  it("does not offer completion for an already completed meet", () => {
    renderMenu({
      statusId: MeetStatusEnum.Completed,
      startTime: "2020-01-01T10:00:00.000Z",
      canManageMeet: true,
    });
    expect(screen.queryByText("Complete meet")).not.toBeInTheDocument();
  });

  it("disables completion for users who cannot manage the closed meet", () => {
    renderMenu({
      statusId: MeetStatusEnum.Closed,
      startTime: "2020-01-01T10:00:00.000Z",
      canAccessManageMenu: true,
      canManageMeet: false,
    });

    expect(
      screen.getByText("Complete meet").closest('[role="menuitem"]'),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("closes the mobile action drawer before dispatching meet details", async () => {
    setMatchMedia(true);
    const setSelectedMeetId = vi.fn();
    const setPendingAction = vi.fn();
    const user = userEvent.setup();

    render(
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <MeetActionsMenu
          meetId="meet-1"
          statusId={MeetStatusEnum.Open}
          isUpcoming={true}
          startTime={null}
          canAccessManageMenu={false}
          canViewMeet={true}
          canManageMeet={false}
          setSelectedMeetId={setSelectedMeetId}
          setPendingAction={setPendingAction}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText("Meet details"));

    await waitFor(() => {
      expect(setSelectedMeetId).toHaveBeenCalledWith("meet-1");
      expect(setPendingAction).toHaveBeenCalledWith("details");
    });
  }, 10000);

  it("navigates to check-in using the explicit check-in path", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/plan?view=list"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route
            path="/plan"
            element={
              <MeetActionsMenu
                meetId="meet-1"
                statusId={MeetStatusEnum.Closed}
                isUpcoming={true}
                startTime={null}
                reportingEnabled={true}
                canAccessManageMenu={true}
                canViewMeet={true}
                canManageMeet={true}
                setSelectedMeetId={vi.fn()}
                setPendingAction={vi.fn()}
              />
            }
          />
          <Route
            path="/meet/:id/checkin"
            element={<div data-testid="checkin-page" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText("Check-in"));

    expect(await screen.findByTestId("checkin-page")).toBeInTheDocument();
  });

  it("navigates to preview using the explicit public meet path", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/plan"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route
            path="/plan"
            element={
              <MeetActionsMenu
                meetId="meet-1"
                statusId={MeetStatusEnum.Draft}
                isUpcoming={true}
                startTime={null}
                reportingEnabled={true}
                canAccessManageMenu={true}
                canViewMeet={true}
                canManageMeet={true}
                previewLinkCode="share-123"
                setSelectedMeetId={vi.fn()}
                setPendingAction={vi.fn()}
              />
            }
          />
          <Route
            path="/meets/:code"
            element={<div data-testid="preview-page" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button"));
    await user.click(screen.getByText("Preview"));

    expect(await screen.findByTestId("preview-page")).toBeInTheDocument();
  });
});
