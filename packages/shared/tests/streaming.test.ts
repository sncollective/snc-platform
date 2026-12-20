import { describe, it, expect } from "vitest";

import {
  BroadcastFeaturedLiveCreatorResponseSchema,
  ChannelSchema,
  StreamStatusSchema,
  StreamKeyCreatedResponseSchema,
  UpdateFeaturedLiveCreatorSchema,
  creatorSrsStreamName,
} from "../src/index.js";

describe("broadcast featured-live-creator contracts", () => {
  it("uses a deterministic creator-specific SRS stream name", () => {
    expect(creatorSrsStreamName("creator-123")).toBe("creator-creator-123");
  });

  it("accepts null selection and optional force independently", () => {
    expect(UpdateFeaturedLiveCreatorSchema.parse({ creatorId: null })).toEqual({ creatorId: null });
    expect(UpdateFeaturedLiveCreatorSchema.parse({ creatorId: null, force: true })).toEqual({
      creatorId: null,
      force: true,
    });
  });

  it("preserves carried-creator identity independently of the selected id", () => {
    const result = BroadcastFeaturedLiveCreatorResponseSchema.parse({
      featuredLiveCreatorId: null,
      isFeaturedCreatorLive: true,
      carriedCreator: { id: "creator-1", displayName: "Maya", handle: "maya" },
      creators: [],
    });
    expect(result.carriedCreator?.displayName).toBe("Maya");
  });
});

describe("ChannelSchema", () => {
  const baseChannel = {
    id: "ch-1",
    name: "S/NC TV",
    ownership: "platform",
    role: "broadcast",
    thumbnailUrl: null,
    hlsUrl: "https://srs.example.com/snc-tv.m3u8",
    viewerCount: 0,
    creator: null,
    startedAt: null,
    nowPlaying: null,
    liveState: "scheduled-playout",
  } as const;

  it("remains compatible with payloads omitting defaultPlayoutChannelId and isCoreProtected", () => {
    const parsed = ChannelSchema.parse(baseChannel);
    expect(parsed.id).toBe("ch-1");
    expect(parsed.defaultPlayoutChannelId).toBeUndefined();
    expect(parsed.isCoreProtected).toBeUndefined();
  });

  it("accepts defaultPlayoutChannelId on broadcast channels and isCoreProtected on playout channels", () => {
    const broadcast = ChannelSchema.parse({
      ...baseChannel,
      defaultPlayoutChannelId: "ch-classics",
      isCoreProtected: false,
    });
    expect(broadcast.defaultPlayoutChannelId).toBe("ch-classics");
    expect(broadcast.isCoreProtected).toBe(false);

    const playout = ChannelSchema.parse({
      ...baseChannel,
      id: "ch-classics",
      name: "S/NC Classics",
      role: "playout",
      defaultPlayoutChannelId: null,
      isCoreProtected: true,
    });
    expect(playout.defaultPlayoutChannelId).toBeNull();
    expect(playout.isCoreProtected).toBe(true);
  });
});

describe("StreamStatusSchema", () => {
  it("accepts valid live status with primary stream", () => {
    const result = StreamStatusSchema.safeParse({
      isLive: true,
      viewerCount: 42,
      lastLiveAt: "2026-03-18T10:00:00.000Z",
      hlsUrl: "http://stream.example.com/hls/stream.m3u8",
      primary: {
        creator: {
          id: "creator-1",
          displayName: "Test Creator",
          handle: "testcreator",
          avatarUrl: "/api/creators/creator-1/avatar",
        },
        viewerCount: 42,
        hlsUrl: "http://stream.example.com/hls/stream.m3u8",
        startedAt: "2026-03-18T10:00:00.000Z",
      },
      others: [],
    });
    expect(result.success).toBe(true);
  });

  it("accepts valid offline status with null lastLiveAt", () => {
    const result = StreamStatusSchema.safeParse({
      isLive: false,
      viewerCount: 0,
      lastLiveAt: null,
      hlsUrl: null,
      primary: null,
      others: [],
    });
    expect(result.success).toBe(true);
  });

  it("rejects negative viewerCount", () => {
    const result = StreamStatusSchema.safeParse({
      isLive: false,
      viewerCount: -1,
      lastLiveAt: null,
      hlsUrl: null,
      primary: null,
      others: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-datetime lastLiveAt string", () => {
    const result = StreamStatusSchema.safeParse({
      isLive: false,
      viewerCount: 0,
      lastLiveAt: "not-a-date",
      hlsUrl: null,
      primary: null,
      others: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const result = StreamStatusSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("StreamKeyCreatedResponseSchema", () => {
  it("includes rawKey field", () => {
    const result = StreamKeyCreatedResponseSchema.safeParse({
      id: "key-1",
      name: "My Stream Key",
      keyPrefix: "sk_a1b2c3d4e",
      createdAt: "2026-03-18T10:00:00.000Z",
      revokedAt: null,
      rawKey: "sk_a1b2c3d4e5f6g7h8i9j0",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing rawKey field", () => {
    const result = StreamKeyCreatedResponseSchema.safeParse({
      id: "key-1",
      name: "My Stream Key",
      keyPrefix: "sk_a1b2c3d4e",
      createdAt: "2026-03-18T10:00:00.000Z",
      revokedAt: null,
    });
    expect(result.success).toBe(false);
  });
});
