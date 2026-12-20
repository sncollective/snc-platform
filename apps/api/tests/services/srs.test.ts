import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
  TEST_CONFIG,
  TEST_SRS_API_URL,
  makeTestConfig,
} from "../helpers/test-constants.js";

const mockFetch = vi.fn();
const mockGetActiveChannels = vi.fn();
const mockSelectDefaultChannel = vi.fn();
const mockGetMultiChannelQueueStatus = vi.fn();
const mockGetChannelNowPlaying = vi.fn();
const mockGetNowPlaying = vi.fn();
const mockGetAiringSource = vi.fn();
const mockResolveContentUris = vi.fn();

const mockFetchResponse = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });

const makeSrsStreamsResponse = (
  streams: Array<{ active: boolean; clients: number; name?: string }> = [],
) => ({
  code: 0,
  streams: streams.map((stream) => ({
    name: stream.name ?? "channel-main",
    publish: { active: stream.active },
    clients: stream.clients,
  })),
});

const mockSrsStreams = (
  streams: Array<{ active: boolean; clients: number; name?: string }> = [
    { active: true, clients: 1 },
  ],
) => {
  mockFetch.mockReturnValue(mockFetchResponse(makeSrsStreamsResponse(streams)));
};

const setupSrsService = async (configured = true) => {
  vi.stubGlobal("fetch", mockFetch);
  vi.doMock("../../src/config.js", () => ({
    config: configured ? TEST_CONFIG : makeTestConfig({ SRS_API_URL: undefined }),
  }));
  vi.doMock("../../src/services/channels.js", () => ({
    getActiveChannels: mockGetActiveChannels,
    selectDefaultChannel: mockSelectDefaultChannel,
  }));
  vi.doMock("../../src/routes/playout-channels.init.js", () => ({
    orchestrator: { getMultiChannelQueueStatus: mockGetMultiChannelQueueStatus },
  }));
  vi.doMock("../../src/services/liquidsoap.js", () => ({
    getChannelNowPlaying: mockGetChannelNowPlaying,
    getNowPlaying: mockGetNowPlaying,
  }));
  vi.doMock("../../src/services/playout-live-state.js", () => ({
    getAiringSource: mockGetAiringSource,
  }));
  vi.doMock("../../src/services/playout/prefetch.js", () => ({
    resolveContentUris: mockResolveContentUris,
  }));
  return import("../../src/services/srs.js");
};

beforeEach(() => {
  mockGetMultiChannelQueueStatus.mockResolvedValue(new Map());
  mockGetChannelNowPlaying.mockResolvedValue(null);
  mockGetNowPlaying.mockResolvedValue(null);
  mockGetAiringSource.mockReturnValue("unknown");
  mockResolveContentUris.mockImplementation(async (entries: Array<{ id: string }>) =>
    new Map(entries.map((entry) => [entry.id, null])));
});

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.useRealTimers();
});

const makeChannel = (overrides: Record<string, unknown> = {}) => ({
  id: "channel-1",
  name: "S/NC Radio",
  ownership: "platform" as const,
  role: "playout" as const,
  srsStreamName: "channel-main",
  hlsUrl: "http://srs.test:8080/live/channel-main.m3u8",
  thumbnailUrl: null,
  creatorId: null,
  creator: null,
  isActive: true,
  defaultPlayoutChannelId: null,
  isCoreProtected: false,
  ...overrides,
});

const makeHarbor = (
  selected: string,
  overrides: Record<string, unknown> = {},
) => ({
  uri: "s3://snc-storage/playout/item-1/1080p.mp4",
  title: "Harbor Film",
  selected,
  elapsed: 30,
  remaining: 60,
  ...overrides,
});

const makeQueueEntry = (overrides: Record<string, unknown> = {}) => ({
  id: "queue-1",
  channelId: "channel-1",
  playoutItemId: "item-1",
  contentId: null,
  sourceType: "playout" as const,
  position: 1,
  status: "playing" as const,
  pushedToLiquidsoap: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  title: "Queue Film",
  duration: 90,
  ...overrides,
});

const queueStatus = (
  channelId: string,
  nowPlaying: ReturnType<typeof makeQueueEntry> | null,
) => ({
  channelId,
  channelName: channelId,
  nowPlaying,
  upcoming: [],
  poolSize: 0,
});

const resultChannel = async (channels = [makeChannel()]) => {
  mockGetActiveChannels.mockResolvedValue(channels);
  mockSelectDefaultChannel.mockReturnValue(channels[0]?.id ?? null);
  const { getChannelList } = await setupSrsService();
  const result = await getChannelList();
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error("Expected channel status success");
  return result.value.channels;
};

describe("srs service", () => {
  it("returns viewer counts from active SRS publishers", async () => {
    mockSrsStreams([{ active: true, clients: 42 }]);
    const channels = await resultChannel();
    expect(channels[0]?.viewerCount).toBe(42);
    expect(channels[0]?.liveState).toBe("offline");
  });

  it("returns zero viewers and offline when SRS is unreachable", async () => {
    mockFetch.mockRejectedValue(new Error("connection refused"));
    const channels = await resultChannel();
    expect(channels[0]?.viewerCount).toBe(0);
    expect(channels[0]?.liveState).toBe("offline");
    expect(channels[0]?.nowPlaying).toBeNull();
  });

  it("treats a non-ok SRS response as a failed probe", async () => {
    mockFetch.mockReturnValue(mockFetchResponse({}, 500));
    const channels = await resultChannel();
    expect(channels[0]?.viewerCount).toBe(0);
  });

  it("returns 503 when SRS is not configured", async () => {
    const { getChannelList } = await setupSrsService(false);
    const result = await getChannelList();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("STREAMING_NOT_CONFIGURED");
      expect(result.error.statusCode).toBe(503);
    }
  });

  it("queries the SRS stream endpoint and returns the default channel", async () => {
    mockSrsStreams([]);
    const channels = await resultChannel();
    expect(mockFetch).toHaveBeenCalledWith(
      `${TEST_SRS_API_URL}/api/v1/streams/`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(channels).toHaveLength(1);

    mockGetActiveChannels.mockResolvedValue([]);
    mockSelectDefaultChannel.mockReturnValue(null);
    const { getChannelList } = await setupSrsService();
    const empty = await getChannelList();
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.value.defaultChannelId).toBeNull();
  });

  it("uses matching queue metadata for a playing queue track", async () => {
    const entry = makeQueueEntry();
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(
      makeHarbor("ch_channel_1_queue_program"),
    );
    mockGetMultiChannelQueueStatus.mockResolvedValue(
      new Map([["channel-1", queueStatus("channel-1", entry)]]),
    );
    mockResolveContentUris.mockResolvedValue(
      new Map([[entry.id, "s3://snc-storage/playout/item-1/1080p.mp4"]]),
    );

    const channels = await resultChannel();
    expect(channels[0]?.liveState).toBe("scheduled-playout");
    expect(channels[0]?.nowPlaying).toMatchObject({
      itemId: "item-1",
      title: "Queue Film",
      duration: 90,
      elapsed: 30,
      remaining: 60,
    });
  });

  it("uses Harbor pool metadata instead of a stale queue row when URIs differ", async () => {
    const entry = makeQueueEntry();
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(
      makeHarbor("ch_channel_1_pool", { uri: "s3://snc-storage/pool/other.mp4" }),
    );
    mockGetMultiChannelQueueStatus.mockResolvedValue(
      new Map([["channel-1", queueStatus("channel-1", entry)]]),
    );
    mockResolveContentUris.mockResolvedValue(
      new Map([[entry.id, "s3://snc-storage/playout/item-1/1080p.mp4"]]),
    );

    const channels = await resultChannel();
    expect(channels[0]?.liveState).toBe("scheduled-playout");
    expect(channels[0]?.nowPlaying).toMatchObject({
      itemId: null,
      title: "Harbor Film",
      elapsed: 30,
    });
  });

  it("keeps a queue-backed playout channel scheduled during an opaque pre-restart ID", async () => {
    const entry = makeQueueEntry();
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("switch.2"));
    mockGetMultiChannelQueueStatus.mockResolvedValue(
      new Map([["channel-1", queueStatus("channel-1", entry)]]),
    );

    const channels = await resultChannel();
    expect(channels[0]?.liveState).toBe("scheduled-playout");
    expect(channels[0]?.nowPlaying?.title).toBe("Queue Film");
  });

  it("does not promote opaque silence to scheduled playout without a queue row", async () => {
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("switch.2"));
    const channels = await resultChannel();
    expect(channels[0]?.liveState).toBe("offline");
    expect(channels[0]?.nowPlaying).toBeNull();
  });

  it("marks blank media offline and removes stale queue metadata", async () => {
    const entry = makeQueueEntry();
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("mksafe"));
    mockGetMultiChannelQueueStatus.mockResolvedValue(
      new Map([["channel-1", queueStatus("channel-1", entry)]]),
    );

    const channels = await resultChannel();
    expect(channels[0]?.liveState).toBe("offline");
    expect(channels[0]?.nowPlaying).toBeNull();
  });

  it("marks media offline when its SRS publish is absent", async () => {
    mockSrsStreams([]);
    mockGetChannelNowPlaying.mockResolvedValue(
      makeHarbor("ch_channel_1_queue_program"),
    );
    const channels = await resultChannel();
    expect(channels[0]?.liveState).toBe("offline");
    expect(channels[0]?.nowPlaying).toBeNull();
  });

  it("derives live-creator from a broadcast live source", async () => {
    mockSrsStreams([{ active: true, clients: 3, name: "snc-tv" }]);
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_broadcast_live"));
    const channels = await resultChannel([
      makeChannel({ id: "broadcast", role: "broadcast", srsStreamName: "snc-tv" }),
    ]);
    expect(channels[0]?.liveState).toBe("live-creator");
    expect(channels[0]?.nowPlaying).toBeNull();
  });

  it("marks a live Harbor broadcast offline when its SRS publish is absent", async () => {
    mockSrsStreams([]);
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_broadcast_live"));
    const channels = await resultChannel([
      makeChannel({ id: "broadcast", role: "broadcast", srsStreamName: "snc-tv" }),
    ]);
    expect(channels[0]?.liveState).toBe("offline");
    expect(channels[0]?.nowPlaying).toBeNull();
  });

  it("derives scheduled-playout from broadcast media and preserves Harbor timing", async () => {
    mockSrsStreams([{ active: true, clients: 3, name: "snc-tv" }]);
    mockGetChannelNowPlaying.mockResolvedValue(
      makeHarbor("ch_broadcast_queue_program"),
    );
    const channels = await resultChannel([
      makeChannel({ id: "broadcast", role: "broadcast", srsStreamName: "snc-tv" }),
    ]);
    expect(channels[0]?.liveState).toBe("scheduled-playout");
    expect(channels[0]?.nowPlaying).toMatchObject({ elapsed: 30, remaining: 60 });
  });

  it("recurses through carried media and inherits its title when broadcast metadata is empty", async () => {
    const carried = makeChannel({ id: "child-id", srsStreamName: "child" });
    const broadcast = makeChannel({
      id: "broadcast",
      role: "broadcast",
      srsStreamName: "snc-tv",
    });
    mockSrsStreams([
      { active: true, clients: 1, name: "child" },
      { active: true, clients: 2, name: "snc-tv" },
    ]);
    mockGetChannelNowPlaying.mockImplementation(async (channelId: string) =>
      channelId === "broadcast"
        ? makeHarbor("ch_child_id_source", { title: "", uri: "" })
        : makeHarbor("ch_child_id_pool", { title: "Carried Film" }));

    const channels = await resultChannel([carried, broadcast]);
    expect(channels[1]?.liveState).toBe("scheduled-playout");
    expect(channels[1]?.nowPlaying?.title).toBe("Carried Film");
  });

  it("marks a broadcast carrying blank media offline", async () => {
    const carried = makeChannel({ id: "child-id", srsStreamName: "child" });
    const broadcast = makeChannel({ id: "broadcast", role: "broadcast", srsStreamName: "snc-tv" });
    mockSrsStreams([
      { active: true, clients: 1, name: "child" },
      { active: true, clients: 2, name: "snc-tv" },
    ]);
    mockGetChannelNowPlaying.mockImplementation(async (channelId: string) =>
      makeHarbor(channelId === "broadcast" ? "ch_child_id_source" : "ch_child_id_blank"));

    const channels = await resultChannel([carried, broadcast]);
    expect(channels[1]?.liveState).toBe("offline");
    expect(channels[1]?.nowPlaying).toBeNull();
  });

  it("maps a playout channel carrying a live source to live-creator", async () => {
    const broadcast = makeChannel({ id: "child-id", role: "broadcast", srsStreamName: "child" });
    const playout = makeChannel({ id: "channel-1", srsStreamName: "channel-main" });
    mockSrsStreams([
      { active: true, clients: 1, name: "child" },
      { active: true, clients: 2, name: "channel-main" },
    ]);
    mockGetChannelNowPlaying.mockImplementation(async (channelId: string) =>
      makeHarbor(channelId === "channel-1" ? "ch_child_id_source" : "ch_child_id_live"));

    const channels = await resultChannel([broadcast, playout]);
    expect(channels[1]?.liveState).toBe("live-creator");
  });

  it("keeps live-ingest behavior based on SRS publish presence", async () => {
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_channel_1_pool"));
    const channels = await resultChannel([
      makeChannel({ role: "live-ingest", ownership: "creator" }),
    ]);
    expect(channels[0]?.liveState).toBe("live-creator");
    expect(channels[0]?.nowPlaying).toBeNull();
    expect(mockGetChannelNowPlaying).not.toHaveBeenCalled();
  });

  it("coalesces concurrent SRS and Harbor probes", async () => {
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_channel_1_pool"));
    mockGetActiveChannels.mockResolvedValue([makeChannel()]);
    mockSelectDefaultChannel.mockReturnValue("channel-1");
    const { getChannelList } = await setupSrsService();

    await Promise.all([getChannelList(), getChannelList(), getChannelList()]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockGetChannelNowPlaying).toHaveBeenCalledTimes(1);
  });

  it("batches server-side URI resolution across playout channels", async () => {
    const first = makeChannel({ id: "channel-1", srsStreamName: "one" });
    const second = makeChannel({ id: "channel-2", srsStreamName: "two" });
    const firstEntry = makeQueueEntry({ id: "queue-1", channelId: "channel-1" });
    const secondEntry = makeQueueEntry({ id: "queue-2", channelId: "channel-2" });
    mockSrsStreams([
      { active: true, clients: 1, name: "one" },
      { active: true, clients: 1, name: "two" },
    ]);
    mockGetChannelNowPlaying.mockImplementation(async (channelId: string) =>
      makeHarbor(`ch_${channelId.replaceAll("-", "_")}_pool`));
    mockGetMultiChannelQueueStatus.mockResolvedValue(new Map([
      ["channel-1", queueStatus("channel-1", firstEntry)],
      ["channel-2", queueStatus("channel-2", secondEntry)],
    ]));

    await resultChannel([first, second]);

    expect(mockResolveContentUris).toHaveBeenCalledTimes(1);
    expect(mockResolveContentUris).toHaveBeenCalledWith([firstEntry, secondEntry]);
  });

  it("reuses recent non-unknown Harbor state during a transient timeout", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_channel_1_pool"));
    mockGetActiveChannels.mockResolvedValue([makeChannel()]);
    mockSelectDefaultChannel.mockReturnValue("channel-1");
    const { getChannelList } = await setupSrsService();

    const initial = await getChannelList();
    expect(initial.ok && initial.value.channels[0]?.liveState).toBe("scheduled-playout");

    vi.setSystemTime(new Date("2026-01-01T00:00:03Z"));
    mockGetChannelNowPlaying.mockResolvedValue(null);
    const duringTimeout = await getChannelList();
    expect(duringTimeout.ok && duringTimeout.value.channels[0]?.liveState).toBe("scheduled-playout");

    vi.setSystemTime(new Date("2026-01-01T00:00:36Z"));
    const afterGrace = await getChannelList();
    expect(afterGrace.ok && afterGrace.value.channels[0]?.liveState).toBe("offline");
  });

  it("expires last-known Harbor state even when polls continue throughout the grace window", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    mockSrsStreams();
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_channel_1_pool"));
    mockGetActiveChannels.mockResolvedValue([makeChannel()]);
    mockSelectDefaultChannel.mockReturnValue("channel-1");
    const { getChannelList } = await setupSrsService();

    const stateAt = async (seconds: number) => {
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z").getTime() + seconds * 1_000);
      const result = await getChannelList();
      expect(result.ok).toBe(true);
      return result.ok ? result.value.channels[0]?.liveState : undefined;
    };

    await expect(stateAt(0)).resolves.toBe("scheduled-playout");
    mockGetChannelNowPlaying.mockResolvedValue(null);
    await expect(stateAt(10)).resolves.toBe("scheduled-playout");
    await expect(stateAt(20)).resolves.toBe("scheduled-playout");
    await expect(stateAt(31)).resolves.toBe("offline");
  });

  it("reuses recent SRS state during a transient failure and expires it", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    mockSrsStreams([{ active: true, clients: 7 }]);
    mockGetChannelNowPlaying.mockResolvedValue(makeHarbor("ch_channel_1_pool"));
    mockGetActiveChannels.mockResolvedValue([makeChannel()]);
    mockSelectDefaultChannel.mockReturnValue("channel-1");
    const { getChannelList } = await setupSrsService();
    await getChannelList();

    vi.setSystemTime(new Date("2026-01-01T00:00:03Z"));
    mockFetch.mockRejectedValue(new Error("SRS timeout"));
    const duringFailure = await getChannelList();
    expect(duringFailure.ok && duringFailure.value.channels[0]?.viewerCount).toBe(7);
    expect(duringFailure.ok && duringFailure.value.channels[0]?.liveState).toBe("scheduled-playout");

    vi.setSystemTime(new Date("2026-01-01T00:00:36Z"));
    const afterGrace = await getChannelList();
    expect(afterGrace.ok && afterGrace.value.channels[0]?.viewerCount).toBe(0);
    expect(afterGrace.ok && afterGrace.value.channels[0]?.liveState).toBe("offline");
  });
});
