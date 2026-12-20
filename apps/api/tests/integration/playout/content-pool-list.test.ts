/**
 * Integration test: `listContent` returns channel content pool rows against real PostgreSQL.
 *
 * Raw `db.execute(sql...)` through Drizzle + postgres.js returns `timestamptz` columns
 * (`last_played_at`, `created_at`) as strings rather than `Date` instances. A unit test
 * with mocked `Date` values cannot catch `.toISOString()` crashes on non-null
 * `last_played_at` rows.
 *
 * Covers:
 * - Platform channel with played (`last_played_at IS NOT NULL`) and unplayed items across
 *   both playout and creator-content sources (excluding soft-deleted content), validating
 *   every row against `ChannelContentSchema`.
 * - Empty channel pool returning `[]`.
 * - Creator-scoped channel with non-null `last_played_at` excluding soft-deleted own
 *   content, foreign creator rows, and polluted platform playout items.
 * - Consistency between `listContent` and `poolSize` in both `getChannelQueueStatus` and
 *   `getMultiChannelQueueStatus` across platform, creator, empty, and orphan-creator
 *   channels so soft-deleted or out-of-scope rows never produce a count/list mismatch.
 * - Unknown channel returning `NotFoundError`.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ChannelContentSchema } from "@snc/shared";

afterEach(() => {
  vi.resetModules();
});

// ── Stable test IDs ──
const PREFIX = "test-pool-list";
const CREATOR_A_ID = `${PREFIX}-creator-a`;
const CREATOR_B_ID = `${PREFIX}-creator-b`;
const PLATFORM_CHANNEL_ID = `${PREFIX}-platform-ch`;
const EMPTY_CHANNEL_ID = `${PREFIX}-empty-ch`;
const CREATOR_CHANNEL_ID = `${PREFIX}-creator-ch`;
const ORPHAN_CREATOR_CHANNEL_ID = `${PREFIX}-orphan-creator-ch`;
const PLAYOUT_PLAYED_ID = `${PREFIX}-item-played`;
const PLAYOUT_UNPLAYED_ID = `${PREFIX}-item-unplayed`;
const CONTENT_A_PLAYED_ID = `${PREFIX}-content-a-played`;
const CONTENT_A_DELETED_ID = `${PREFIX}-content-a-deleted`;
const CONTENT_B_FOREIGN_ID = `${PREFIX}-content-b-foreign`;

const CHANNEL_IDS = [
  PLATFORM_CHANNEL_ID,
  EMPTY_CHANNEL_ID,
  CREATOR_CHANNEL_ID,
  ORPHAN_CREATOR_CHANNEL_ID,
];
const CREATOR_IDS = [CREATOR_A_ID, CREATOR_B_ID];
const ITEM_IDS = [PLAYOUT_PLAYED_ID, PLAYOUT_UNPLAYED_ID];
const CONTENT_IDS = [
  CONTENT_A_PLAYED_ID,
  CONTENT_A_DELETED_ID,
  CONTENT_B_FOREIGN_ID,
];

// ── Cleanup helper ──
const cleanupFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channelContent } = await import(
    "../../../src/db/schema/playout-queue.schema.js"
  );
  const { content } = await import("../../../src/db/schema/content.schema.js");
  const { playoutItems } = await import("../../../src/db/schema/playout.schema.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");
  const { creatorProfiles } = await import(
    "../../../src/db/schema/creator.schema.js"
  );
  const { inArray } = await import("drizzle-orm");

  await db
    .delete(channelContent)
    .where(inArray(channelContent.channelId, CHANNEL_IDS));
  await db.delete(content).where(inArray(content.id, CONTENT_IDS));
  await db.delete(playoutItems).where(inArray(playoutItems.id, ITEM_IDS));
  await db.delete(channels).where(inArray(channels.id, CHANNEL_IDS));
  await db
    .delete(creatorProfiles)
    .where(inArray(creatorProfiles.id, CREATOR_IDS));
};

// ── Seed helper ──
const seedFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");
  const { content } = await import("../../../src/db/schema/content.schema.js");
  const { creatorProfiles } = await import(
    "../../../src/db/schema/creator.schema.js"
  );
  const { playoutItems } = await import("../../../src/db/schema/playout.schema.js");
  const { channelContent } = await import(
    "../../../src/db/schema/playout-queue.schema.js"
  );

  await db.insert(creatorProfiles).values([
    { id: CREATOR_A_ID, displayName: "Pool List Creator A" },
    { id: CREATOR_B_ID, displayName: "Pool List Creator B" },
  ]);

  await db.insert(channels).values([
    {
      id: PLATFORM_CHANNEL_ID,
      name: "Pool List Platform Channel",
      ownership: "platform",
      role: "playout",
      srsStreamName: PLATFORM_CHANNEL_ID,
      isActive: false,
    },
    {
      id: EMPTY_CHANNEL_ID,
      name: "Pool List Empty Channel",
      ownership: "platform",
      role: "playout",
      srsStreamName: EMPTY_CHANNEL_ID,
      isActive: false,
    },
    {
      id: CREATOR_CHANNEL_ID,
      name: "Pool List Creator Channel",
      ownership: "creator",
      role: "live-ingest",
      creatorId: CREATOR_A_ID,
      srsStreamName: CREATOR_CHANNEL_ID,
      isActive: false,
    },
    {
      id: ORPHAN_CREATOR_CHANNEL_ID,
      name: "Pool List Orphan Creator Channel",
      ownership: "creator",
      role: "live-ingest",
      creatorId: null,
      srsStreamName: ORPHAN_CREATOR_CHANNEL_ID,
      isActive: false,
    },
  ]);

  await db.insert(playoutItems).values([
    {
      id: PLAYOUT_PLAYED_ID,
      title: "Played Playout Track",
      duration: 180,
      s3KeyPrefix: `${PREFIX}/`,
      processingStatus: "ready",
      position: 9101,
    },
    {
      id: PLAYOUT_UNPLAYED_ID,
      title: "Unplayed Playout Track",
      duration: 240,
      s3KeyPrefix: `${PREFIX}/`,
      processingStatus: "ready",
      position: 9102,
    },
  ]);

  await db.insert(content).values([
    {
      id: CONTENT_A_PLAYED_ID,
      creatorId: CREATOR_A_ID,
      type: "video",
      title: "Played Creator Feature",
      duration: 300,
      processingStatus: "ready",
    },
    {
      id: CONTENT_A_DELETED_ID,
      creatorId: CREATOR_A_ID,
      type: "video",
      title: "Soft-Deleted Creator Feature",
      duration: 210,
      processingStatus: "ready",
      deletedAt: new Date("2026-04-17T09:00:00.000Z"),
    },
    {
      id: CONTENT_B_FOREIGN_ID,
      creatorId: CREATOR_B_ID,
      type: "video",
      title: "Foreign Creator Feature",
      duration: 360,
      processingStatus: "ready",
    },
  ]);

  await db.insert(channelContent).values([
    {
      id: `${PREFIX}-cc-1`,
      channelId: PLATFORM_CHANNEL_ID,
      playoutItemId: PLAYOUT_PLAYED_ID,
      contentId: null,
      lastPlayedAt: new Date("2026-04-18T12:00:00.000Z"),
      playCount: 4,
      createdAt: new Date("2026-04-10T10:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-2`,
      channelId: PLATFORM_CHANNEL_ID,
      playoutItemId: PLAYOUT_UNPLAYED_ID,
      contentId: null,
      lastPlayedAt: null,
      playCount: 0,
      createdAt: new Date("2026-04-11T10:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-3`,
      channelId: PLATFORM_CHANNEL_ID,
      playoutItemId: null,
      contentId: CONTENT_A_PLAYED_ID,
      lastPlayedAt: new Date("2026-04-18T14:30:00.000Z"),
      playCount: 2,
      createdAt: new Date("2026-04-12T10:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-platform-deleted`,
      channelId: PLATFORM_CHANNEL_ID,
      playoutItemId: null,
      contentId: CONTENT_A_DELETED_ID,
      lastPlayedAt: null,
      playCount: 0,
      createdAt: new Date("2026-04-12T12:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-creator-own`,
      channelId: CREATOR_CHANNEL_ID,
      playoutItemId: null,
      contentId: CONTENT_A_PLAYED_ID,
      lastPlayedAt: new Date("2026-04-18T15:00:00.000Z"),
      playCount: 1,
      createdAt: new Date("2026-04-13T10:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-creator-deleted`,
      channelId: CREATOR_CHANNEL_ID,
      playoutItemId: null,
      contentId: CONTENT_A_DELETED_ID,
      lastPlayedAt: new Date("2026-04-18T15:30:00.000Z"),
      playCount: 1,
      createdAt: new Date("2026-04-13T12:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-creator-foreign`,
      channelId: CREATOR_CHANNEL_ID,
      playoutItemId: null,
      contentId: CONTENT_B_FOREIGN_ID,
      lastPlayedAt: new Date("2026-04-18T16:00:00.000Z"),
      playCount: 3,
      createdAt: new Date("2026-04-14T10:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-creator-playout`,
      channelId: CREATOR_CHANNEL_ID,
      playoutItemId: PLAYOUT_PLAYED_ID,
      contentId: null,
      lastPlayedAt: null,
      playCount: 0,
      createdAt: new Date("2026-04-14T12:00:00.000Z"),
    },
    {
      id: `${PREFIX}-cc-orphan-content`,
      channelId: ORPHAN_CREATOR_CHANNEL_ID,
      playoutItemId: null,
      contentId: CONTENT_A_PLAYED_ID,
      lastPlayedAt: null,
      playCount: 0,
      createdAt: new Date("2026-04-14T14:00:00.000Z"),
    },
  ]);
};

// ── Tests ──

describe("content-pool listContent (real DB)", () => {
  beforeEach(async () => {
    await cleanupFixtures();
    await seedFixtures();
  });

  afterEach(cleanupFixtures);

  it("returns played and unplayed items with valid ISO timestamps for a platform channel", async () => {
    const { listContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );

    const result = await listContent(PLATFORM_CHANNEL_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(3);
    for (const item of result.value) {
      const parsed = ChannelContentSchema.safeParse(item);
      expect(parsed.success, `Schema mismatch for ${item.id}: ${JSON.stringify(item)}`).toBe(true);
    }

    const [playedPlayout, unplayedPlayout, playedContent] = result.value;
    expect(playedPlayout?.playoutItemId).toBe(PLAYOUT_PLAYED_ID);
    expect(playedPlayout?.lastPlayedAt).toBe("2026-04-18T12:00:00.000Z");
    expect(playedPlayout?.playCount).toBe(4);
    expect(playedPlayout?.createdAt).toBe("2026-04-10T10:00:00.000Z");

    expect(unplayedPlayout?.playoutItemId).toBe(PLAYOUT_UNPLAYED_ID);
    expect(unplayedPlayout?.lastPlayedAt).toBeNull();
    expect(unplayedPlayout?.playCount).toBe(0);

    expect(playedContent?.contentId).toBe(CONTENT_A_PLAYED_ID);
    expect(playedContent?.sourceType).toBe("content");
    expect(playedContent?.lastPlayedAt).toBe("2026-04-18T14:30:00.000Z");
    expect(playedContent?.playCount).toBe(2);
  });

  it("returns an empty array for a channel with no pool items", async () => {
    const { listContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );

    const result = await listContent(EMPTY_CHANNEL_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual([]);
  });

  it("returns only the owning creator's played content for a creator channel", async () => {
    const { listContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );

    const result = await listContent(CREATOR_CHANNEL_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toHaveLength(1);
    expect(result.value[0]?.contentId).toBe(CONTENT_A_PLAYED_ID);
    expect(result.value[0]?.lastPlayedAt).toBe("2026-04-18T15:00:00.000Z");
    expect(ChannelContentSchema.safeParse(result.value[0]).success).toBe(true);
  });

  it("keeps poolSize consistent with listContent when soft-deleted, foreign, or polluted rows exist", async () => {
    const { listContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );
    const { getChannelQueueStatus, getMultiChannelQueueStatus } = await import(
      "../../../src/services/playout/queue-status.js"
    );

    const [
      platformList,
      creatorList,
      emptyList,
      platformStatus,
      creatorStatus,
      emptyStatus,
      orphanStatus,
      batchStatus,
    ] = await Promise.all([
      listContent(PLATFORM_CHANNEL_ID),
      listContent(CREATOR_CHANNEL_ID),
      listContent(EMPTY_CHANNEL_ID),
      getChannelQueueStatus(PLATFORM_CHANNEL_ID),
      getChannelQueueStatus(CREATOR_CHANNEL_ID),
      getChannelQueueStatus(EMPTY_CHANNEL_ID),
      getChannelQueueStatus(ORPHAN_CREATOR_CHANNEL_ID),
      getMultiChannelQueueStatus(CHANNEL_IDS),
    ]);

    expect(platformList.ok).toBe(true);
    expect(creatorList.ok).toBe(true);
    expect(emptyList.ok).toBe(true);
    expect(platformStatus.ok).toBe(true);
    expect(creatorStatus.ok).toBe(true);
    expect(emptyStatus.ok).toBe(true);
    expect(orphanStatus.ok).toBe(true);
    if (
      !platformList.ok ||
      !creatorList.ok ||
      !emptyList.ok ||
      !platformStatus.ok ||
      !creatorStatus.ok ||
      !emptyStatus.ok ||
      !orphanStatus.ok
    ) {
      return;
    }

    // Platform channel: 2 playout items + 1 active content item (soft-deleted excluded)
    expect(platformList.value).toHaveLength(3);
    expect(platformStatus.value.poolSize).toBe(platformList.value.length);
    expect(batchStatus.get(PLATFORM_CHANNEL_ID)?.poolSize).toBe(platformList.value.length);

    // Creator channel: 1 own active content item (soft-deleted, foreign, playout excluded)
    expect(creatorList.value).toHaveLength(1);
    expect(creatorStatus.value.poolSize).toBe(creatorList.value.length);
    expect(batchStatus.get(CREATOR_CHANNEL_ID)?.poolSize).toBe(creatorList.value.length);

    // Empty channel: 0 in list and both status queries
    expect(emptyList.value).toHaveLength(0);
    expect(emptyStatus.value.poolSize).toBe(0);
    expect(batchStatus.get(EMPTY_CHANNEL_ID)?.poolSize).toBe(0);

    // Creator channel with null creatorId: fail-closed poolSize of 0
    expect(orphanStatus.value.poolSize).toBe(0);
    expect(batchStatus.get(ORPHAN_CREATOR_CHANNEL_ID)?.poolSize).toBe(0);
  });

  it("drops poolSize to 0 after a creator soft-deletes their sole pooled content item", async () => {
    const { db } = await import("../../../src/db/connection.js");
    const { content } = await import("../../../src/db/schema/content.schema.js");
    const { eq } = await import("drizzle-orm");
    const { listContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );
    const { getChannelQueueStatus, getMultiChannelQueueStatus } = await import(
      "../../../src/services/playout/queue-status.js"
    );

    await db
      .update(content)
      .set({ deletedAt: new Date("2026-04-19T00:00:00.000Z") })
      .where(eq(content.id, CONTENT_A_PLAYED_ID));

    const [creatorList, creatorStatus, batchStatus] = await Promise.all([
      listContent(CREATOR_CHANNEL_ID),
      getChannelQueueStatus(CREATOR_CHANNEL_ID),
      getMultiChannelQueueStatus([CREATOR_CHANNEL_ID]),
    ]);

    expect(creatorList.ok).toBe(true);
    expect(creatorStatus.ok).toBe(true);
    if (!creatorList.ok || !creatorStatus.ok) return;

    expect(creatorList.value).toHaveLength(0);
    expect(creatorStatus.value.poolSize).toBe(0);
    expect(batchStatus.get(CREATOR_CHANNEL_ID)?.poolSize).toBe(0);
  });

  it("returns NotFoundError for an unknown channel", async () => {
    const { listContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );

    const result = await listContent(`${PREFIX}-nonexistent-channel`);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.statusCode).toBe(404);
  });
});
