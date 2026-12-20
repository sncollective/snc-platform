import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { FakeEventSource } from "../../../helpers/fake-event-source.js";
import userEvent from "@testing-library/user-event";
import type {
  BroadcastFeaturedLiveCreatorResponse,
  ChannelListResponse,
  ChannelQueueStatus,
  ChannelContent,
} from "@snc/shared";
import { createRouterMock } from "../../../helpers/router-mock.js";
import { extractRoute } from "../../../helpers/route-test-utils.js";
import { ApiServerError } from "../../../../src/lib/errors.js";

// ── Fixtures ──

function makeMockPlayoutChannel(
  overrides?: Partial<ChannelListResponse["channels"][number]>,
): ChannelListResponse["channels"][number] {
  return {
    id: "ch_playout_1",
    name: "Classics",
    ownership: "platform",
    role: "playout",
    thumbnailUrl: null,
    hlsUrl: null,
    viewerCount: 0,
    creator: null,
    startedAt: null,
    nowPlaying: null,
    liveState: "offline",
    ...overrides,
  };
}

function makeMockQueueStatus(
  overrides?: Partial<ChannelQueueStatus>,
): ChannelQueueStatus {
  return {
    channelId: "ch_playout_1",
    channelName: "Classics",
    nowPlaying: {
      id: "entry_001",
      channelId: "ch_playout_1",
      playoutItemId: "item_001",
      contentId: null,
      sourceType: "playout",
      position: 0,
      status: "playing",
      pushedToLiquidsoap: true,
      createdAt: "2026-01-01T00:00:00Z",
      title: "Metropolis",
      duration: 9000,
    },
    upcoming: [],
    poolSize: 5,
    ...overrides,
  };
}

function makeMockChannelContent(
  overrides?: Partial<ChannelContent>,
): ChannelContent {
  return {
    id: "cc_001",
    channelId: "ch_playout_1",
    playoutItemId: "item_001",
    contentId: null,
    sourceType: "playout",
    processingStatus: "ready",
    title: "Metropolis",
    duration: 9000,
    lastPlayedAt: null,
    playCount: 0,
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

// ── Hoisted Mocks ──

const {
  mockFetchApiServer,
  mockFetchChannelQueue,
  mockFetchChannelContent,
  mockSkipChannelTrack,
  mockInsertQueueItem,
  mockRemoveQueueItem,
  mockAssignChannelContent,
  mockRemoveChannelContent,
  mockSearchAvailableContent,
  mockCreateChannel,
  mockDeleteChannel,
  mockStartUpload,
  mockCreatePlayoutItem,
  mockFetchBroadcastFeaturedLiveCreator,
  mockUpdateBroadcastFeaturedLiveCreator,
  mockFetchStreamingStatus,
  mockToastError,
} = vi.hoisted(() => ({
  mockFetchApiServer: vi.fn(),
  mockFetchChannelQueue: vi.fn(),
  mockFetchChannelContent: vi.fn(),
  mockSkipChannelTrack: vi.fn(),
  mockInsertQueueItem: vi.fn(),
  mockRemoveQueueItem: vi.fn(),
  mockAssignChannelContent: vi.fn(),
  mockRemoveChannelContent: vi.fn(),
  mockSearchAvailableContent: vi.fn(),
  mockCreateChannel: vi.fn(),
  mockDeleteChannel: vi.fn(),
  mockStartUpload: vi.fn(),
  mockCreatePlayoutItem: vi.fn(),
  mockFetchBroadcastFeaturedLiveCreator: vi.fn(),
  mockUpdateBroadcastFeaturedLiveCreator: vi.fn(),
  mockFetchStreamingStatus: vi.fn(),
  mockToastError: vi.fn(),
}));

const mockUseLoaderData = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    redirect: vi.fn(),
    useLoaderData: mockUseLoaderData,
  }),
);

vi.mock("../../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: vi.fn().mockResolvedValue({
    user: { id: "u1" },
    roles: ["admin"],
  }),
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../../src/lib/playout-channels.js", () => ({
  fetchChannelQueue: mockFetchChannelQueue,
  fetchChannelContent: mockFetchChannelContent,
  skipChannelTrack: mockSkipChannelTrack,
  insertQueueItem: mockInsertQueueItem,
  removeQueueItem: mockRemoveQueueItem,
  assignChannelContent: mockAssignChannelContent,
  removeChannelContent: mockRemoveChannelContent,
  searchAvailableContent: mockSearchAvailableContent,
  createChannel: mockCreateChannel,
  deleteChannel: mockDeleteChannel,
  fetchBroadcastFeaturedLiveCreator: mockFetchBroadcastFeaturedLiveCreator,
  updateBroadcastFeaturedLiveCreator: mockUpdateBroadcastFeaturedLiveCreator,
  fetchStreamingStatus: mockFetchStreamingStatus,
}));

vi.mock("../../../../src/components/ui/toast.js", () => ({
  toaster: {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: mockToastError,
  },
}));

vi.mock("../../../../src/lib/playout.js", () => ({
  fetchPlayoutItems: vi.fn(),
  createPlayoutItem: mockCreatePlayoutItem,
  updatePlayoutItem: vi.fn(),
  deletePlayoutItem: vi.fn(),
  reorderPlayoutItems: vi.fn(),
  savePlaylist: vi.fn(),
}));

vi.mock("../../../../src/contexts/upload-context.js", () => ({
  useUpload: () => ({
    state: { activeUploads: [], isUploading: false, isExpanded: false },
    actions: { startUpload: mockStartUpload },
  }),
}));

// ── Component Under Test ──

const { component: PlayoutPage, route: playoutRoute } = extractRoute(
  () => import("../../../../src/routes/admin/playout.js"),
);

type PlayoutLoaderData = {
  readonly allChannels: ChannelListResponse["channels"];
  readonly playoutChannels: ChannelListResponse["channels"];
  readonly featuredLiveCreator: BroadcastFeaturedLiveCreatorResponse | null;
};
type PlayoutLoader = () => Promise<PlayoutLoaderData>;

// ── Lifecycle ──

const FEATURED_STATE: BroadcastFeaturedLiveCreatorResponse = {
  featuredLiveCreatorId: null,
  isFeaturedCreatorLive: false,
  carriedCreator: null,
  creators: [
    { id: "creator-1", displayName: "Maya Chen", handle: "maya" },
    { id: "creator-2", displayName: "No Handle", handle: null },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  const playoutChannel = makeMockPlayoutChannel();
  mockUseLoaderData.mockReturnValue({
    allChannels: [playoutChannel],
    playoutChannels: [playoutChannel],
    featuredLiveCreator: FEATURED_STATE,
  });
  mockFetchBroadcastFeaturedLiveCreator.mockResolvedValue(FEATURED_STATE);
  mockUpdateBroadcastFeaturedLiveCreator.mockResolvedValue(FEATURED_STATE);
  mockFetchStreamingStatus.mockResolvedValue({
    channels: [playoutChannel],
    defaultChannelId: playoutChannel.id,
  });
  mockFetchChannelQueue.mockResolvedValue(makeMockQueueStatus());
  mockFetchChannelContent.mockResolvedValue({ items: [makeMockChannelContent()] });
  mockSkipChannelTrack.mockResolvedValue(undefined);
  mockInsertQueueItem.mockResolvedValue(undefined);
  mockRemoveQueueItem.mockResolvedValue(undefined);
  mockAssignChannelContent.mockResolvedValue(undefined);
  mockRemoveChannelContent.mockResolvedValue(undefined);
  mockSearchAvailableContent.mockResolvedValue({ items: [] });
  mockCreateChannel.mockResolvedValue({ channelId: "ch_new", engineRestarting: false, engineReady: true });
  mockDeleteChannel.mockResolvedValue({ ok: true, engineRestarting: true, engineReady: false });
  mockCreatePlayoutItem.mockResolvedValue({
    id: "item_new",
    title: "Nosferatu",
    year: null,
    director: null,
    duration: null,
    sourceWidth: null,
    sourceHeight: null,
    processingStatus: "pending",
    position: 0,
    enabled: true,
    renditions: {},
    hasSubtitles: false,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });
});

// ── Tests ──

describe("route loader", () => {
  it("falls back to GET /api/playout/channels when GET /api/streaming/status rejects with 503", async () => {
    const fallbackChannel = makeMockPlayoutChannel({ id: "ch_fallback", name: "S/NC Music" });
    mockFetchApiServer.mockImplementation(({ data }: { data: string }) => {
      if (data === "/api/streaming/status") {
        return Promise.reject(
          new ApiServerError("SRS streaming is not configured", 503, "STREAMING_NOT_CONFIGURED"),
        );
      }
      if (data === "/api/playout/channels") {
        return Promise.resolve({ channels: [fallbackChannel] });
      }
      if (data === "/api/playout/broadcast/featured-live-creator") {
        return Promise.resolve(FEATURED_STATE);
      }
      return Promise.reject(new Error(`Unexpected endpoint: ${data}`));
    });

    const loader = playoutRoute.loader as PlayoutLoader;
    const result = await loader();

    expect(result).toEqual({
      allChannels: [],
      playoutChannels: [fallbackChannel],
      featuredLiveCreator: FEATURED_STATE,
    });
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/streaming/status" });
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/playout/channels" });
  });

  it("uses playout channels from GET /api/streaming/status when SRS is configured", async () => {
    const broadcastChannel = makeMockPlayoutChannel({
      id: "ch_broadcast",
      name: "S/NC TV",
      role: "broadcast",
    });
    const statusPlayout = makeMockPlayoutChannel({ id: "ch_status", name: "Classics" });
    const fallbackPlayout = makeMockPlayoutChannel({ id: "ch_fallback", name: "Fallback" });
    mockFetchApiServer.mockImplementation(({ data }: { data: string }) => {
      if (data === "/api/streaming/status") {
        return Promise.resolve({
          channels: [broadcastChannel, statusPlayout],
          defaultChannelId: broadcastChannel.id,
        });
      }
      if (data === "/api/playout/channels") {
        return Promise.resolve({ channels: [fallbackPlayout] });
      }
      if (data === "/api/playout/broadcast/featured-live-creator") {
        return Promise.resolve(FEATURED_STATE);
      }
      return Promise.reject(new Error(`Unexpected endpoint: ${data}`));
    });

    const loader = playoutRoute.loader as PlayoutLoader;
    const result = await loader();

    expect(result).toEqual({
      allChannels: [broadcastChannel, statusPlayout],
      playoutChannels: [statusPlayout],
      featuredLiveCreator: FEATURED_STATE,
    });
  });
});

describe("PlayoutPage", () => {
  it("renders page heading 'Playout'", () => {
    render(<PlayoutPage />);
    expect(
      screen.getByRole("heading", { name: "Playout" }),
    ).toBeInTheDocument();
  });

  it("renders channel tab for each playout channel", () => {
    render(<PlayoutPage />);
    expect(screen.getByRole("tab", { name: "Classics" })).toBeInTheDocument();
  });

  it("shows no playout channels message when empty", () => {
    mockUseLoaderData.mockReturnValue({ allChannels: [], playoutChannels: [] });
    render(<PlayoutPage />);
    expect(screen.getByText("No playout channels configured.")).toBeInTheDocument();
  });

  it("shows now-playing title after queue status loads", async () => {
    render(<PlayoutPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Metropolis").length).toBeGreaterThan(0);
    });
  });

  it("shows 'Nothing playing' when nowPlaying is null", async () => {
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({ nowPlaying: null }),
    );
    render(<PlayoutPage />);
    await waitFor(() => {
      expect(screen.getByText("Nothing playing")).toBeInTheDocument();
    });
  });

  it("calls skipChannelTrack when Skip button is clicked", async () => {
    const userSetup = userEvent.setup();
    render(<PlayoutPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
    });

    await userSetup.click(screen.getByRole("button", { name: "Skip" }));
    await waitFor(() => {
      expect(mockSkipChannelTrack).toHaveBeenCalledWith("ch_playout_1");
    });
  });

  it("renders new channel row without inline style (uses CSS class)", async () => {
    const userSetup = userEvent.setup();
    render(<PlayoutPage />);

    const newChannelBtn = screen.getByRole("button", { name: "+ New Channel" });
    await userSetup.click(newChannelBtn);

    const channelInput = screen.getByPlaceholderText("Channel name");
    // The input should not have an inline style attribute (class handles sizing).
    expect(channelInput.closest("div")?.getAttribute("style")).toBeNull();
  });

  it("focuses the new channel input on open, dismisses on Escape, and restores trigger focus", async () => {
    const userSetup = userEvent.setup();
    render(<PlayoutPage />);

    const newChannelBtn = screen.getByRole("button", { name: "+ New Channel" });
    await userSetup.click(newChannelBtn);

    const channelInput = screen.getByPlaceholderText("Channel name");
    expect(channelInput).toHaveFocus();

    await userSetup.type(channelInput, "Draft Channel");
    await userSetup.keyboard("{Escape}");

    expect(screen.queryByPlaceholderText("Channel name")).not.toBeInTheDocument();
    expect(newChannelBtn).toHaveFocus();

    // Reopening starts clean after Escape cleared the draft
    await userSetup.click(newChannelBtn);
    expect(screen.getByPlaceholderText("Channel name")).toHaveValue("");
  });

  it("shows multiple channel tabs when multiple channels exist", () => {
    const chs = [
      makeMockPlayoutChannel({ id: "ch1", name: "Classics" }),
      makeMockPlayoutChannel({ id: "ch2", name: "Music Videos" }),
    ];
    mockUseLoaderData.mockReturnValue({
      allChannels: chs,
      playoutChannels: chs,
    });
    render(<PlayoutPage />);
    expect(screen.getByRole("tab", { name: "Classics" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Music Videos" })).toBeInTheDocument();
  });

  it("implements roving channel tabs with Arrow, Home, and End keys", async () => {
    const channels = [
      makeMockPlayoutChannel({ id: "ch1", name: "Classics" }),
      makeMockPlayoutChannel({ id: "ch2", name: "Music Videos" }),
      makeMockPlayoutChannel({ id: "ch3", name: "Documentaries" }),
    ];
    mockUseLoaderData.mockReturnValue({
      allChannels: channels,
      playoutChannels: channels,
    });
    const user = userEvent.setup();
    render(<PlayoutPage />);

    const classics = screen.getByRole("tab", { name: "Classics" });
    const musicVideos = screen.getByRole("tab", { name: "Music Videos" });
    const documentaries = screen.getByRole("tab", { name: "Documentaries" });
    expect(classics).toHaveAttribute("tabindex", "0");
    expect(musicVideos).toHaveAttribute("tabindex", "-1");

    classics.focus();
    await user.keyboard("{ArrowRight}");
    expect(musicVideos).toHaveFocus();
    expect(musicVideos).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "playout-tab-ch2");

    await user.keyboard("{End}");
    expect(documentaries).toHaveFocus();
    await user.keyboard("{Home}");
    expect(classics).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(documentaries).toHaveFocus();
  });

  it("renders pool items in the content pool table", async () => {
    render(<PlayoutPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Metropolis").length).toBeGreaterThan(0);
    });
  });
});

describe("create channel — confirm dialog gate", () => {
  it("clicking Create opens the confirm dialog without creating the channel", async () => {
    const user = userEvent.setup();
    render(<PlayoutPage />);

    // Open the new channel form
    await user.click(screen.getByRole("button", { name: "+ New Channel" }));
    const nameInput = screen.getByPlaceholderText("Channel name");
    await user.type(nameInput, "Test Channel");

    // Click Create — should open the confirm dialog, NOT call createChannel
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText(/briefly restarts the playout engine/i)).toBeInTheDocument();
    expect(mockCreateChannel).not.toHaveBeenCalled();
  });

  it("confirming the dialog calls createChannel", async () => {
    const user = userEvent.setup();
    render(<PlayoutPage />);

    await user.click(screen.getByRole("button", { name: "+ New Channel" }));
    await user.type(screen.getByPlaceholderText("Channel name"), "Test Channel");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Create channel" }));

    await waitFor(() => {
      expect(mockCreateChannel).toHaveBeenCalledWith("Test Channel");
    });
  });

  it("cancelling the create dialog preserves the typed channel name", async () => {
    const user = userEvent.setup();
    render(<PlayoutPage />);

    await user.click(screen.getByRole("button", { name: "+ New Channel" }));
    const nameInput = screen.getByPlaceholderText("Channel name");
    await user.type(nameInput, "My Channel");
    await user.click(screen.getByRole("button", { name: "Create" }));

    const createDialog = await screen.findByRole("alertdialog");

    // Cancel via the dialog's Cancel button (not the form Cancel)
    await user.click(within(createDialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    // The typed name should still be in the input
    expect(screen.getByPlaceholderText("Channel name")).toHaveValue("My Channel");
    expect(mockCreateChannel).not.toHaveBeenCalled();
  });
});

describe("engine health polling", () => {
  it("uses a remaining channel after deletion and stops polling after unmount", async () => {
    const channels = [
      makeMockPlayoutChannel(),
      makeMockPlayoutChannel({ id: "ch_playout_2", name: "Music Videos" }),
    ];
    mockUseLoaderData.mockReturnValue({ allChannels: channels, playoutChannels: channels });
    const user = userEvent.setup();
    const view = render(<PlayoutPage />);

    await user.click(screen.getByRole("button", { name: "Delete channel" }));
    const deleteDialog = await screen.findByRole("alertdialog");

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-16T00:00:00Z"));
    try {
      fireEvent.click(within(deleteDialog).getByRole("button", { name: "Delete channel" }));
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(mockDeleteChannel).toHaveBeenCalledWith("ch_playout_1");

      mockFetchChannelQueue.mockClear();
      mockFetchChannelQueue.mockReturnValue(new Promise(() => {}));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(mockFetchChannelQueue).toHaveBeenCalledWith("ch_playout_2");
      expect(mockFetchChannelQueue).not.toHaveBeenCalledWith("ch_playout_1");

      view.unmount();
      mockFetchChannelQueue.mockClear();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4_000);
      });

      expect(mockFetchChannelQueue).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("delete channel — confirm dialog gate", () => {
  it("renders a Delete channel button when a channel is selected", () => {
    render(<PlayoutPage />);
    expect(screen.getByRole("button", { name: "Delete channel" })).toBeInTheDocument();
  });

  it("clicking Delete channel opens the confirm dialog without calling deleteChannel", async () => {
    const user = userEvent.setup();
    render(<PlayoutPage />);

    await user.click(screen.getByRole("button", { name: "Delete channel" }));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText(/goes offline and is removed from playout/i)).toBeInTheDocument();
    expect(mockDeleteChannel).not.toHaveBeenCalled();
  });

  it("confirming the delete dialog calls deleteChannel with the selected channel id", async () => {
    const user = userEvent.setup();
    render(<PlayoutPage />);

    await user.click(screen.getByRole("button", { name: "Delete channel" }));

    const deleteDialog = await screen.findByRole("alertdialog");

    // Click the confirm button inside the dialog (not the "Delete channel" nav button)
    await user.click(within(deleteDialog).getByRole("button", { name: "Delete channel" }));

    await waitFor(() => {
      expect(mockDeleteChannel).toHaveBeenCalledWith("ch_playout_1");
    });
  });

  it("cancelling the delete dialog closes it without calling deleteChannel", async () => {
    const user = userEvent.setup();
    render(<PlayoutPage />);

    await user.click(screen.getByRole("button", { name: "Delete channel" }));

    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    expect(mockDeleteChannel).not.toHaveBeenCalled();
  });

  it("disables Delete channel with an accessible explanation when the selected tab is core-protected", async () => {
    const user = userEvent.setup();
    const corePlayout = makeMockPlayoutChannel({
      id: "ch_core",
      name: "S/NC Classics",
      isCoreProtected: true,
    });
    const extraPlayout = makeMockPlayoutChannel({
      id: "ch_extra",
      name: "Night Shift",
      isCoreProtected: false,
    });
    const broadcastChannel = makeMockPlayoutChannel({
      id: "broadcast-1",
      name: "S/NC TV",
      role: "broadcast",
      defaultPlayoutChannelId: "ch_core",
    });
    mockUseLoaderData.mockReturnValue({
      allChannels: [broadcastChannel, corePlayout, extraPlayout],
      playoutChannels: [corePlayout, extraPlayout],
      featuredLiveCreator: FEATURED_STATE,
    });

    render(<PlayoutPage />);

    const deleteButton = screen.getByRole("button", { name: "Delete channel" });
    expect(deleteButton).toBeDisabled();
    expect(deleteButton).toHaveAccessibleDescription("Core fallback channel cannot be deleted");
    expect(screen.getByText("Core fallback channel cannot be deleted")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Night Shift" }));
    expect(screen.getByRole("button", { name: "Delete channel" })).toBeEnabled();
    expect(screen.queryByText("Core fallback channel cannot be deleted")).not.toBeInTheDocument();
  });

  it("also protects a fallback playout tab when SRS status is unavailable and only /api/playout/channels provides isCoreProtected", () => {
    const corePlayout = makeMockPlayoutChannel({
      id: "ch_core",
      name: "S/NC Classics",
      isCoreProtected: true,
    });
    mockUseLoaderData.mockReturnValue({
      allChannels: [],
      playoutChannels: [corePlayout],
      featuredLiveCreator: FEATURED_STATE,
    });

    render(<PlayoutPage />);

    const deleteButton = screen.getByRole("button", { name: "Delete channel" });
    expect(deleteButton).toBeDisabled();
    expect(deleteButton).toHaveAccessibleDescription("Core fallback channel cannot be deleted");
  });

  it("protects a playout tab referenced by a broadcast channel's defaultPlayoutChannelId even when isCoreProtected is omitted", async () => {
    const user = userEvent.setup();
    const fallbackPlayout = makeMockPlayoutChannel({
      id: "ch_fallback_ref",
      name: "S/NC Classics",
    });
    const extraPlayout = makeMockPlayoutChannel({
      id: "ch_extra_ref",
      name: "Night Shift",
    });
    const broadcastChannel = makeMockPlayoutChannel({
      id: "broadcast-1",
      name: "S/NC TV",
      role: "broadcast",
      defaultPlayoutChannelId: "ch_fallback_ref",
    });
    expect(fallbackPlayout.isCoreProtected).toBeUndefined();

    mockUseLoaderData.mockReturnValue({
      allChannels: [broadcastChannel, fallbackPlayout, extraPlayout],
      playoutChannels: [fallbackPlayout, extraPlayout],
      featuredLiveCreator: FEATURED_STATE,
    });
    mockFetchStreamingStatus.mockResolvedValue({
      channels: [broadcastChannel, fallbackPlayout, extraPlayout],
      defaultChannelId: broadcastChannel.id,
    });

    render(<PlayoutPage />);

    const deleteButton = screen.getByRole("button", { name: "Delete channel" });
    expect(deleteButton).toBeDisabled();
    expect(deleteButton).toHaveAccessibleDescription("Core fallback channel cannot be deleted");
    expect(screen.getByText("Core fallback channel cannot be deleted")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Night Shift" }));
    expect(screen.getByRole("button", { name: "Delete channel" })).toBeEnabled();
    expect(screen.queryByText("Core fallback channel cannot be deleted")).not.toBeInTheDocument();
  });
});

describe("Now Playing — disabled skip when nothing is playing", () => {
  it("shows a disabled Skip button with 'No active track' when queueStatus is loaded but nowPlaying is null", async () => {
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({ nowPlaying: null }),
    );
    render(<PlayoutPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
    });

    const skipBtn = screen.getByRole("button", { name: "Skip" });
    expect(skipBtn).toBeDisabled();
    expect(screen.getByText("No active track")).toBeInTheDocument();
  });

  it("shows enabled Skip when nowPlaying is not null", async () => {
    render(<PlayoutPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: "Skip" })).not.toBeDisabled();
    expect(screen.queryByText("No active track")).not.toBeInTheDocument();
  });

  it("shows Loading when queueStatus is null (initial load)", () => {
    mockFetchChannelQueue.mockReturnValue(new Promise(() => {})); // never resolves
    render(<PlayoutPage />);
    // Both queue and Now Playing sections show "Loading…" while queueStatus is null
    expect(screen.getAllByText("Loading…").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("button", { name: "Skip" })).not.toBeInTheDocument();
  });
});

describe("queue section", () => {
  it("renders upcoming queue items", async () => {
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({
        upcoming: [
          {
            id: "entry_002",
            channelId: "ch_playout_1",
            playoutItemId: "item_002",
            contentId: null,
            sourceType: "playout",
            position: 1,
            status: "queued",
            pushedToLiquidsoap: false,
            createdAt: "2026-01-01T00:00:00Z",
            title: "Nosferatu",
            duration: 6000,
          },
        ],
      }),
    );
    render(<PlayoutPage />);
    await waitFor(() => {
      expect(screen.getByText("Nosferatu")).toBeInTheDocument();
    });
  });

  it("shows empty state when no items are queued", async () => {
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({ nowPlaying: null, upcoming: [] }),
    );
    render(<PlayoutPage />);
    await waitFor(() => {
      expect(screen.getByText(/Queue empty/)).toBeInTheDocument();
    });
  });

  it("calls removeQueueItem when Remove button is clicked in queue", async () => {
    const userSetup = userEvent.setup();
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({
        upcoming: [
          {
            id: "entry_002",
            channelId: "ch_playout_1",
            playoutItemId: "item_002",
            contentId: null,
            sourceType: "playout",
            position: 1,
            status: "queued",
            pushedToLiquidsoap: false,
            createdAt: "2026-01-01T00:00:00Z",
            title: "Nosferatu",
            duration: 6000,
          },
        ],
      }),
    );
    render(<PlayoutPage />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Remove Nosferatu from queue/ }),
      ).toBeInTheDocument();
    });

    await userSetup.click(
      screen.getByRole("button", { name: /Remove Nosferatu from queue/ }),
    );

    await waitFor(() => {
      expect(mockRemoveQueueItem).toHaveBeenCalledWith("ch_playout_1", "entry_002");
    });
  });
});

describe("BroadcastStatus", () => {
  const broadcast = makeMockPlayoutChannel({
    id: "broadcast-1",
    name: "S/NC TV",
    role: "broadcast",
    hlsUrl: "https://srs.test/snc-tv.m3u8",
    liveState: "scheduled-playout",
  });
  const playout = makeMockPlayoutChannel();

  const renderBroadcast = (featured: BroadcastFeaturedLiveCreatorResponse) => {
    mockUseLoaderData.mockReturnValue({
      allChannels: [broadcast, playout],
      playoutChannels: [playout],
      featuredLiveCreator: featured,
    });
    render(<PlayoutPage />);
  };

  it("renders nothing when there are no broadcast channels", () => {
    mockUseLoaderData.mockReturnValue({ allChannels: [], playoutChannels: [] });
    render(<PlayoutPage />);
    expect(screen.queryByText("S/NC TV")).not.toBeInTheDocument();
  });

  it("offers None and every active creator with an accessible label", () => {
    renderBroadcast(FEATURED_STATE);

    const select = screen.getByRole("combobox", { name: "Featured live creator (S/NC TV carry)" });
    expect(select).toHaveValue("");
    expect(within(select).getByRole("option", { name: "None (own channel only)" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "Maya Chen (@maya)" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "No Handle" })).toBeInTheDocument();
  });

  it("persists a selected creator through PATCH", async () => {
    const user = userEvent.setup();
    mockUpdateBroadcastFeaturedLiveCreator.mockResolvedValue({
      ...FEATURED_STATE,
      featuredLiveCreatorId: "creator-1",
    });
    renderBroadcast(FEATURED_STATE);

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Featured live creator (S/NC TV carry)" }),
      "creator-1",
    );

    await waitFor(() => {
      expect(mockUpdateBroadcastFeaturedLiveCreator).toHaveBeenCalledWith("creator-1", undefined);
    });
    expect(screen.getByRole("combobox", { name: "Featured live creator (S/NC TV carry)" })).toHaveValue("creator-1");
  });

  it("locks and names the open carried creator even when the selection is null", () => {
    const carriedBroadcast = { ...broadcast, liveState: "live-creator" as const };
    mockUseLoaderData.mockReturnValue({
      allChannels: [
        carriedBroadcast,
        makeMockPlayoutChannel({
          id: "unrelated-live",
          role: "live-ingest",
          ownership: "creator",
          creator: {
            id: "creator-wrong",
            displayName: "Wrong Creator",
            handle: "wrong",
            avatarUrl: null,
            avatar: null,
          },
        }),
        playout,
      ],
      playoutChannels: [playout],
      featuredLiveCreator: {
        ...FEATURED_STATE,
        featuredLiveCreatorId: null,
        isFeaturedCreatorLive: true,
        carriedCreator: { id: "creator-archived", displayName: "Archived Alex", handle: "alex" },
      },
    });
    render(<PlayoutPage />);

    expect(screen.getByRole("combobox", { name: "Featured live creator (S/NC TV carry)" })).toBeDisabled();
    expect(screen.getByText("Carry selection is locked while Archived Alex is live on S/NC TV.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Force clear carry" })).toBeInTheDocument();
    expect(screen.getByText("Live:").parentElement).toHaveTextContent("Archived Alex");
    expect(screen.queryByText("Wrong Creator")).not.toBeInTheDocument();
  });

  it("surfaces a 502 kick failure and preserves the lock for retry", async () => {
    const user = userEvent.setup();
    mockUpdateBroadcastFeaturedLiveCreator.mockRejectedValue(new Error("SRS kick failed; retry"));
    renderBroadcast({
      ...FEATURED_STATE,
      isFeaturedCreatorLive: true,
      carriedCreator: { id: "creator-1", displayName: "Maya Chen", handle: "maya" },
    });

    await user.click(screen.getByRole("button", { name: "Force clear carry" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Force clear carry" }));

    await waitFor(() => {
      expect(mockUpdateBroadcastFeaturedLiveCreator).toHaveBeenCalledWith(null, { force: true });
      expect(mockToastError).toHaveBeenCalledWith(expect.objectContaining({
        title: "Failed to force clear carry",
        description: "SRS kick failed; retry",
      }));
    });
    expect(screen.getByRole("combobox", { name: "Featured live creator (S/NC TV carry)" })).toBeDisabled();
    expect(screen.getByText("Carry selection is locked while Maya Chen is live on S/NC TV.")).toBeInTheDocument();
  });

  it("renders channel status labels aligned with /live (SCHEDULED / LIVE / OFFLINE)", () => {
    renderBroadcast(FEATURED_STATE);
    expect(screen.getByText("SCHEDULED")).toBeInTheDocument();
    expect(screen.queryByText("On Air")).not.toBeInTheDocument();
  });

  it("displays the configured fallback playout channel name on the S/NC TV status card", () => {
    const fallbackChannel = makeMockPlayoutChannel({
      id: "ch_classics",
      name: "S/NC Classics",
      isCoreProtected: true,
    });
    const broadcastWithFallback = {
      ...broadcast,
      defaultPlayoutChannelId: fallbackChannel.id,
    };
    mockUseLoaderData.mockReturnValue({
      allChannels: [broadcastWithFallback, fallbackChannel],
      playoutChannels: [fallbackChannel],
      featuredLiveCreator: FEATURED_STATE,
    });

    render(<PlayoutPage />);

    expect(screen.getByText("Fallback playout:").parentElement).toHaveTextContent(
      "Fallback playout: S/NC Classics",
    );
  });

  it("omits the fallback playout label when S/NC TV has no defaultPlayoutChannelId", () => {
    renderBroadcast(FEATURED_STATE);
    expect(screen.queryByText("Fallback playout:")).not.toBeInTheDocument();
  });

  it("renders LIVE when broadcast liveState is live-creator and OFFLINE when offline", () => {
    const liveBroadcast = { ...broadcast, liveState: "live-creator" as const };
    mockUseLoaderData.mockReturnValue({
      allChannels: [liveBroadcast, playout],
      playoutChannels: [playout],
      featuredLiveCreator: FEATURED_STATE,
    });
    const { unmount } = render(<PlayoutPage />);
    expect(screen.getByText("LIVE")).toBeInTheDocument();
    unmount();

    const offlineBroadcast = { ...broadcast, hlsUrl: null, liveState: "offline" as const };
    mockUseLoaderData.mockReturnValue({
      allChannels: [offlineBroadcast, playout],
      playoutChannels: [playout],
      featuredLiveCreator: FEATURED_STATE,
    });
    render(<PlayoutPage />);
    expect(screen.getByText("OFFLINE")).toBeInTheDocument();
    expect(screen.queryByText("On Air")).not.toBeInTheDocument();
  });

  it("keeps the top S/NC TV Now Playing summary synced on playout events and skip", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    try {
      const initialBroadcast = {
        ...broadcast,
        nowPlaying: {
          itemId: "item_001",
          title: "Metropolis",
          year: 1927,
          director: "Fritz Lang",
          duration: 9000,
          elapsed: 10,
          remaining: 8990,
        },
      };
      const updatedBroadcast = {
        ...broadcast,
        nowPlaying: {
          itemId: "item_002",
          title: "Nosferatu",
          year: 1922,
          director: "F. W. Murnau",
          duration: 5400,
          elapsed: 1,
          remaining: 5399,
        },
      };
      mockUseLoaderData.mockReturnValue({
        allChannels: [initialBroadcast, playout],
        playoutChannels: [playout],
        featuredLiveCreator: FEATURED_STATE,
      });
      mockFetchStreamingStatus
        .mockResolvedValueOnce({
          channels: [initialBroadcast, playout],
          defaultChannelId: initialBroadcast.id,
        })
        .mockResolvedValue({
          channels: [updatedBroadcast, playout],
          defaultChannelId: updatedBroadcast.id,
        });

      render(<PlayoutPage />);
      expect(screen.getByText("Now Playing:").parentElement).toHaveTextContent(
        "Now Playing: Metropolis — Fritz Lang",
      );

      const source = FakeEventSource.instances.at(-1);
      if (!source) throw new Error("no FakeEventSource");
      act(() => source.emitConnected(["playout", "live"]));
      act(() => source.emitEvent("playout.now-playing-changed", { channelId: playout.id }));

      await waitFor(() => {
        expect(screen.getByText("Now Playing:").parentElement).toHaveTextContent(
          "Now Playing: Nosferatu — F. W. Murnau",
        );
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refreshes the top S/NC TV Now Playing summary after clicking Skip even without SSE", async () => {
    const user = userEvent.setup();
    const initialBroadcast = {
      ...broadcast,
      nowPlaying: {
        itemId: "item_001",
        title: "Metropolis",
        year: 1927,
        director: "Fritz Lang",
        duration: 9000,
        elapsed: 10,
        remaining: 8990,
      },
    };
    const skippedBroadcast = {
      ...broadcast,
      nowPlaying: {
        itemId: "item_003",
        title: "Sunrise",
        year: 1927,
        director: "F. W. Murnau",
        duration: 5700,
        elapsed: 2,
        remaining: 5698,
      },
    };
    mockUseLoaderData.mockReturnValue({
      allChannels: [initialBroadcast, playout],
      playoutChannels: [playout],
      featuredLiveCreator: FEATURED_STATE,
    });
    mockFetchStreamingStatus.mockResolvedValue({
      channels: [skippedBroadcast, playout],
      defaultChannelId: skippedBroadcast.id,
    });

    render(<PlayoutPage />);
    expect(screen.getByText("Now Playing:").parentElement).toHaveTextContent(
      "Now Playing: Metropolis — Fritz Lang",
    );

    const skipButton = await screen.findByRole("button", { name: "Skip" });
    await user.click(skipButton);

    await waitFor(() => {
      expect(mockSkipChannelTrack).toHaveBeenCalledWith(playout.id);
      expect(screen.getByText("Now Playing:").parentElement).toHaveTextContent(
        "Now Playing: Sunrise — F. W. Murnau",
      );
    });
  });
});

describe("content pool", () => {
  it("renders content pool table with pool items", async () => {
    render(<PlayoutPage />);
    await waitFor(() => {
      expect(mockFetchChannelContent).toHaveBeenCalledWith("ch_playout_1");
    });
  });

  it("calls removeChannelContent when Remove is clicked in pool table", async () => {
    const userSetup = userEvent.setup();
    render(<PlayoutPage />);

    // ResponsiveTable renders both a table and card view (dual render), so
    // there are two Remove buttons per item — use getAllByRole and click the first.
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: /Remove Metropolis from pool/ })[0],
      ).toBeInTheDocument();
    });

    await userSetup.click(
      screen.getAllByRole("button", { name: /Remove Metropolis from pool/ })[0]!,
    );

    await waitFor(() => {
      expect(mockRemoveChannelContent).toHaveBeenCalledWith(
        "ch_playout_1",
        ["item_001"],
      );
    });
  });

  describe("spine live-data", () => {
    const lastSource = () => {
      const s = FakeEventSource.instances.at(-1);
      if (!s) throw new Error("no FakeEventSource");
      return s;
    };

    beforeEach(() => {
      vi.stubGlobal("EventSource", FakeEventSource);
      FakeEventSource.reset();
    });

    it("re-fetches the queue on a playout.queue-changed event (not waiting for the 3s poll)", async () => {
      render(<PlayoutPage />);
      // Initial mount fetch(es).
      await waitFor(() => expect(mockFetchChannelQueue).toHaveBeenCalled());
      const callsBefore = mockFetchChannelQueue.mock.calls.length;

      act(() => lastSource().emitConnected(["playout"]));
      act(() => lastSource().emitEvent("playout.queue-changed", { channelId: "ch_playout_1" }));

      await waitFor(() =>
        expect(mockFetchChannelQueue.mock.calls.length).toBeGreaterThan(callsBefore),
      );

      vi.unstubAllGlobals();
    });

    it("shows the stale banner when the spine connection drops", async () => {
      render(<PlayoutPage />);
      act(() => lastSource().emitConnected(["playout"]));
      // Healthy: quiet Connected indicator, no stale banner.
      expect(screen.getByText("Connected")).toBeInTheDocument();

      act(() => lastSource().emitError(FakeEventSource.CLOSED));

      await waitFor(() =>
        expect(screen.getByText(/Data may be out of date/)).toBeInTheDocument(),
      );

      vi.unstubAllGlobals();
    });

    it("shows the stale banner when data silently ages past the threshold (spine still open)", async () => {
      // The core "kill silent-stale" claim: even with the spine OPEN, if re-fetches
      // start failing and data ages past the threshold, the 3s fallback poll re-renders
      // and surfaces the banner. Drive it with fake timers.
      vi.useFakeTimers();
      const t0 = new Date("2026-06-16T00:00:00Z");
      vi.setSystemTime(t0);

      render(<PlayoutPage />);
      // First fetch resolves → lastUpdatedAt stamped, spine open, no banner.
      await act(async () => {
        lastSource().emitConnected(["playout"]);
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.queryByText(/Data may be out of date/)).not.toBeInTheDocument();

      // Re-fetches now fail; advance the clock past the 50s stale threshold while the
      // 3s poll keeps ticking (each tick re-renders even on failure).
      mockFetchChannelQueue.mockRejectedValue(new Error("Liquidsoap down"));
      vi.setSystemTime(new Date(t0.getTime() + 60_000));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000); // a couple of poll ticks
      });

      expect(screen.getByText(/Data may be out of date/)).toBeInTheDocument();

      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it("keeps fallback channels intact and stops polling /api/streaming/status after 503 STREAMING_NOT_CONFIGURED", async () => {
      try {
        const playoutChannel = makeMockPlayoutChannel({ id: "ch_playout_1", name: "Classics" });
        mockUseLoaderData.mockReturnValue({
          allChannels: [],
          playoutChannels: [playoutChannel],
          featuredLiveCreator: FEATURED_STATE,
        });
        mockFetchStreamingStatus.mockRejectedValue(
          new ApiServerError("SRS streaming is not configured", 503, "STREAMING_NOT_CONFIGURED"),
        );

        render(<PlayoutPage />);

        act(() => lastSource().emitConnected(["playout", "live"]));
        await waitFor(() => {
          expect(mockFetchStreamingStatus).toHaveBeenCalledTimes(1);
        });
        await waitFor(() => {
          expect(screen.getAllByText("Metropolis").length).toBeGreaterThan(0);
        });

        // Subsequent spine events do not re-hit /api/streaming/status once SRS is known unconfigured.
        act(() => lastSource().emitEvent("playout.queue-changed", { channelId: playoutChannel.id }));
        act(() => lastSource().emitEvent("live.channel-updated", { channelId: playoutChannel.id }));
        await act(async () => {
          await Promise.resolve();
        });

        expect(mockFetchStreamingStatus).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("tab", { name: "Classics" })).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("retries /api/streaming/status after transient errors", async () => {
      try {
        mockFetchStreamingStatus
          .mockRejectedValueOnce(new ApiServerError("Bad gateway", 502, "SRS_ERROR"))
          .mockResolvedValue({
            channels: [makeMockPlayoutChannel()],
            defaultChannelId: "ch_playout_1",
          });

        render(<PlayoutPage />);

        act(() => lastSource().emitConnected(["playout", "live"]));
        await waitFor(() => {
          expect(mockFetchStreamingStatus).toHaveBeenCalledTimes(1);
        });

        act(() => lastSource().emitEvent("playout.now-playing-changed", { channelId: "ch_playout_1" }));
        await waitFor(() => {
          expect(mockFetchStreamingStatus).toHaveBeenCalledTimes(2);
        });
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });
});
