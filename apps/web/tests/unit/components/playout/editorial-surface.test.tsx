import { afterEach, describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  ChannelContent,
  ChannelQueueStatus,
  PoolCandidate,
} from "@snc/shared";

import { FakeEventSource } from "../../../helpers/fake-event-source.js";
import { SpineProvider } from "../../../../src/contexts/spine-context.js";

// ── Fixtures ──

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

function makeMockPoolCandidate(
  overrides?: Partial<PoolCandidate>,
): PoolCandidate {
  return {
    id: "item_002",
    sourceType: "playout",
    title: "Nosferatu",
    duration: 6000,
    creator: null,
    ...overrides,
  };
}

const UPCOMING_ENTRY = {
  id: "entry_002",
  channelId: "ch_playout_1",
  playoutItemId: "item_002",
  contentId: null,
  sourceType: "playout" as const,
  position: 1,
  status: "queued" as const,
  pushedToLiquidsoap: false,
  createdAt: "2026-01-01T00:00:00Z",
  title: "Nosferatu",
  duration: 6000,
};

// ── Hoisted Mocks ──

const {
  mockFetchChannelQueue,
  mockFetchChannelContent,
  mockSkipChannelTrack,
  mockInsertQueueItem,
  mockRemoveQueueItem,
  mockAssignChannelContent,
  mockRemoveChannelContent,
  mockSearchAvailableContent,
  mockStartUpload,
  mockCreatePlayoutItem,
} = vi.hoisted(() => ({
  mockFetchChannelQueue: vi.fn(),
  mockFetchChannelContent: vi.fn(),
  mockSkipChannelTrack: vi.fn(),
  mockInsertQueueItem: vi.fn(),
  mockRemoveQueueItem: vi.fn(),
  mockAssignChannelContent: vi.fn(),
  mockRemoveChannelContent: vi.fn(),
  mockSearchAvailableContent: vi.fn(),
  mockStartUpload: vi.fn(),
  mockCreatePlayoutItem: vi.fn(),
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
}));

vi.mock("../../../../src/lib/playout.js", () => ({
  createPlayoutItem: mockCreatePlayoutItem,
  retryPlayoutIngest: vi.fn(),
}));

vi.mock("../../../../src/contexts/upload-context.js", () => ({
  useUpload: () => ({
    state: { activeUploads: [], isUploading: false, isExpanded: false },
    actions: { startUpload: mockStartUpload },
  }),
}));

// Component under test — imported after mocks are registered.
import { EditorialSurface } from "../../../../src/components/playout/editorial-surface.js";
import {
  EditorialApiProvider,
  ADMIN_EDITORIAL_API,
} from "../../../../src/components/playout/editorial-api.js";

// ── Render helper ──

const ALL_CAPS = {
  channelCrud: true,
  broadcastBanner: true,
  channelTabs: true,
  canCreateContent: true,
} as const;

// `useEditorialApi` now fail-closes when no provider wraps the surface, so the
// isolated render must supply one. The admin bundle is the `playout-channels.ts`
// module mocked above, so the injected fetchers resolve to exactly those mocks.
function makeSurface(
  props?: Partial<React.ComponentProps<typeof EditorialSurface>>,
) {
  return (
    <SpineProvider
      topics={["playout"]}
      eventSourceCtor={FakeEventSource as unknown as typeof EventSource}
    >
      <EditorialApiProvider api={ADMIN_EDITORIAL_API}>
        <EditorialSurface
          channelId="ch_playout_1"
          spineTopic="playout"
          capabilities={ALL_CAPS}
          {...props}
        />
      </EditorialApiProvider>
    </SpineProvider>
  );
}

function renderSurface(
  props?: Partial<React.ComponentProps<typeof EditorialSurface>>,
) {
  return render(makeSurface(props));
}

/** Create an item with a file and expose the background upload's completion callback. */
async function prepareUpload() {
  const user = userEvent.setup();
  const view = renderSurface();
  await waitFor(() => expect(mockFetchChannelContent).toHaveBeenCalledWith("ch_playout_1"));

  await user.click(screen.getByRole("button", { name: "+ Create New" }));
  await user.upload(
    screen.getByLabelText("Source File"),
    new File(["video"], "nosferatu.mp4", { type: "video/mp4" }),
  );
  await user.click(screen.getByRole("button", { name: "Add Content" }));
  await waitFor(() => expect(mockStartUpload).toHaveBeenCalled());

  const onComplete = mockStartUpload.mock.calls[0]?.[0]?.onComplete as
    | ((key: string) => void)
    | undefined;
  if (!onComplete) throw new Error("upload completion callback was not registered");
  return { view, onComplete };
}

// ── Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  FakeEventSource.reset();
  mockFetchChannelQueue.mockResolvedValue(makeMockQueueStatus());
  mockFetchChannelContent.mockResolvedValue({ items: [makeMockChannelContent()] });
  mockSkipChannelTrack.mockResolvedValue(undefined);
  mockInsertQueueItem.mockResolvedValue(undefined);
  mockRemoveQueueItem.mockResolvedValue(undefined);
  mockAssignChannelContent.mockResolvedValue(undefined);
  mockRemoveChannelContent.mockResolvedValue(undefined);
  mockSearchAvailableContent.mockResolvedValue({ items: [makeMockPoolCandidate()] });
  mockCreatePlayoutItem.mockResolvedValue({
    id: "item_new",
    title: "Nosferatu",
    year: null,
    director: null,
    duration: null,
    sourceWidth: null,
    sourceHeight: null,
    processingStatus: "processing",
    position: 0,
    enabled: true,
    renditions: {},
    hasSubtitles: false,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Tests ──

describe("EditorialSurface — channel-scoped body", () => {
  it("renders Now Playing / Queue / Content Pool sections", async () => {
    renderSurface();
    expect(screen.getByRole("heading", { name: "Now Playing" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Queue" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Content Pool/ })).toBeInTheDocument();
    // Fetches the queue and the pool for the channel it was handed.
    await waitFor(() => expect(mockFetchChannelQueue).toHaveBeenCalledWith("ch_playout_1"));
    await waitFor(() => expect(mockFetchChannelContent).toHaveBeenCalledWith("ch_playout_1"));
  });

  it("does not render channel tabs / CRUD / broadcast markup (those stay in the mount)", () => {
    renderSurface();
    // The mount (route) owns multi-channel context; the surface never paints it,
    // regardless of the capability flags it accepts for the creator contract.
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ New Channel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete channel" })).not.toBeInTheDocument();
    expect(screen.queryByText("S/NC TV")).not.toBeInTheDocument();
  });

  it("renders the now-playing/queue/pool body when all capability flags are false", () => {
    renderSurface({
      capabilities: { channelCrud: false, broadcastBanner: false, channelTabs: false, canCreateContent: false },
    });
    // The core body (now-playing/queue/pool) is capability-independent.
    expect(screen.getByRole("heading", { name: "Now Playing" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Queue" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Content Pool/ })).toBeInTheDocument();
  });

  it("renders the '+ Create New' affordance when canCreateContent is true", () => {
    renderSurface(); // ALL_CAPS → canCreateContent: true
    expect(screen.getByRole("button", { name: "+ Create New" })).toBeInTheDocument();
    // The search picker over existing content stays available regardless.
    expect(screen.getByRole("button", { name: "+ Add Content" })).toBeInTheDocument();
  });

  it("hides the '+ Create New' affordance when canCreateContent is false (creator mount)", () => {
    renderSurface({
      capabilities: { channelCrud: false, broadcastBanner: false, channelTabs: false, canCreateContent: false },
    });
    // The admin-shaped create path (createPlayoutItem + playout-item assignment) is
    // rejected for creator scope, so the affordance is hidden on the creator mount...
    expect(screen.queryByRole("button", { name: "+ Create New" })).not.toBeInTheDocument();
    // ...but adding existing own-content via the search picker IS allowed and stays.
    expect(screen.getByRole("button", { name: "+ Add Content" })).toBeInTheDocument();
  });
});

describe("EditorialSurface — Now Playing + Skip", () => {
  it("shows the now-playing title and fires skipChannelTrack on Skip", async () => {
    const user = userEvent.setup();
    renderSurface();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
    });
    expect(screen.getAllByText("Metropolis").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Skip" }));
    await waitFor(() => expect(mockSkipChannelTrack).toHaveBeenCalledWith("ch_playout_1"));
  });
});

describe("EditorialSurface — Queue add/remove", () => {
  it("fires insertQueueItem with a playout source when a playout pool item is picked", async () => {
    const user = userEvent.setup();
    renderSurface();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "+ Add to Queue" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "+ Add to Queue" }));

    // The pool item (playout-source) shows as a selectable option.
    const option = await screen.findByRole("option", { name: /Metropolis/ });
    await user.click(option);

    await waitFor(() =>
      expect(mockInsertQueueItem).toHaveBeenCalledWith(
        "ch_playout_1",
        { playoutItemId: "item_001" },
        1,
      ),
    );
  });

  it("fires insertQueueItem with a content source when a creator-content pool item is picked", async () => {
    // A creator-content pool row carries contentId (playoutItemId null). Picking
    // it must queue the content source — the whole point of B1: creator content is
    // now playable, not silently dropped.
    const user = userEvent.setup();
    mockFetchChannelContent.mockResolvedValue({
      items: [
        makeMockChannelContent({
          id: "cc_content_1",
          playoutItemId: null,
          contentId: "content_777",
          sourceType: "content",
          title: "Creator Short",
        }),
      ],
    });
    renderSurface();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "+ Add to Queue" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "+ Add to Queue" }));

    const option = await screen.findByRole("option", { name: /Creator Short/ });
    await user.click(option);

    await waitFor(() =>
      expect(mockInsertQueueItem).toHaveBeenCalledWith(
        "ch_playout_1",
        { contentId: "content_777" },
        1,
      ),
    );
  });

  it("fires removeQueueItem when an upcoming entry's Remove is clicked", async () => {
    const user = userEvent.setup();
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({ upcoming: [UPCOMING_ENTRY] }),
    );
    renderSurface();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Remove Nosferatu from queue/ }),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Remove Nosferatu from queue/ }));

    await waitFor(() =>
      expect(mockRemoveQueueItem).toHaveBeenCalledWith("ch_playout_1", "entry_002"),
    );
  });

  it("renders human-readable 1-based queue indices instead of raw 6-digit DB positions", async () => {
    mockFetchChannelQueue.mockResolvedValue(
      makeMockQueueStatus({
        upcoming: [
          { ...UPCOMING_ENTRY, id: "entry_101", position: 610071, title: "First Feature" },
          { ...UPCOMING_ENTRY, id: "entry_102", position: 610072, title: "Second Feature" },
        ],
      }),
    );
    renderSurface();

    const list = await screen.findByRole("list", { name: "Upcoming queue" });
    expect(list).toHaveTextContent("1First Feature");
    expect(list).toHaveTextContent("2Second Feature");
    expect(list).not.toHaveTextContent("610071");
    expect(list).not.toHaveTextContent("610072");
  });
});

describe("EditorialSurface — Create New inline form focus and Escape", () => {
  it("focuses the Title input on open, dismisses on Escape, and returns focus to + Create New", async () => {
    const user = userEvent.setup();
    renderSurface();

    const trigger = screen.getByRole("button", { name: "+ Create New" });
    await user.click(trigger);

    const titleInput = screen.getByLabelText("Title");
    expect(titleInput).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe("EditorialSurface — Content Pool add/remove", () => {
  it("fires assignChannelContent when content is picked via the pool search picker", async () => {
    const user = userEvent.setup();
    renderSurface();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "+ Add Content" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "+ Add Content" }));

    const option = await screen.findByRole("option", { name: /Nosferatu/ });
    await user.click(option);

    await waitFor(() =>
      expect(mockAssignChannelContent).toHaveBeenCalledWith("ch_playout_1", ["item_002"]),
    );
  });

  it("fires removeChannelContent when Remove is clicked in the pool table", async () => {
    const user = userEvent.setup();
    renderSurface();

    // ResponsiveTable dual-renders (table + card), so there can be two Remove buttons.
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: /Remove Metropolis from pool/ })[0],
      ).toBeInTheDocument();
    });
    await user.click(
      screen.getAllByRole("button", { name: /Remove Metropolis from pool/ })[0]!,
    );

    await waitFor(() =>
      expect(mockRemoveChannelContent).toHaveBeenCalledWith("ch_playout_1", ["item_001"]),
    );
  });
});

describe("EditorialSurface — picker focus restoration", () => {
  const pickers = [
    {
      label: "queue pool picker",
      triggerName: "+ Add to Queue",
      inputName: "Filter pool items",
      optionName: /Metropolis/,
    },
    {
      label: "content search picker",
      triggerName: "+ Add Content",
      inputName: "Search content",
      optionName: /Nosferatu/,
    },
  ] as const;

  for (const picker of pickers) {
    const openPicker = async (user: ReturnType<typeof userEvent.setup>) => {
      renderSurface();
      const trigger = screen.getByRole("button", { name: picker.triggerName });
      trigger.focus();
      await user.keyboard("{Enter}");
      const input = await screen.findByRole("combobox", { name: picker.inputName });
      expect(input).toHaveFocus();
      return { trigger, input };
    };

    it(`returns focus to the ${picker.label} trigger on Escape`, async () => {
      const user = userEvent.setup();
      const { trigger, input } = await openPicker(user);

      await user.keyboard("{Escape}");

      expect(input).not.toBeInTheDocument();
      await waitFor(() => expect(trigger).toHaveFocus());
    });

    it(`returns focus to the ${picker.label} trigger on outside click`, async () => {
      const user = userEvent.setup();
      const { trigger, input } = await openPicker(user);

      await user.click(screen.getByRole("heading", { name: "Now Playing" }));

      expect(input).not.toBeInTheDocument();
      await waitFor(() => expect(trigger).toHaveFocus());
    });

    it(`returns focus to the ${picker.label} trigger after selection`, async () => {
      const user = userEvent.setup();
      const { trigger, input } = await openPicker(user);

      await user.click(await screen.findByRole("option", { name: picker.optionName }));

      expect(input).not.toBeInTheDocument();
      await waitFor(() => expect(trigger).toHaveFocus());
    });
  }
});

describe("EditorialSurface — pool request lifecycle", () => {
  it("ignores a previous channel's pool response after the channel changes", async () => {
    let resolveFirst!: (value: { items: ChannelContent[] }) => void;
    const firstResponse = new Promise<{ items: ChannelContent[] }>((resolve) => {
      resolveFirst = resolve;
    });
    mockFetchChannelContent.mockImplementation((channelId: string) =>
      channelId === "ch_playout_1"
        ? firstResponse
        : Promise.resolve({
            items: [
              makeMockChannelContent({
                id: "cc_002",
                channelId: "ch_playout_2",
                title: "Second channel feature",
              }),
            ],
          }),
    );

    const view = renderSurface();
    view.rerender(makeSurface({ channelId: "ch_playout_2" }));
    await waitFor(() =>
      expect(screen.getAllByText("Second channel feature").length).toBeGreaterThan(0),
    );

    await act(async () => {
      resolveFirst({ items: [makeMockChannelContent()] });
      await Promise.resolve();
    });

    expect(
      screen.queryAllByRole("button", { name: "Remove Metropolis from pool" }),
    ).toHaveLength(0);
    expect(screen.getAllByText("Second channel feature").length).toBeGreaterThan(0);
  });

  it("stops upload polling after the surface unmounts", async () => {
    const { view, onComplete } = await prepareUpload();

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-16T00:00:00Z"));
    act(() => onComplete("media/item_new"));
    view.unmount();
    mockFetchChannelContent.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_000);
    });

    expect(mockFetchChannelContent).not.toHaveBeenCalled();
  });

  it("continues upload polling until an ingest finishes after six seconds", async () => {
    const { onComplete } = await prepareUpload();
    const processingItem = makeMockChannelContent({
      id: "cc_new",
      playoutItemId: "item_new",
      title: "Nosferatu",
      processingStatus: "processing",
      duration: null,
    });
    mockFetchChannelContent
      .mockResolvedValueOnce({ items: [processingItem] })
      .mockResolvedValueOnce({ items: [processingItem] })
      .mockResolvedValueOnce({ items: [processingItem] })
      .mockResolvedValueOnce({ items: [processingItem] })
      .mockResolvedValue({
        items: [{ ...processingItem, processingStatus: "ready", duration: 120 }],
      });

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-16T00:00:00Z"));
    await act(async () => {
      onComplete("media/item_new");
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(screen.queryByText("02:00")).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    expect(screen.getAllByText("02:00").length).toBeGreaterThan(0);
  });

  it("stops a stuck ingest poll after ten minutes and retains the last fetched pool", async () => {
    const { onComplete } = await prepareUpload();
    mockFetchChannelContent.mockResolvedValue({
      items: [
        makeMockChannelContent({
          id: "cc_new",
          playoutItemId: "item_new",
          title: "Nosferatu",
          processingStatus: "processing",
          duration: null,
        }),
      ],
    });

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-16T00:00:00Z"));
    await act(async () => {
      onComplete("media/item_new");
      await Promise.resolve();
    });
    mockFetchChannelContent.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600_000);
    });
    expect(mockFetchChannelContent).toHaveBeenCalledTimes(300);
    expect(screen.getAllByText("Nosferatu").length).toBeGreaterThan(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
    });
    expect(mockFetchChannelContent).toHaveBeenCalledTimes(300);
    expect(screen.getAllByText("Nosferatu").length).toBeGreaterThan(0);
  }, 15_000);

  it("stops upload polling after three consecutive failed requests without an error", async () => {
    const { onComplete } = await prepareUpload();
    mockFetchChannelContent.mockRejectedValue(new Error("Pool unavailable"));

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-16T00:00:00Z"));
    await act(async () => {
      onComplete("media/item_new");
      await Promise.resolve();
    });
    mockFetchChannelContent.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(mockFetchChannelContent).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText("Metropolis").length).toBeGreaterThan(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(mockFetchChannelContent).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText("Metropolis").length).toBeGreaterThan(0);
  });
});

describe("EditorialSurface — content pool fetch error handling", () => {
  it("renders an explicit error alert instead of the empty-pool message when fetching pool fails", async () => {
    mockFetchChannelQueue.mockResolvedValue(makeMockQueueStatus({ poolSize: 3 }));
    mockFetchChannelContent.mockRejectedValue(new Error("Internal server error"));

    renderSurface();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Content Pool (3 items)" })).toBeInTheDocument();
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Internal server error");
    expect(screen.queryByText(/No content in pool/i)).not.toBeInTheDocument();
  });

  it("shows the pool fetch error inside the '+ Add to Queue' picker instead of 'No items in pool'", async () => {
    const user = userEvent.setup();
    mockFetchChannelQueue.mockResolvedValue(makeMockQueueStatus({ poolSize: 3 }));
    mockFetchChannelContent.mockRejectedValue(new Error("Pool service down"));

    renderSurface();

    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "+ Add to Queue" }));

    const listbox = await screen.findByRole("listbox", { name: "Content pool results" });
    expect(listbox).toHaveTextContent("Pool service down");
    expect(listbox).not.toHaveTextContent(/No items in pool/i);
  });

  it("ignores a previous channel's rejected pool fetch after switching to a healthy channel", async () => {
    let rejectFirst!: (reason: Error) => void;
    const firstResponse = new Promise<{ items: ChannelContent[] }>((_resolve, reject) => {
      rejectFirst = reject;
    });
    mockFetchChannelContent.mockImplementation((channelId: string) =>
      channelId === "ch_playout_1"
        ? firstResponse
        : Promise.resolve({
            items: [
              makeMockChannelContent({
                id: "cc_002",
                channelId: "ch_playout_2",
                title: "Healthy Channel Track",
              }),
            ],
          }),
    );

    const view = renderSurface();
    view.rerender(makeSurface({ channelId: "ch_playout_2" }));
    await waitFor(() =>
      expect(screen.getAllByText("Healthy Channel Track").length).toBeGreaterThan(0),
    );

    await act(async () => {
      rejectFirst(new Error("Stale channel failure"));
      await Promise.resolve();
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getAllByText("Healthy Channel Track").length).toBeGreaterThan(0);
  });
});

describe("EditorialSurface — spine-driven refetch", () => {
  it("re-fetches the queue on a topic event (not waiting for the 3s poll)", async () => {
    renderSurface();
    await waitFor(() => expect(mockFetchChannelQueue).toHaveBeenCalled());
    const callsBefore = mockFetchChannelQueue.mock.calls.length;

    const source = FakeEventSource.instances.at(-1);
    if (!source) throw new Error("no FakeEventSource");
    source.emitConnected(["playout"]);
    source.emitEvent("playout.queue-changed", { channelId: "ch_playout_1" });

    await waitFor(() =>
      expect(mockFetchChannelQueue.mock.calls.length).toBeGreaterThan(callsBefore),
    );
  });

  it("labels the open spine connection as Connected rather than a channel Live badge", async () => {
    renderSurface();
    await waitFor(() => expect(mockFetchChannelQueue).toHaveBeenCalled());

    const source = FakeEventSource.instances.at(-1);
    if (!source) throw new Error("no FakeEventSource");
    act(() => source.emitConnected(["playout"]));

    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
  });
});
