import { afterEach, describe, it, expect, vi } from "vitest";

import { extractStreamKey } from "../../src/services/stream-lifecycle.js";
import type { ChatClient } from "../../src/services/chat-rooms.js";

const mockDbSelect = vi.fn();
const mockDeactivateLiveChannel = vi.fn();
const mockGetOpenChannelRoomIds = vi.fn();

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

const setupTeardown = async (openRoomIds: readonly string[]) => {
  vi.resetModules();
  vi.doMock("../../src/db/connection.js", () => ({
    db: { select: mockDbSelect },
    sql: vi.fn(),
  }));
  vi.doMock("../../src/services/channels.js", () => ({
    activateLiveChannel: vi.fn(),
    deactivateLiveChannel: mockDeactivateLiveChannel,
  }));
  vi.doMock("../../src/services/chat.js", () => ({
    ensureChannelRoom: vi.fn(),
    getOpenChannelRoomIds: mockGetOpenChannelRoomIds,
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { error: vi.fn() },
  }));

  mockDbSelect.mockReturnValueOnce({
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        orderBy: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([{ id: "session-1" }]),
        }),
      }),
    }),
  });
  mockDeactivateLiveChannel.mockResolvedValue({
    ok: true,
    value: { channelId: "channel-1" },
  });
  mockGetOpenChannelRoomIds.mockResolvedValue(openRoomIds);

  const { joinRoom, leaveAllRooms } = await import("../../src/services/chat-rooms.js");
  const { teardownLiveChannel } = await import("../../src/services/stream-lifecycle.js");
  return { joinRoom, leaveAllRooms, teardownLiveChannel };
};

const makeViewer = (userId: string, send: ReturnType<typeof vi.fn>): ChatClient => ({
  ws: { readyState: 1, send } as unknown as ChatClient["ws"],
  userId,
  userName: "Viewer",
  avatarUrl: null,
});

describe("ensureLiveChannelWithChat", () => {
  it("returns the activated channel id for go-live notification links", async () => {
    vi.resetModules();
    const activateLiveChannel = vi.fn().mockResolvedValue({
      ok: true,
      value: { channelId: "channel-1" },
    });
    const ensureChannelRoom = vi.fn().mockResolvedValue({ id: "room-1" });
    vi.doMock("../../src/db/connection.js", () => ({
      db: {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ displayName: "Maya" }]),
          }),
        }),
      },
    }));
    vi.doMock("../../src/services/channels.js", () => ({
      activateLiveChannel,
      deactivateLiveChannel: vi.fn(),
    }));
    vi.doMock("../../src/services/chat.js", () => ({
      ensureChannelRoom,
      getOpenChannelRoomIds: vi.fn(),
    }));
    vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: { error: vi.fn() } }));

    const { ensureLiveChannelWithChat } = await import("../../src/services/stream-lifecycle.js");

    await expect(
      ensureLiveChannelWithChat("creator-1", "session-1", "creator-creator-1"),
    ).resolves.toEqual({ channelId: "channel-1" });
    expect(activateLiveChannel).toHaveBeenCalledWith({
      creatorId: "creator-1",
      creatorName: "Maya",
      streamSessionId: "session-1",
      srsStreamName: "creator-creator-1",
    });
  });
});

describe("teardownLiveChannel", () => {
  it("sends the stream-ended notice to viewers in the channel's room", async () => {
    const { joinRoom, leaveAllRooms, teardownLiveChannel } = await setupTeardown(["room-1"]);
    const send = vi.fn();
    const viewer = makeViewer("user-1", send);
    joinRoom("room-1", viewer);
    send.mockClear();

    try {
      await teardownLiveChannel("srs-client-1");

      expect(mockGetOpenChannelRoomIds).toHaveBeenCalledWith("channel-1");
      expect(send).toHaveBeenCalledWith(JSON.stringify({
        type: "room_closed",
        roomId: "room-1",
      }));
    } finally {
      leaveAllRooms(viewer);
    }
  });

  it("sends the notice to every open room with each room's own id", async () => {
    const { joinRoom, leaveAllRooms, teardownLiveChannel } = await setupTeardown([
      "room-1",
      "room-2",
    ]);
    const firstSend = vi.fn();
    const secondSend = vi.fn();
    const firstViewer = makeViewer("user-1", firstSend);
    const secondViewer = makeViewer("user-2", secondSend);
    joinRoom("room-1", firstViewer);
    joinRoom("room-2", secondViewer);
    firstSend.mockClear();
    secondSend.mockClear();

    try {
      await teardownLiveChannel("srs-client-1");

      expect(firstSend).toHaveBeenCalledTimes(1);
      expect(firstSend).toHaveBeenCalledWith(JSON.stringify({
        type: "room_closed",
        roomId: "room-1",
      }));
      expect(secondSend).toHaveBeenCalledTimes(1);
      expect(secondSend).toHaveBeenCalledWith(JSON.stringify({
        type: "room_closed",
        roomId: "room-2",
      }));
    } finally {
      leaveAllRooms(firstViewer);
      leaveAllRooms(secondViewer);
    }
  });
});

describe("extractStreamKey", () => {
  it("extracts the key from a leading ?key= param", () => {
    expect(extractStreamKey("?key=pk_test_playout_key")).toBe("pk_test_playout_key");
  });

  it("extracts the key when it follows other params via &key=", () => {
    expect(extractStreamKey("?vhost=__defaultVhost__&key=fake-stream-key")).toBe(
      "fake-stream-key",
    );
  });

  it("returns null when no key param is present", () => {
    expect(extractStreamKey("?vhost=__defaultVhost__")).toBeNull();
  });

  it("returns null for an empty param string", () => {
    expect(extractStreamKey("")).toBeNull();
  });

  it("returns an empty string for an explicit empty key value", () => {
    // Matches today's behavior: `key=` with no value yields "" (a present-but-empty key),
    // distinct from a missing key (null). The route layer rejects empty keys downstream.
    expect(extractStreamKey("?key=")).toBe("");
  });

  it("recovers the creator's key from the publish OBS produces from separate Server and Stream Key fields", () => {
    // The streaming page gives OBS `rtmp://stream.s-nc.tv/live` as Server and
    // `creator-<creatorId>?key=<rawKey>` as Stream Key. OBS joins them with a slash, SRS splits
    // the result into `stream` and `param`, and this lookup must return the raw key.
    const rawKey = "sk_creator_raw_key_value";
    const publishUrl = new URL(
      `rtmp://stream.s-nc.tv/live/creator-creator-1?key=${rawKey}`,
    );

    const stream = publishUrl.pathname.split("/").at(-1);
    expect(stream).toBe("creator-creator-1");
    expect(extractStreamKey(publishUrl.search)).toBe(rawKey);

    // A bare key in the Stream Key field reaches this lookup as no key at all.
    expect(extractStreamKey("")).toBeNull();
  });
});
