import { createElement } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";

import { extractRouteComponent } from "../../helpers/route-test-utils.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { createAuthMock } from "../../helpers/auth-mock.js";
import { FakeEventSource } from "../../helpers/fake-event-source.js";
import { RouteVoiceScope } from "../../../src/lib/route-voice/route-voice.js";

// ── Hoisted Mocks ──

const { mockIsFeatureEnabled, mockUseLoaderData, mockUseSearch, mockNavigate, mockApiGet } = vi.hoisted(() => ({
  mockIsFeatureEnabled: vi.fn(),
  mockUseLoaderData: vi.fn(),
  mockUseSearch: vi.fn(),
  mockNavigate: vi.fn(),
  mockApiGet: vi.fn<() => Promise<unknown>>().mockResolvedValue({ channels: [], defaultChannelId: null }),
}));

vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({
    useSession: () => ({ data: null, isPending: false }),
  }),
);

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
  isMinimalLaunchMode: () => false,
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useLoaderData: mockUseLoaderData,
    useSearch: mockUseSearch,
    useNavigate: () => mockNavigate,
  }),
);

vi.mock("@vidstack/react", () => ({
  MediaPlayer: (props: Record<string, unknown>) =>
    createElement("div", { "data-testid": "media-player", "data-src": props.src }),
  MediaProvider: () => createElement("div", { "data-testid": "media-provider" }),
}));

vi.mock("@vidstack/react/player/layouts/default", () => ({
  DefaultAudioLayout: () => createElement("div", { "data-testid": "audio-layout" }),
  DefaultVideoLayout: () => createElement("div", { "data-testid": "video-layout" }),
  defaultLayoutIcons: {},
}));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: vi.fn(),
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
  throwIfNotOk: vi.fn(),
}));

// ── Stateful global-player mock ──
const {
  mockUseRealGlobalPlayer,
  mockSetLiveMobileChatOpen,
  mockChatPortalRef,
  mockPlayerChrome,
  mockSetPlayerChrome,
  mockPlayerState,
  mockPlay,
  mockClear,
  mockSetChatCollapsed,
  mockSetLiveBadgeHidden,
  mockPlayerActions,
} = vi.hoisted(() => {
  const playerState = {
    media: null as Record<string, unknown> | null,
    activeDetailId: null,
    liveLayout: null,
    chatCollapsed: false,
    liveMobileChatOpen: false,
    liveBadgeHidden: false,
  };
  const play = vi.fn((media: Record<string, unknown>) => {
    playerState.media = media;
  });
  const clear = vi.fn(() => {
    playerState.media = null;
  });
  const setChatCollapsed = vi.fn();
  const setLiveMobileChatOpen = vi.fn();
  const setLiveBadgeHidden = vi.fn();
  return {
    mockUseRealGlobalPlayer: { current: false },
    mockSetLiveMobileChatOpen: setLiveMobileChatOpen,
    mockChatPortalRef: { current: null as HTMLDivElement | null },
    mockPlayerChrome: { current: null as HTMLDivElement | null },
    mockSetPlayerChrome: vi.fn(),
    mockPlayerState: playerState,
    mockPlay: play,
    mockClear: clear,
    mockSetChatCollapsed: setChatCollapsed,
    mockSetLiveBadgeHidden: setLiveBadgeHidden,
    mockPlayerActions: {
      play,
      clear,
      setActiveDetail: vi.fn(),
      setLiveLayout: vi.fn(),
      setChatCollapsed: setChatCollapsed,
      setLiveMobileChatOpen: setLiveMobileChatOpen,
      setLiveBadgeHidden: setLiveBadgeHidden,
    },
  };
});

// Mock GlobalPlayerProvider/useGlobalPlayer — live route calls actions on channel selection.
// Integration-style chrome tests opt into the real provider via `mockUseRealGlobalPlayer`.
vi.mock("../../../src/contexts/global-player-context.js", async () => {
  const actual = await vi.importActual<
    typeof import("../../../src/contexts/global-player-context.js")
  >("../../../src/contexts/global-player-context.js");
  return {
    ...actual,
    useGlobalPlayer: () =>
      mockUseRealGlobalPlayer.current
        ? actual.useGlobalPlayer()
        : {
            state: mockPlayerState,
            presentation: "hidden",
            actions: mockPlayerActions,
            chatPortalRef: mockChatPortalRef,
            playerChrome: mockPlayerChrome.current,
            setPlayerChrome: mockSetPlayerChrome,
          },
  };
});

// Mock ChatProvider to avoid WebSocket connections in tests
vi.mock("../../../src/contexts/chat-context.js", () => ({
  ChatProvider: ({ children }: { children: unknown }) =>
    createElement("div", { "data-testid": "chat-provider" }, children as never),
  useChat: () => ({
    state: {
      rooms: [],
      activeRoomId: null,
      messages: [],
      hasMore: false,
      isConnected: false,
    },
    actions: {
      joinRoom: vi.fn(),
      leaveRoom: vi.fn(),
      sendMessage: vi.fn(),
      setActiveRoom: vi.fn(),
      setRooms: vi.fn(),
    },
  }),
}));

// Mock ChatPanel to avoid scrollIntoView and other browser APIs not available in jsdom
vi.mock("../../../src/components/chat/chat-panel.js", () => ({
  ChatPanel: () => createElement("div", { "data-testid": "chat-panel" }),
}));

// ── Component Under Test ──

import { GlobalPlayer } from "../../../src/components/media/global-player.js";
import { GlobalPlayerProvider } from "../../../src/contexts/global-player-context.js";

const LivePage = extractRouteComponent(() => import("../../../src/routes/live.js"));

// ── Test Lifecycle ──

/** The player's chrome layer, standing in for the one GlobalPlayer mounts when expanded. */
let playerChrome: HTMLDivElement;

beforeEach(() => {
  mockUseRealGlobalPlayer.current = false;
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseSearch.mockReturnValue({});
  mockNavigate.mockReset();
  mockChatPortalRef.current = null;
  playerChrome = document.createElement("div");
  document.body.append(playerChrome);
  mockPlayerChrome.current = playerChrome;
  mockSetPlayerChrome.mockClear();
  mockPlayerState.media = null;
  mockApiGet.mockReset().mockResolvedValue({ channels: [], defaultChannelId: null });
  mockPlay.mockClear();
  mockClear.mockClear();
  mockSetLiveMobileChatOpen.mockClear();
  mockSetChatCollapsed.mockReset();
  mockSetLiveBadgeHidden.mockReset();
});

afterEach(() => {
  FakeEventSource.reset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  playerChrome.remove();
});

// ── Helpers ──

function makeChannel(overrides: Record<string, unknown> = {}) {
  return {
    id: "channel-1",
    name: "S/NC Radio",
    ownership: "platform" as const,
    role: "playout" as const,
    thumbnailUrl: null,
    hlsUrl: "https://stream.example.com/live.m3u8",
    viewerCount: 42,
    creator: null,
    startedAt: null,
    nowPlaying: null,
    liveState: "scheduled-playout" as const,
    ...overrides,
  };
}

/**
 * A live creator channel. The live page derives "is live" from the server's
 * `liveState` field (live-experience-redesign-live-state); a live fixture sets
 * `liveState: "live-creator"` (plus the matching identity for realism).
 */
function liveOverrides(extra: Record<string, unknown> = {}) {
  return {
    ownership: "creator" as const,
    role: "live-ingest" as const,
    liveState: "live-creator" as const,
    ...extra,
  };
}

function makeChannelList(overrides: Record<string, unknown> = {}) {
  const channel = makeChannel();
  return {
    channels: [channel],
    defaultChannelId: channel.id,
    ...overrides,
  };
}

// ── Tests ──

describe("LivePage", () => {
  it("renders offline placeholder when channels is empty and not loading", () => {
    mockUseLoaderData.mockReturnValue({
      initial: { channels: [], defaultChannelId: null },
    });

    render(<LivePage />);

    expect(screen.getByRole("heading", { level: 1, name: "Nothing live right now." })).toBeInTheDocument();
    expect(screen.getByText(/No channels are streaming at the moment/)).toBeInTheDocument();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    // One h1 per page: the placeholder's own, with no second page heading beside it.
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("renders calendar link in offline placeholder", () => {
    mockUseLoaderData.mockReturnValue({
      initial: { channels: [], defaultChannelId: null },
    });

    render(<LivePage />);

    const link = screen.getByRole("link", { name: "View the calendar" });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/calendar");
  });

  it("renders channel zone skeleton while loading (initial is null)", () => {
    // Keep the fetch pending so isLoading stays true for the duration of the test
    mockApiGet.mockReturnValue(new Promise(() => {}));
    mockUseLoaderData.mockReturnValue({ initial: null });

    render(<LivePage />);

    // Skeleton renders synchronously before any fetch resolves
    expect(screen.getByRole("status", { name: "Loading channels" })).toBeInTheDocument();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Nothing live right now." })).toBeNull();
  });

  it("does not render offline placeholder while loading (initial is null)", () => {
    mockUseLoaderData.mockReturnValue({ initial: null });

    render(<LivePage />);

    // When initial is null, isLoading is true — offline state deferred until fetch completes
    expect(screen.queryByRole("heading", { name: "Nothing live right now." })).not.toBeInTheDocument();
  });

  it("renders channel selector when channels are active", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList(),
    });

    render(<LivePage />);

    expect(screen.getByRole("combobox", { name: "Select channel" })).toBeInTheDocument();
  });

  it("seeds selected channel from URL ?channel= search param (priority over defaultChannelId)", () => {
    mockUseSearch.mockReturnValue({ channel: "url-channel" });
    mockUseLoaderData.mockReturnValue({
      initial: {
        channels: [
          makeChannel({ id: "url-channel", name: "URL Channel", viewerCount: 99 }),
          makeChannel({ id: "default-channel", name: "Default", viewerCount: 42 }),
        ],
        defaultChannelId: "default-channel",
      },
    });

    render(<LivePage />);

    // URL channel is selected — its viewer count renders in both the hero panel
    // and its dropdown option; the default channel only renders once (its option).
    // So URL-selected count appears strictly more than the default's.
    expect(screen.getAllByText(/99 viewers/).length).toBeGreaterThan(
      screen.queryAllByText(/42 viewers/).length,
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("falls back to the default channel when the ?channel= id is unknown, and drops the stale param", async () => {
    mockUseSearch.mockReturnValue({ channel: "no-such-channel" });
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);

    // The dropdown and the page agree on the default channel instead of a blank void.
    const selector = screen.getByRole("combobox", { name: "Select channel" });
    await waitFor(() => expect(selector).toHaveValue("channel-1"));
    expect(screen.getAllByText(/42 viewers/).length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: "Scheduled chat" })).toBeInTheDocument();
    expect(mockNavigate).toHaveBeenCalledWith({ search: {}, replace: true });
  });

  it("resolves an unknown ?channel= id only once the channel list has loaded", async () => {
    mockUseSearch.mockReturnValue({ channel: "no-such-channel" });
    mockUseLoaderData.mockReturnValue({ initial: null });
    let resolveList: (value: unknown) => void = () => {};
    mockApiGet.mockReturnValue(new Promise((resolve) => { resolveList = resolve; }));

    render(<LivePage />);

    // Nothing is known yet: the skeleton stays and the URL is left alone.
    expect(screen.getByRole("status", { name: "Loading channels" })).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();

    await act(async () => { resolveList(makeChannelList()); });

    expect(screen.getByRole("combobox", { name: "Select channel" })).toHaveValue("channel-1");
    expect(mockNavigate).toHaveBeenCalledWith({ search: {}, replace: true });
  });

  it("re-selects the default channel when the deep-linked channel leaves the list", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseSearch.mockReturnValue({ channel: "classics" });
    mockUseLoaderData.mockReturnValue({
      initial: {
        channels: [
          makeChannel({ id: "tv", name: "S/NC TV", viewerCount: 10 }),
          makeChannel({ id: "classics", name: "S/NC Classics", viewerCount: 20 }),
        ],
        defaultChannelId: "tv",
      },
    });
    // After the live-state event the list no longer carries the deep-linked channel.
    mockApiGet.mockResolvedValueOnce({
      channels: [makeChannel({ id: "tv", name: "S/NC TV", viewerCount: 10 })],
      defaultChannelId: "tv",
    });

    render(<LivePage />);
    expect(screen.getByRole("combobox", { name: "Select channel" })).toHaveValue("classics");

    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();
    act(() => source!.emitEvent("channel.live-state-changed", { channelId: "classics" }));

    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Select channel" })).toHaveValue("tv"),
    );
    expect(screen.queryByRole("option", { name: /S\/NC Classics/ })).toBeNull();
    expect(screen.getAllByText(/10 viewers/).length).toBeGreaterThan(0);
    expect(mockNavigate).toHaveBeenCalledWith({ search: {}, replace: true });
  });

  it("shows viewer count for selected channel", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList(),
    });

    render(<LivePage />);

    expect(screen.getAllByText(/42 viewers/).length).toBeGreaterThan(0);
  });

  it("shows singular 'viewer' for count of 1", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel({ viewerCount: 1 })],
      }),
    });

    render(<LivePage />);

    expect(screen.getAllByText(/1 viewer/).length).toBeGreaterThan(0);
  });

  it("shows LIVE indicator only for live channels", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel(liveOverrides())],
      }),
    });

    render(<LivePage />);

    expect(screen.getByText("LIVE")).toBeInTheDocument();
  });

  it("renders scheduled channels with the live player and scheduled chat", async () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList(),
    });

    render(<LivePage />);

    expect(screen.queryByText("LIVE")).toBeNull();
    expect(screen.getAllByText("Scheduled").length).toBeGreaterThan(0);
    expect(screen.queryByText("Off air.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Notify me" })).toBeNull();
    expect(screen.getByRole("region", { name: "Scheduled chat" })).toBeInTheDocument();
    await waitFor(() => expect(mockPlay).toHaveBeenCalledOnce());
    expect(mockPlay).toHaveBeenCalledWith(expect.objectContaining({
      id: "channel-1",
      contentType: "live",
      streamType: "live",
    }));
  });

  it("renders the designed standby and does not mount streaming UI when offline", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel({ hlsUrl: null, liveState: "offline" })],
      }),
    });

    render(<LivePage />);

    expect(screen.getByRole("region", { name: "S/NC Radio off air" })).toBeInTheDocument();
    expect(screen.getByText("Off air.")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByText("LIVE")).toBeNull();
  });

  it("shows a waiting chat state for scheduled channels without reconnect messaging", () => {
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);

    const scheduledChat = screen.getByRole("region", { name: "Scheduled chat" });
    expect(screen.getByText("Chat opens when S/NC Radio is live.")).toBeInTheDocument();
    expect(scheduledChat).toHaveTextContent(/^Chat\s*Chat opens when S\/NC Radio is live\.$/);
    // The channel bar's indicator is the one "Scheduled" label: the placeholder repeats no chip.
    expect(screen.getAllByText("Scheduled")).toHaveLength(1);
    expect(screen.queryByText("Reconnecting")).toBeNull();
  });

  it("updates the LIVE indicator from the refetched status after a live spine event", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });
    mockApiGet.mockClear();
    mockApiGet
      // The reconnect re-sync keeps the channel offline; the event refetch flips it live.
      .mockResolvedValueOnce(makeChannelList())
      .mockResolvedValueOnce({
        channels: [makeChannel(liveOverrides({ id: "channel-1" }))],
        defaultChannelId: "channel-1",
      });

    render(<LivePage />);
    expect(screen.queryByText("LIVE")).not.toBeInTheDocument();

    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();

    act(() => source!.emitConnected(["live"]));
    await waitFor(() => expect(mockApiGet).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("LIVE")).not.toBeInTheDocument();

    act(() =>
      source!.emitEvent("channel.live-state-changed", {
        channelId: "channel-1",
        live: true,
      }),
    );

    expect(await screen.findByText("LIVE")).toBeInTheDocument();
    expect(mockApiGet).toHaveBeenCalledTimes(2);
  });

  it("shows creator name for live channel with creator", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [
          makeChannel(liveOverrides({
            creator: {
              id: "creator-1",
              displayName: "Test Creator",
              handle: "test",
              avatarUrl: null,
            },
          })),
        ],
      }),
    });

    render(<LivePage />);

    expect(screen.getByText("Test Creator")).toBeInTheDocument();
  });

  it("does not show creator bar when channel has no creator", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel({ creator: null })] }),
    });

    render(<LivePage />);

    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows avatar when creator has avatarUrl", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [
          makeChannel(liveOverrides({
            creator: {
              id: "creator-1",
              displayName: "Test Creator",
              handle: "test",
              avatarUrl: "/api/creators/creator-1/avatar",
            },
          })),
        ],
      }),
    });

    render(<LivePage />);

    // Avatar has alt="" so role is "presentation" — query by src attribute
    const avatar = document.querySelector("img[src='/api/creators/creator-1/avatar']");
    expect(avatar).toBeInTheDocument();
  });

  it("lists all channels in the selector dropdown", () => {
    mockUseLoaderData.mockReturnValue({
      initial: {
        channels: [
          makeChannel({ id: "ch-1", name: "S/NC Radio", viewerCount: 10 }),
          makeChannel(liveOverrides({ id: "ch-2", name: "Live: Maya", viewerCount: 5 })),
        ],
        defaultChannelId: "ch-1",
      },
    });

    render(<LivePage />);

    expect(screen.getByRole("option", { name: /S\/NC Radio/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Live: Maya/ })).toBeInTheDocument();
  });

  it("does not show Also Live section (removed in channel model)", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList(),
    });

    render(<LivePage />);

    expect(screen.queryByText("Also Live")).toBeNull();
  });

  it("shows Now Playing for scheduled broadcast channels", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel({
          role: "broadcast",
          nowPlaying: {
            itemId: null,
            title: "Broadcast Film",
            year: null,
            director: null,
            duration: 90,
            elapsed: 10,
            remaining: 80,
          },
        })],
      }),
    });

    render(<LivePage />);

    expect(screen.getByText("Now Playing")).toBeInTheDocument();
    expect(screen.getByText("Broadcast Film")).toBeInTheDocument();
    expect(screen.queryByTestId("chat-provider")).toBeNull();
  });

  it("transitions scheduled playout to live creator without clearing the player", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });
    mockApiGet.mockResolvedValue(makeChannelList({
      channels: [makeChannel(liveOverrides())],
    }));

    render(<LivePage />);
    await waitFor(() => expect(mockPlay).toHaveBeenCalledOnce());
    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();

    act(() => source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" }));

    expect(await screen.findByText("LIVE")).toBeInTheDocument();
    expect(screen.getByTestId("chat-provider")).toBeInTheDocument();
    expect(mockClear).not.toHaveBeenCalled();
    expect(mockPlay).toHaveBeenCalledOnce();
  });

  it("holds the player and layout through three time-spaced offline observations", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);
    await waitFor(() => expect(mockPlay).toHaveBeenCalledOnce());
    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();
    let requestCount = 0;
    const observeOffline = async (isoTime: string) => {
      vi.setSystemTime(new Date(isoTime));
      requestCount += 1;
      mockApiGet.mockResolvedValueOnce(makeChannelList({
        channels: [makeChannel({
          liveState: "offline",
          nowPlaying: null,
          viewerCount: requestCount,
        })],
      }));
      await act(async () => {
        source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" });
        await Promise.resolve();
      });
      await waitFor(() => expect(mockApiGet).toHaveBeenCalledTimes(requestCount));
      await waitFor(() => {
        expect(screen.getAllByText(new RegExp(`${requestCount} viewers?`)).length).toBeGreaterThan(0);
      });
    };

    await observeOffline("2026-01-01T00:00:00Z");
    await observeOffline("2026-01-01T00:00:01Z");
    await observeOffline("2026-01-01T00:00:05Z");
    expect(screen.queryByText("Off air.")).toBeNull();
    expect(mockClear).not.toHaveBeenCalled();

    await observeOffline("2026-01-01T00:00:10Z");
    expect(await screen.findByText("Off air.")).toBeInTheDocument();
    await waitFor(() => expect(mockClear).toHaveBeenCalledOnce());
  });

  it("repeats the TV route identity on the portaled chat panel but not its target", async () => {
    const chatTarget = document.createElement("div");
    chatTarget.setAttribute("data-testid", "chat-target");
    document.body.append(chatTarget);
    mockChatPortalRef.current = chatTarget;
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(
      <RouteVoiceScope routeDefault="tv">
        <LivePage />
      </RouteVoiceScope>,
    );

    await waitFor(() => {
      expect(chatTarget.querySelector("#live-chat-panel")).toHaveAttribute("data-route", "tv");
    });
    expect(chatTarget).not.toHaveAttribute("data-route");

    chatTarget.remove();
  });
});

// ── Mobile Tab Bar Tests ──

describe("LivePage — MobileTabBar", () => {
  it("renders tablist with Info and Chat tabs when streaming", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    const tablist = screen.getByRole("tablist", { name: "Live page sections" });
    expect(tablist).toBeInTheDocument();

    const infoTab = screen.getByRole("tab", { name: "Info" });
    const chatTab = screen.getByRole("tab", { name: "Chat" });
    expect(infoTab).toBeInTheDocument();
    expect(chatTab).toBeInTheDocument();
  });

  it("Info tab is selected by default when streaming", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    const infoTab = screen.getByRole("tab", { name: "Info" });
    const chatTab = screen.getByRole("tab", { name: "Chat" });
    expect(infoTab).toHaveAttribute("aria-selected", "true");
    expect(chatTab).toHaveAttribute("aria-selected", "false");
  });

  it("clicking Chat tab calls setLiveMobileChatOpen with true", () => {
    mockSetLiveMobileChatOpen.mockClear();
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    const chatTab = screen.getByRole("tab", { name: "Chat" });
    fireEvent.click(chatTab);

    expect(mockSetLiveMobileChatOpen).toHaveBeenCalledWith(true);
  });

  it("resets mobile chat selection when a creator stream returns to scheduled playout", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });
    mockApiGet
      .mockResolvedValueOnce(makeChannelList())
      .mockResolvedValueOnce(makeChannelList({ channels: [makeChannel(liveOverrides())] }));

    render(<LivePage />);
    fireEvent.click(screen.getByRole("tab", { name: "Chat" }));
    expect(screen.getByRole("tab", { name: "Chat" })).toHaveAttribute("aria-selected", "true");
    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();

    act(() => source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" }));
    expect(await screen.findByRole("region", { name: "Scheduled chat" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();

    act(() => source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" }));
    expect(await screen.findByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Chat" })).toHaveAttribute("aria-selected", "false");
  });

  it("does not render tablist when offline (no channels)", () => {
    mockUseLoaderData.mockReturnValue({
      initial: { channels: [], defaultChannelId: null },
    });

    render(<LivePage />);

    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("does not render tablist while loading (initial is null)", () => {
    mockApiGet.mockReturnValue(new Promise(() => {}));
    mockUseLoaderData.mockReturnValue({ initial: null });

    render(<LivePage />);

    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("does not render tablist when channel has no hlsUrl (not streaming)", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel({ hlsUrl: null })],
      }),
    });

    render(<LivePage />);

    expect(screen.queryByRole("tablist")).toBeNull();
  });
});

// ── Desktop Layout Signal Tests ──
// The root layout and the player read these signals; jsdom cannot lay the grid out, so
// the contract is pinned as the calls the page makes for each airing state.

describe("LivePage — desktop layout signals", () => {
  it("names the page with an h1 that follows the selected channel", () => {
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Live — S/NC Radio");
  });

  it("names the page plainly while no channel is selected", () => {
    mockUseLoaderData.mockReturnValue({ initial: null });

    render(<LivePage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Live$/);
  });

  it("collapses the chat rail during scheduled playout, which opens no chat", () => {
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);

    expect(screen.getByRole("region", { name: "Scheduled chat" })).toBeInTheDocument();
    expect(mockSetChatCollapsed).toHaveBeenLastCalledWith(true);
  });

  it("keeps the chat rail for a live creator, whatever the saved preference", () => {
    localStorage.setItem("snc-live-layout", JSON.stringify({ chatCollapsed: true }));
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    try {
      render(<LivePage />);
      expect(mockSetChatCollapsed).toHaveBeenLastCalledWith(true);
      fireEvent.click(screen.getByRole("button", { name: "Show chat" }));
      expect(mockSetChatCollapsed).toHaveBeenLastCalledWith(false);
    } finally {
      localStorage.removeItem("snc-live-layout");
    }
  });

  it("collapses the chat rail again when a creator stream returns to scheduled playout", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });
    mockApiGet.mockResolvedValue(makeChannelList());

    render(<LivePage />);
    expect(mockSetChatCollapsed).toHaveBeenLastCalledWith(false);

    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();
    act(() => source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" }));

    await waitFor(() => expect(mockSetChatCollapsed).toHaveBeenLastCalledWith(true));
  });

  it("withdraws the player's LIVE badge during scheduled playout and restores it for a live creator", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });
    mockApiGet.mockResolvedValue(makeChannelList({
      channels: [makeChannel(liveOverrides())],
    }));

    render(<LivePage />);
    expect(mockSetLiveBadgeHidden).toHaveBeenLastCalledWith(true);

    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();
    act(() => source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" }));

    expect(await screen.findByText("LIVE")).toBeInTheDocument();
    await waitFor(() => expect(mockSetLiveBadgeHidden).toHaveBeenLastCalledWith(false));
  });

  it("withdraws the LIVE badge while a stream that ended is held before the off-air slate", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });
    mockApiGet.mockResolvedValue(makeChannelList({
      channels: [makeChannel({ ...liveOverrides(), liveState: "offline" })],
    }));

    render(<LivePage />);
    expect(mockSetLiveBadgeHidden).toHaveBeenLastCalledWith(false);

    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();
    await act(async () => {
      source!.emitEvent("channel.live-state-changed", { channelId: "channel-1" });
      await Promise.resolve();
    });

    // The player is still held (no OFF AIR yet) and the badge is already gone.
    expect(screen.queryByText("Off air.")).toBeNull();
    expect(mockClear).not.toHaveBeenCalled();
    expect(mockSetLiveBadgeHidden).toHaveBeenLastCalledWith(true);
  });

  it("renders the player controls inside the player's chrome layer, not in the route content", () => {
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);

    const routeContent = screen.getByRole("region", { name: "Scheduled chat" }).parentElement!;
    const theaterToggle = within(playerChrome).getByRole("button", { name: "Theater mode" });
    expect(playerChrome).toContainElement(theaterToggle);
    expect(routeContent).not.toContainElement(theaterToggle);
    // No chat during scheduled playout, so no chat toggle either.
    expect(within(playerChrome).queryByRole("button", { name: /chat/ })).toBeNull();
  });

  it("renders the chat toggle in the player's chrome layer for a live creator", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    expect(within(playerChrome).getByRole("button", { name: "Hide chat" })).toBeInTheDocument();
  });

  it("renders the theater overlay over the video box, aligned with its chrome layer", () => {
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });

    render(<LivePage />);
    fireEvent.click(within(playerChrome).getByRole("button", { name: "Theater mode" }));

    expect(within(playerChrome).getByRole("button", { name: "Theater mode" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(playerChrome).getByText("S/NC Radio")).toBeInTheDocument();
    expect(within(playerChrome).getByText("42 viewers")).toBeInTheDocument();
  });

  it("portals controls and TheaterOverlay immediately when GlobalPlayer expands and mounts its chrome layer", async () => {
    mockUseRealGlobalPlayer.current = true;
    localStorage.setItem("snc-live-layout", JSON.stringify({ theater: true, chatCollapsed: false }));
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel(liveOverrides({ name: "Live: Maya", viewerCount: 17 }))],
      }),
    });

    try {
      const { container } = render(
        <GlobalPlayerProvider>
          <GlobalPlayer />
          <LivePage />
        </GlobalPlayerProvider>,
      );

      // GlobalPlayer starts hidden (null) on initial render and mounts its chrome div only once
      // LivePage selects and plays the channel. Without any pointer or SSE event, controls and
      // the restored TheaterOverlay must portal into that newly mounted chrome layer.
      const expandedPlayer = container.querySelector<HTMLElement>('[data-presentation="expanded"]');
      expect(expandedPlayer).not.toBeNull();
      expect(within(expandedPlayer!).getByRole("button", { name: "Theater mode" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(within(expandedPlayer!).getByRole("button", { name: "Hide chat" })).toBeInTheDocument();
      expect(within(expandedPlayer!).getByText("Live: Maya")).toBeInTheDocument();
      expect(within(expandedPlayer!).getByText("17 viewers")).toBeInTheDocument();
    } finally {
      localStorage.removeItem("snc-live-layout");
    }
  });

  it("re-portals controls and TheaterOverlay when returning from collapsed mini-player to expanded", () => {
    mockUseRealGlobalPlayer.current = true;
    localStorage.setItem("snc-live-layout", JSON.stringify({ theater: true, chatCollapsed: false }));
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({
        channels: [makeChannel(liveOverrides({ name: "Live: Maya", viewerCount: 17 }))],
      }),
    });

    try {
      const { container, rerender } = render(
        <GlobalPlayerProvider>
          <GlobalPlayer />
          <LivePage />
        </GlobalPlayerProvider>,
      );

      // Navigate away from /live: LivePage unmounts while media stays playing in the collapsed mini-player.
      rerender(
        <GlobalPlayerProvider>
          <GlobalPlayer />
        </GlobalPlayerProvider>,
      );
      expect(container.querySelector('[data-presentation="collapsed"]')).not.toBeNull();

      // Return to /live: media is already loaded, so GlobalPlayer transitions collapsed -> expanded
      // without calling play(). LivePage must still re-render once the chrome div mounts.
      rerender(
        <GlobalPlayerProvider>
          <GlobalPlayer />
          <LivePage />
        </GlobalPlayerProvider>,
      );

      const expandedPlayer = container.querySelector<HTMLElement>('[data-presentation="expanded"]');
      expect(expandedPlayer).not.toBeNull();
      expect(within(expandedPlayer!).getByRole("button", { name: "Theater mode" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(within(expandedPlayer!).getByRole("button", { name: "Hide chat" })).toBeInTheDocument();
      expect(within(expandedPlayer!).getByText("Live: Maya")).toBeInTheDocument();
      expect(within(expandedPlayer!).getByText("17 viewers")).toBeInTheDocument();
    } finally {
      localStorage.removeItem("snc-live-layout");
    }
  });
});

// ── Desktop Control Icon Tests ──

describe("LivePage — desktop control icons", () => {
  it("theater toggle renders an svg icon (not a Unicode glyph) when not in theater mode", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    const button = screen.getByRole("button", { name: "Theater mode" });
    expect(button.querySelector("svg")).toBeTruthy();
    expect(button.textContent).not.toContain("⤢"); // ⤢
    expect(button.textContent).not.toContain("✕"); // ✕
  });

  it("chat toggle renders an svg icon (not a Unicode glyph) when chat is visible", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    const button = screen.getByRole("button", { name: "Hide chat" });
    expect(button.querySelector("svg")).toBeTruthy();
    expect(button.textContent).not.toContain("→"); // →
    expect(button.textContent).not.toContain("←"); // ←
  });

  it("chat toggle renders an svg icon after collapse (Show chat label)", () => {
    mockUseLoaderData.mockReturnValue({
      initial: makeChannelList({ channels: [makeChannel(liveOverrides())] }),
    });

    render(<LivePage />);

    // Collapse chat
    const hideButton = screen.getByRole("button", { name: "Hide chat" });
    fireEvent.click(hideButton);

    const showButton = screen.getByRole("button", { name: "Show chat" });
    expect(showButton.querySelector("svg")).toBeTruthy();
    expect(showButton.textContent).not.toContain("←"); // ←
  });

  it("re-fetches the channel list when a live spine event arrives", async () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    FakeEventSource.reset();
    mockUseLoaderData.mockReturnValue({ initial: makeChannelList() });
    // Seeded from SSR, so no immediate poll — refetch count starts clean.
    mockApiGet.mockClear();

    render(<LivePage />);

    const source = FakeEventSource.instances.at(-1);
    expect(source).toBeDefined();

    // Connect (re-sync on open) + a live-state change both trigger a re-fetch.
    act(() => source!.emitConnected(["live"]));
    act(() =>
      source!.emitEvent("channel.live-state-changed", {
        channelId: "channel-1",
        live: true,
      }),
    );

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenCalledWith("/api/streaming/status");
    });

    vi.unstubAllGlobals();
  });
});
