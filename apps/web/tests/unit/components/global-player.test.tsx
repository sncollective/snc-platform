import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted mocks ──

const mockClear = vi.hoisted(() => vi.fn());
const mockUseGlobalPlayer = vi.hoisted(() => vi.fn());
const mockApiGet = vi.hoisted(() => vi.fn());
const mockNavigate = vi.hoisted(() => vi.fn());
// When set, the mocked player throws while rendering, standing in for a failed chunk subtree.
const mockPlayerThrows = vi.hoisted(() => ({ current: false }));

vi.mock("../../../src/contexts/global-player-context.js", () => ({
  useGlobalPlayer: mockUseGlobalPlayer,
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useNavigate: () => mockNavigate }),
);

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
}));

vi.mock("@vidstack/react", () => ({
  MediaPlayer: ({
    children,
    onCanPlay,
    onError,
  }: {
    children: React.ReactNode;
    onCanPlay?: () => void;
    onError?: () => void;
  }) => {
    if (mockPlayerThrows.current) throw new Error("chunk subtree failed");
    return (
      <div data-testid="media-player">
        <button data-testid="fire-can-play" onClick={() => onCanPlay?.()} />
        <button data-testid="fire-error" onClick={() => onError?.()} />
        {children}
      </div>
    );
  },
  MediaProvider: () => <div data-testid="media-provider" />,
}));

vi.mock("@vidstack/react/player/layouts/default", () => ({
  DefaultAudioLayout: () => <div data-testid="audio-layout" />,
  // Records which slots the player filled, so tests can read the layout configuration.
  DefaultVideoLayout: ({ slots }: { slots?: Record<string, unknown> }) => (
    <div
      data-testid="video-layout"
      data-slots={slots === undefined ? "" : Object.keys(slots).sort().join(",")}
    />
  ),
  defaultLayoutIcons: {},
}));

// ── Import after mocks ──

import { GlobalPlayer } from "../../../src/components/media/global-player.js";
import type {
  GlobalPlayerState,
  MediaMetadata,
} from "../../../src/contexts/global-player-context.js";

// ── Fixtures ──

const AUDIO_MEDIA: MediaMetadata = {
  id: "track-1",
  contentType: "audio",
  title: "Test Song",
  artist: "Test Artist",
  posterUrl: "/cover.jpg",
  source: { src: "/audio.mp3", type: "audio/mpeg" },
  streamType: "on-demand",
  contentUrl: "/content/track-1",
};

const VIDEO_MEDIA: MediaMetadata = {
  id: "video-1",
  contentType: "video",
  title: "Test Video",
  artist: "Test Creator",
  posterUrl: null,
  source: { src: "/video.mp4", type: "video/mp4" },
  streamType: "on-demand",
  contentUrl: "/content/video-1",
};

const LIVE_MEDIA: MediaMetadata = {
  id: "live-channel-1",
  contentType: "live",
  title: "Live Stream",
  artist: "Live Creator",
  posterUrl: null,
  source: { src: "https://example.com/live.m3u8", type: "application/x-mpegurl" },
  streamType: "live",
  contentUrl: "/live/live-channel-1",
};

// ── Helpers ──

/**
 * Waits for the lazily imported Vidstack chunk to land. `act(async)` cannot wait out a suspended
 * `React.lazy` (React keeps the act queue open until the thenable settles), so tests that drive
 * timers or fire player events settle the chunk first; `vi.waitFor` also advances fake timers.
 */
async function settlePlayerChunk(): Promise<void> {
  await vi.waitFor(() => {
    expect(screen.getByTestId("media-player")).toBeTruthy();
  });
}

function makeContext(
  media: MediaMetadata | null,
  presentation: "expanded" | "collapsed" | "hidden",
  shouldAutoPlay = false,
  stateOverrides: Partial<GlobalPlayerState> = {},
) {
  const setPlayerChrome = vi.fn<(el: HTMLDivElement | null) => void>();
  return {
    ctx: {
      state: { media, activeDetailId: null, shouldAutoPlay, ...stateOverrides },
      presentation,
      actions: { play: vi.fn(), clear: mockClear, setActiveDetail: vi.fn() },
      playerChrome: null as HTMLDivElement | null,
      setPlayerChrome,
    },
    setPlayerChrome,
  };
}

// ── Tests ──

describe("GlobalPlayer", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockClear.mockReset();
    mockPlayerThrows.current = false;
    mockApiGet.mockReset().mockResolvedValue({
      channels: [{ id: LIVE_MEDIA.id, liveState: "live-creator" }],
      defaultChannelId: LIVE_MEDIA.id,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing when no media", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(null, "hidden").ctx);
    const { container } = render(<GlobalPlayer />);
    expect(container.firstChild).toBeNull();
  });

  it("renders with expanded class when presentation is expanded", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "expanded").ctx);
    const { container } = render(<GlobalPlayer />);

    // Dynamic import resolves asynchronously in the effect; player renders after modules load
    // The container should have the player wrapper div
    const wrapper = container.firstChild as HTMLElement | null;
    if (wrapper) {
      expect(wrapper.getAttribute("data-presentation")).toBe("expanded");
    }
  });

  it("wears the route voice the root layout hands it, so the live frame resolves the TV radius", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    const { container } = render(<GlobalPlayer routeVoiceAttributes={{ "data-route": "tv" }} />);

    // The frame radius is the route-resolved `--radius-md`: TV's 2px inside this scope.
    expect(container.firstChild).toHaveAttribute("data-route", "tv");
  });

  it("carries no route voice of its own outside the live layout", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "collapsed").ctx);
    const { container } = render(<GlobalPlayer />);

    expect(container.firstChild).not.toHaveAttribute("data-route");
  });

  it("renders with collapsedBar class for collapsed audio", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "collapsed").ctx);
    const { container } = render(<GlobalPlayer />);
    const wrapper = container.firstChild as HTMLElement | null;
    if (wrapper) {
      expect(wrapper.getAttribute("data-presentation")).toBe("collapsed");
    }
  });

  it("renders with collapsedOverlay for collapsed video", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "collapsed").ctx);
    const { container } = render(<GlobalPlayer />);
    const wrapper = container.firstChild as HTMLElement | null;
    if (wrapper) {
      expect(wrapper.getAttribute("data-presentation")).toBe("collapsed");
    }
  });

  it("renders close button in collapsed mode", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "collapsed").ctx);
    render(<GlobalPlayer />);
    expect(screen.getByRole("button", { name: "Close player" })).toBeTruthy();
  });

  it("calls clear when close button is clicked", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "collapsed").ctx);
    render(<GlobalPlayer />);
    const closeBtn = screen.getByRole("button", { name: "Close player" });
    fireEvent.click(closeBtn);
    expect(mockClear).toHaveBeenCalledOnce();
  });

  it("does not render close button in expanded mode", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);
    expect(screen.queryByRole("button", { name: "Close player" })).toBeNull();
  });

  it("'Go to content' stays a real link but follows an internal path through the router, not a reload", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "collapsed").ctx);
    render(<GlobalPlayer />);

    const link = screen.getByRole("link", { name: "Go to content" });
    expect(link).toHaveAttribute("href", "/content/track-1");

    const leftClick = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    fireEvent(link, leftClick);

    expect(leftClick.defaultPrevented).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith({ href: "/content/track-1" });
  });

  it("leaves a modified click on 'Go to content' to the browser", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "collapsed").ctx);
    render(<GlobalPlayer />);

    const cmdClick = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, metaKey: true });
    fireEvent(screen.getByRole("link", { name: "Go to content" }), cmdClick);

    expect(cmdClick.defaultPrevented).toBe(false);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  // ── Skeleton and error overlay tests ──

  it("shows skeleton on mount for live/video media (expanded)", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);

    // Skeleton present on mount (status starts as "loading")
    const skeleton = await screen.findByRole("status", { name: "Loading stream" });
    expect(skeleton).toBeTruthy();

    // After canPlay fires, skeleton should disappear
    const fireCanPlay = await screen.findByTestId("fire-can-play");
    fireEvent.click(fireCanPlay);
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
  });

  it("shows error overlay after onError fires; skeleton absent", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);

    // Skeleton is initially visible
    await screen.findByRole("status", { name: "Loading stream" });

    // The player arrives with the lazily imported chunk
    const fireError = await screen.findByTestId("fire-error");
    fireEvent.click(fireError);

    // Error overlay present
    const alert = screen.getByRole("alert");
    expect(alert).toBeTruthy();
    expect(alert.textContent).toContain("Try again");

    // Skeleton gone
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
  });

  it("clicking Try again resets to loading state", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);

    // Wait for media player to mount
    await screen.findByTestId("media-player");

    // Trigger error
    fireEvent.click(screen.getByTestId("fire-error"));
    expect(screen.getByRole("alert")).toBeTruthy();

    // Click Try again
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    // Error overlay gone, skeleton back
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status", { name: "Loading stream" })).toBeTruthy();
  });

  it("audio media shows no skeleton and no error overlay", () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);

    // No skeleton
    expect(screen.queryByLabelText("Loading stream")).toBeNull();
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
    // No error overlay
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // ── Chunk failure: confined to the player box, never the page ──

  it("keeps a failed player chunk inside the player's error overlay, and Try again remounts the player", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    mockPlayerThrows.current = true;
    const { container } = render(<GlobalPlayer />);

    // The error never escapes to the route's error boundary: the frame stays, the overlay shows.
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
    expect(container.querySelector('[data-presentation="expanded"]')).not.toBeNull();
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();

    mockPlayerThrows.current = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByTestId("media-player")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not run a competing offline poller while expanded", async () => {
    vi.useFakeTimers();
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);
    await settlePlayerChunk();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    expect(mockApiGet).not.toHaveBeenCalled();
    expect(mockClear).not.toHaveBeenCalled();
  });

  it("clears a collapsed live player after three offline observations", async () => {
    vi.useFakeTimers();
    mockApiGet.mockResolvedValue({
      channels: [{ id: LIVE_MEDIA.id, liveState: "offline" }],
      defaultChannelId: LIVE_MEDIA.id,
    });
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "collapsed").ctx);
    render(<GlobalPlayer />);
    await settlePlayerChunk();

    for (let miss = 0; miss < 2; miss++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(mockClear).not.toHaveBeenCalled();
    }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(mockApiGet).toHaveBeenCalledTimes(3);
    expect(mockClear).toHaveBeenCalledOnce();
  });

  // ── Chrome layer: where the live page portals its controls ──

  it("mounts the chrome layer only while expanded, and registers it via setPlayerChrome", () => {
    const { ctx, setPlayerChrome } = makeContext(LIVE_MEDIA, "expanded");
    mockUseGlobalPlayer.mockReturnValue(ctx);
    const { container, rerender } = render(<GlobalPlayer />);

    // The callback ref receives the chrome layer inside the player box, after Vidstack's own overlays.
    expect(setPlayerChrome).toHaveBeenCalledTimes(1);
    const chrome = setPlayerChrome.mock.calls[0]?.[0] ?? null;
    expect(chrome).toBeInstanceOf(HTMLDivElement);
    expect(container.firstChild).toContainElement(chrome);
    expect(container.querySelector("[data-presentation]")!.lastElementChild).toBe(chrome);

    mockUseGlobalPlayer.mockReturnValue({ ...ctx, presentation: "collapsed" });
    rerender(<GlobalPlayer />);
    expect(container.querySelector(".chrome")).toBeNull();
    expect(setPlayerChrome).toHaveBeenCalledTimes(2);
    expect(setPlayerChrome.mock.calls.at(-1)?.[0]).toBeNull();
  });

  // ── LIVE badge ──
  // Scheduled playout is a live HLS stream (no timeline, live edge) but not a creator
  // broadcast; the live page withdraws the red LIVE badge for it through `liveBadgeHidden`.

  it("drops Vidstack's LIVE button for a live stream while the live badge is withdrawn", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded", false, { liveBadgeHidden: true }).ctx);
    render(<GlobalPlayer />);

    expect(await screen.findByTestId("video-layout")).toHaveAttribute("data-slots", "liveButton,timeSlider");
  });

  it("keeps Vidstack's LIVE button for a live broadcast", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);

    expect(await screen.findByTestId("video-layout")).toHaveAttribute("data-slots", "timeSlider");
  });

  it("leaves the video layout unslotted for on-demand media", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "expanded", false, { liveBadgeHidden: true }).ctx);
    render(<GlobalPlayer />);

    expect(await screen.findByTestId("video-layout")).toHaveAttribute("data-slots", "");
  });

  it("resets collapsed offline misses when the channel returns on air", async () => {
    vi.useFakeTimers();
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "collapsed").ctx);
    render(<GlobalPlayer />);
    await settlePlayerChunk();

    for (const liveState of ["offline", "offline", "live-creator", "offline", "offline"]) {
      mockApiGet.mockResolvedValueOnce({
        channels: [{ id: LIVE_MEDIA.id, liveState }],
        defaultChannelId: LIVE_MEDIA.id,
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
    }

    expect(mockClear).not.toHaveBeenCalled();
  });
});
