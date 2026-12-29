import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
// Referenced from the lazily invoked MediaPlayer mock factory below, so it runs after this import.
import { useEffect as mockPlayerEffect } from "react";

import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted mocks ──

const mockClear = vi.hoisted(() => vi.fn());
const mockUseGlobalPlayer = vi.hoisted(() => vi.fn());
const mockApiGet = vi.hoisted(() => vi.fn());
const mockNavigate = vi.hoisted(() => vi.fn());
// When set, the mocked player throws while rendering, standing in for a failed chunk subtree.
const mockPlayerThrows = vi.hoisted(() => ({ current: false }));
// Mount / unmount counts of the mocked MediaPlayer: a re-keyed player unmounts and mounts again.
const mockPlayerLifecycles = vi.hoisted(() => ({ mounts: 0, unmounts: 0 }));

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
    src,
    children,
    onCanPlay,
    onError,
    crossOrigin,
  }: {
    src: unknown;
    children: React.ReactNode;
    onCanPlay?: () => void;
    onError?: () => void;
    crossOrigin?: string;
  }) => {
    if (mockPlayerThrows.current) throw new Error("chunk subtree failed");
    // Counts real mounts, not renders, so a test can tell a re-keyed player from a re-render.
    mockPlayerEffect(() => {
      mockPlayerLifecycles.mounts += 1;
      return () => {
        mockPlayerLifecycles.unmounts += 1;
      };
    }, []);
    return (
      <div data-testid="media-player" data-src={typeof src === "string" ? src : String((src as { src?: string } | null)?.src)} data-cross-origin={crossOrigin}>
        <button data-testid="fire-can-play" onClick={() => onCanPlay?.()} />
        <button data-testid="fire-error" onClick={() => onError?.()} />
        {children}
      </div>
    );
  },
  MediaProvider: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="media-provider">{children}</div>
  ),
  Track: (props: { src: string; kind: string; label: string; lang: string; default: boolean }) => (
    <div
      data-testid="caption-track"
      data-src={props.src}
      data-kind={props.kind}
      data-label={props.label}
      data-lang={props.lang}
      data-default={String(props.default)}
    />
  ),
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

// The lazily imported chunk, by the specifier the guard uses, for tests that control its loading.
const INNER_CHUNK = "../../../src/components/media/global-player-inner.js";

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

/** A second channel: same shape, different item, so a switch exercises the item-keyed reset. */
const SECOND_LIVE_MEDIA: MediaMetadata = {
  ...LIVE_MEDIA,
  id: "live-channel-2",
  title: "Second Stream",
  source: { src: "https://example.com/second.m3u8", type: "application/x-mpegurl" },
  contentUrl: "/live/live-channel-2",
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
    mockPlayerLifecycles.mounts = 0;
    mockPlayerLifecycles.unmounts = 0;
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

  it("renders WebVTT captions for on-demand video but not audio", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext({
      ...VIDEO_MEDIA,
      captionsUrl: "/api/content/video-1/captions?v=1",
      captionsLanguage: "en-US",
    }, "expanded").ctx);
    const { rerender } = render(<GlobalPlayer />);

    expect(await screen.findByTestId("caption-track")).toHaveAttribute("data-src", "/api/content/video-1/captions?v=1");
    expect(screen.getByTestId("caption-track")).toHaveAttribute("data-kind", "captions");
    expect(screen.getByTestId("caption-track")).toHaveAttribute("data-label", "English");
    expect(screen.getByTestId("caption-track")).toHaveAttribute("data-lang", "en-US");
    expect(screen.getByTestId("caption-track")).toHaveAttribute("data-default", "false");

    mockUseGlobalPlayer.mockReturnValue(makeContext(AUDIO_MEDIA, "expanded").ctx);
    rerender(<GlobalPlayer />);
    expect(screen.queryByTestId("caption-track")).toBeNull();
  });

  it("uses anonymous CORS for isolated-origin media, never credentialed CORS", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "expanded").ctx);
    render(<GlobalPlayer />);

    const player = await screen.findByTestId("media-player");
    expect(player).toHaveAttribute("data-cross-origin", "");
    expect(player).not.toHaveAttribute("data-cross-origin", "use-credentials");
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

  // ── Channel switch: no re-suspension, no one-frame collapse ──

  it("switches to a second item with the loading frame set on the very first commit, keeping the resolved chunk mounted and re-keying only the player", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    const { rerender, container } = render(<GlobalPlayer />);
    await settlePlayerChunk();
    fireEvent.click(screen.getByTestId("fire-can-play"));

    // Ready: no skeleton, no pending frame, one player mounted for the first item.
    // (CSS-module classes are hashed here, so the pending frame is read by class-name substring.)
    const frame = () => container.querySelector("[data-presentation]")!;
    const hasPendingFrame = () => /pendingFrame/.test(frame().className);
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
    expect(hasPendingFrame()).toBe(false);
    expect(screen.getByTestId("media-player")).toHaveAttribute("data-src", "https://example.com/live.m3u8");
    expect(mockPlayerLifecycles).toMatchObject({ mounts: 1, unmounts: 0 });

    // Switch the channel. Everything below is asserted synchronously on that first commit.
    mockUseGlobalPlayer.mockReturnValue(makeContext(SECOND_LIVE_MEDIA, "expanded").ctx);
    rerender(<GlobalPlayer />);

    // The new item reads as loading on its first frame: the 16:9 pending frame and the skeleton
    // are already there, so the live layout's height never dips.
    expect(screen.getByRole("status", { name: "Loading stream" })).toBeTruthy();
    expect(hasPendingFrame()).toBe(true);
    // The resolved chunk stayed mounted — a re-suspended lazy slot would render its null fallback
    // here and the player would be gone until the import settled — while the player itself was
    // re-keyed for the new source.
    expect(screen.getByTestId("media-player")).toHaveAttribute("data-src", "https://example.com/second.m3u8");
    expect(mockPlayerLifecycles).toMatchObject({ mounts: 2, unmounts: 1 });

    // The new item's can-play clears the loading state again.
    fireEvent.click(screen.getByTestId("fire-can-play"));
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
    expect(hasPendingFrame()).toBe(false);
  });

  it("reads as loading on the first commit when a ready player is cleared and another item replaces it", async () => {
    mockUseGlobalPlayer.mockReturnValue(makeContext(VIDEO_MEDIA, "expanded").ctx);
    const { rerender } = render(<GlobalPlayer />);
    await settlePlayerChunk();
    fireEvent.click(screen.getByTestId("fire-can-play"));
    expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();

    // Clear (nothing rendered), then play another item: the stale "ready" never carries over.
    mockUseGlobalPlayer.mockReturnValue(makeContext(null, "hidden").ctx);
    rerender(<GlobalPlayer />);
    expect(screen.queryByTestId("media-player")).toBeNull();
    mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
    rerender(<GlobalPlayer />);

    expect(screen.getByRole("status", { name: "Loading stream" })).toBeTruthy();
  });

  // ── Chunk failure: confined to the player box, never the page ──

  it("mounts the player when its chunk settles after the first render had already suspended, instead of suspending forever", async () => {
    // A real download is still pending on the first render, so the lazy player chunk suspends
    // inside the guard and the frame holds the skeleton. The chunk then arrives a few ticks later,
    // as a real one does — not synchronously inside `act`, which never suspends.
    let release!: () => void;
    const download = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chunk = { requests: 0 };
    vi.doMock(INNER_CHUNK, async (importOriginal) => {
      chunk.requests += 1;
      await download;
      return importOriginal<typeof import("../../../src/components/media/global-player-inner.js")>();
    });
    try {
      mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
      // Earlier tests already mounted this module's GlobalPlayer and settled its lazy wrapper; the
      // module registry is cleared and the guard re-imported, so the fresh component's own state
      // builds a new wrapper, and the deferred mock answers that one's import.
      vi.resetModules();
      const { GlobalPlayer: FreshGlobalPlayer } = await import("../../../src/components/media/global-player.js");
      render(<FreshGlobalPlayer />);

      // Suspended on a pending download: the frame holds the skeleton and no player is mounted.
      expect(screen.getByRole("status", { name: "Loading stream" })).toBeTruthy();
      await vi.waitFor(() => {
        expect(chunk.requests).toBe(1);
      });
      expect(screen.queryByTestId("media-player")).toBeNull();

      // The download lands on a later macrotask, and React retries the suspended tree from scratch.
      await act(async () => {
        release();
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 0);
        });
      });

      // A wrapper created in a component that suspends on its own first render would never commit:
      // React discards that render's state, and every retry rebuilds it uninitialized and suspends
      // again. It is GlobalPlayer's own state, and the guard never suspends, so it committed while
      // the chunk was still downloading and the retry reads the one wrapper that has settled. The
      // player mounts, and the chunk was requested exactly once.
      expect(await screen.findByTestId("media-player")).toHaveAttribute(
        "data-src",
        "https://example.com/live.m3u8",
      );
      expect(chunk.requests).toBe(1);
      expect(mockPlayerLifecycles).toMatchObject({ mounts: 1, unmounts: 0 });

      // The freshly loaded player drives the overlay lifecycle like any first load.
      fireEvent.click(screen.getByTestId("fire-can-play"));
      expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
    } finally {
      vi.doUnmock(INNER_CHUNK);
      vi.resetModules();
    }
  });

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

  it("re-requests a player chunk whose import rejected: React.lazy caches the rejection, the retry key does not", async () => {
    // The chunk download fails and keeps failing until it is fixed. React re-runs a lazy
    // initializer on each render retry, so the mock answers every call in the failed window with a
    // rejection; React.lazy then holds that rejected promise for the life of the component.
    const chunk = { available: false, loads: 0, rejections: 0 };
    vi.doMock(INNER_CHUNK, async (importOriginal) => {
      if (!chunk.available) {
        chunk.rejections += 1;
        throw new Error("Failed to fetch dynamically imported module");
      }
      chunk.loads += 1;
      return importOriginal<typeof import("../../../src/components/media/global-player-inner.js")>();
    });
    try {
      mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
      // Earlier tests already evaluated the guard and its chunk; the registry is cleared and the
      // guard re-imported so this is the import the mock answers.
      vi.resetModules();
      const { GlobalPlayer: FreshGlobalPlayer } = await import("../../../src/components/media/global-player.js");
      const { container } = render(<FreshGlobalPlayer />);

      // The rejection stays inside the player's error boundary: the frame holds, the overlay shows,
      // and the real chunk was never loaded.
      expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
      expect(container.querySelector('[data-presentation="expanded"]')).not.toBeNull();
      expect(screen.queryByTestId("media-player")).toBeNull();
      expect(chunk.rejections).toBeGreaterThan(0);
      expect(chunk.loads).toBe(0);

      // The chunk is fixed; Try again remounts the slot, so a fresh lazy initializer runs, reaches
      // the module this time and the player arrives.
      chunk.available = true;
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(screen.getByRole("status", { name: "Loading stream" })).toBeTruthy();

      expect(await screen.findByTestId("media-player")).toBeTruthy();
      expect(chunk.loads).toBe(1);
      expect(screen.queryByRole("alert")).toBeNull();

      // The freshly loaded player drives the overlay lifecycle like any first load.
      fireEvent.click(screen.getByTestId("fire-can-play"));
      expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
    } finally {
      vi.doUnmock(INNER_CHUNK);
      vi.resetModules();
    }
  });

  it("remounts a failed chunk boundary on a channel switch, without waiting for Try again", async () => {
    // The chunk download fails for the first channel. React.lazy caches that rejection for the
    // life of its boundary, which then renders nothing; only remounting it re-requests the chunk.
    const chunk = { available: false, loads: 0, rejections: 0 };
    vi.doMock(INNER_CHUNK, async (importOriginal) => {
      if (!chunk.available) {
        chunk.rejections += 1;
        throw new Error("Failed to fetch dynamically imported module");
      }
      chunk.loads += 1;
      return importOriginal<typeof import("../../../src/components/media/global-player-inner.js")>();
    });
    try {
      mockUseGlobalPlayer.mockReturnValue(makeContext(LIVE_MEDIA, "expanded").ctx);
      vi.resetModules();
      const { GlobalPlayer: FreshGlobalPlayer } = await import("../../../src/components/media/global-player.js");
      const { rerender } = render(<FreshGlobalPlayer />);

      // The first channel's chunk failed: the overlay shows and the real chunk was never loaded.
      expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
      expect(screen.queryByTestId("media-player")).toBeNull();
      expect(chunk.rejections).toBeGreaterThan(0);
      expect(chunk.loads).toBe(0);

      // The chunk is fixed, and the listener switches straight to a second channel: Try again is
      // never pressed. The switch itself must remount the boundary, so the cached rejection dies
      // with the old instance. On that first commit the overlay is gone and the frame is loading.
      chunk.available = true;
      mockUseGlobalPlayer.mockReturnValue(makeContext(SECOND_LIVE_MEDIA, "expanded").ctx);
      rerender(<FreshGlobalPlayer />);

      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByRole("status", { name: "Loading stream" })).toBeTruthy();

      // A fresh lazy initializer ran and reached the module: the second channel's player arrives
      // instead of the frame hanging on a skeleton above a boundary that renders nothing.
      expect(await screen.findByTestId("media-player")).toHaveAttribute(
        "data-src",
        "https://example.com/second.m3u8",
      );
      expect(chunk.loads).toBe(1);
      expect(screen.queryByRole("alert")).toBeNull();

      // The newly loaded player drives the second item's overlay lifecycle like any first load.
      fireEvent.click(screen.getByTestId("fire-can-play"));
      expect(screen.queryByRole("status", { name: "Loading stream" })).toBeNull();
    } finally {
      vi.doUnmock(INNER_CHUNK);
      vi.resetModules();
    }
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
