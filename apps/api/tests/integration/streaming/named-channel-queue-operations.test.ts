/**
 * Integration test: queue operations act only on the channel they name.
 *
 * Queue controls exist only under `/channels/:channelId/…`. Nothing resolves a
 * "default" channel: with several active playout channels there is no row an
 * un-named operation could legitimately pick, so each route is given its channel
 * and must touch nothing else. With two active platform playout channels seeded,
 * a skip, a queue insert and a status read against one channel leave the other
 * channel's queue untouched.
 *
 * Service-layer approach matching the existing integration harness: real
 * Postgres, real imports, no vi.mock, and a stub Liquidsoap client so the
 * running engine is never called.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
});

// ── Stable test IDs ──
// Prefixed so they can be deleted in cleanup even if a test fails partway.
const PREFIX = "test-ncq"; // named-channel queue operations
const CHANNEL_A_ID = `${PREFIX}-channel-a`;
const CHANNEL_B_ID = `${PREFIX}-channel-b`;
const ITEM_A_ID = `${PREFIX}-item-a`;
const ITEM_B_ID = `${PREFIX}-item-b`;
const ITEM_C_ID = `${PREFIX}-item-c`;
const QUEUE_A_PLAYING_ID = `${PREFIX}-queue-a-playing`;
const QUEUE_B_PLAYING_ID = `${PREFIX}-queue-b-playing`;
const QUEUE_B_NEXT_ID = `${PREFIX}-queue-b-next`;

type QueueEntryState = { id: string; status: string; position: number };

// ── Fixture helpers ──
// Each helper imports afresh: vi.resetModules() runs after every test.

const cleanupFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { playoutQueue, channelContent } = await import(
    "../../../src/db/schema/playout-queue.schema.js"
  );
  const { channels } = await import(
    "../../../src/db/schema/streaming.schema.js"
  );
  const { playoutItems } = await import(
    "../../../src/db/schema/playout.schema.js"
  );
  const { inArray } = await import("drizzle-orm");

  // Delete child rows first to respect FK constraints
  await db
    .delete(playoutQueue)
    .where(inArray(playoutQueue.channelId, [CHANNEL_A_ID, CHANNEL_B_ID]));
  await db
    .delete(channelContent)
    .where(inArray(channelContent.channelId, [CHANNEL_A_ID, CHANNEL_B_ID]));
  await db
    .delete(playoutItems)
    .where(inArray(playoutItems.id, [ITEM_A_ID, ITEM_B_ID, ITEM_C_ID]));
  await db
    .delete(channels)
    .where(inArray(channels.id, [CHANNEL_A_ID, CHANNEL_B_ID]));
};

const seedFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import(
    "../../../src/db/schema/streaming.schema.js"
  );
  const { playoutItems } = await import(
    "../../../src/db/schema/playout.schema.js"
  );
  const { playoutQueue } = await import(
    "../../../src/db/schema/playout-queue.schema.js"
  );

  // Two active platform playout channels — the condition under which an
  // un-named "default channel" lookup would have to pick one arbitrarily.
  await db.insert(channels).values([
    {
      id: CHANNEL_A_ID,
      name: "Channel A",
      ownership: "platform",
      role: "playout",
      srsStreamName: `${CHANNEL_A_ID}-srs`,
      isActive: true,
    },
    {
      id: CHANNEL_B_ID,
      name: "Channel B",
      ownership: "platform",
      role: "playout",
      srsStreamName: `${CHANNEL_B_ID}-srs`,
      isActive: true,
    },
  ]);

  // Library items with a playable rendition.
  await db.insert(playoutItems).values([
    {
      id: ITEM_A_ID,
      title: "On A",
      s3KeyPrefix: `playout/${ITEM_A_ID}/`,
      rendition1080pKey: `${ITEM_A_ID}/1080p.mp4`,
      processingStatus: "ready",
      position: 999997,
    },
    {
      id: ITEM_B_ID,
      title: "On B",
      s3KeyPrefix: `playout/${ITEM_B_ID}/`,
      rendition1080pKey: `${ITEM_B_ID}/1080p.mp4`,
      processingStatus: "ready",
      position: 999998,
    },
    {
      id: ITEM_C_ID,
      title: "On C",
      s3KeyPrefix: `playout/${ITEM_C_ID}/`,
      rendition1080pKey: `${ITEM_C_ID}/1080p.mp4`,
      processingStatus: "ready",
      position: 999999,
    },
  ]);

  // Something is playing on each channel; B also has one entry queued.
  await db.insert(playoutQueue).values([
    {
      id: QUEUE_A_PLAYING_ID,
      channelId: CHANNEL_A_ID,
      playoutItemId: ITEM_A_ID,
      position: 1,
      status: "playing",
      pushedToLiquidsoap: true,
    },
    {
      id: QUEUE_B_PLAYING_ID,
      channelId: CHANNEL_B_ID,
      playoutItemId: ITEM_B_ID,
      position: 1,
      status: "playing",
      pushedToLiquidsoap: true,
    },
    {
      id: QUEUE_B_NEXT_ID,
      channelId: CHANNEL_B_ID,
      playoutItemId: ITEM_C_ID,
      position: 2,
      status: "queued",
      pushedToLiquidsoap: true,
    },
  ]);
};

/** One channel's queue rows, by position: the whole observable state an operation could alter. */
const readQueue = async (channelId: string): Promise<QueueEntryState[]> => {
  const { db } = await import("../../../src/db/connection.js");
  const { playoutQueue } = await import(
    "../../../src/db/schema/playout-queue.schema.js"
  );
  const { asc, eq } = await import("drizzle-orm");

  return db
    .select({
      id: playoutQueue.id,
      status: playoutQueue.status,
      position: playoutQueue.position,
    })
    .from(playoutQueue)
    .where(eq(playoutQueue.channelId, channelId))
    .orderBy(asc(playoutQueue.position));
};

const createOrchestrator = async () => {
  const { createPlayoutOrchestrator } = await import(
    "../../../src/services/playout-orchestrator.js"
  );
  const { createStubLiquidsoapClient } = await import(
    "../../../src/services/liquidsoap-client.js"
  );
  return createPlayoutOrchestrator(createStubLiquidsoapClient());
};

/** Both seeded channels are active playout channels, alongside whatever else the database holds. */
const expectTwoActivePlayoutChannels = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import(
    "../../../src/db/schema/streaming.schema.js"
  );
  const { and, eq } = await import("drizzle-orm");

  const active = await db
    .select({ id: channels.id })
    .from(channels)
    .where(and(eq(channels.role, "playout"), eq(channels.isActive, true)));
  expect(active.map((row) => row.id)).toEqual(
    expect.arrayContaining([CHANNEL_A_ID, CHANNEL_B_ID]),
  );
};

// ── Tests ──

describe("queue operations act only on the channel they name (real DB)", () => {
  beforeEach(async () => {
    await cleanupFixtures();
    await seedFixtures();
  });

  afterEach(async () => {
    await cleanupFixtures();
  });

  it("skip retires the named channel's playing entry, promotes its next entry and leaves the other channel untouched", async () => {
    await expectTwoActivePlayoutChannels();
    const orchestrator = await createOrchestrator();
    const channelABefore = await readQueue(CHANNEL_A_ID);
    expect(channelABefore).toEqual([
      { id: QUEUE_A_PLAYING_ID, status: "playing", position: 1 },
    ]);

    const result = await orchestrator.skip(CHANNEL_B_ID);

    expect(result.ok).toBe(true);
    expect(await readQueue(CHANNEL_A_ID)).toEqual(channelABefore);
    expect(await readQueue(CHANNEL_B_ID)).toEqual([
      { id: QUEUE_B_PLAYING_ID, status: "played", position: 1 },
      { id: QUEUE_B_NEXT_ID, status: "playing", position: 2 },
    ]);
  });

  it("a queue insert lands on the named channel only", async () => {
    await expectTwoActivePlayoutChannels();
    const orchestrator = await createOrchestrator();
    const channelABefore = await readQueue(CHANNEL_A_ID);

    const result = await orchestrator.insertIntoQueue(CHANNEL_B_ID, {
      playoutItemId: ITEM_A_ID,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.channelId).toBe(CHANNEL_B_ID);
    expect(await readQueue(CHANNEL_A_ID)).toEqual(channelABefore);
    expect(await readQueue(CHANNEL_B_ID)).toEqual([
      { id: QUEUE_B_PLAYING_ID, status: "playing", position: 1 },
      { id: QUEUE_B_NEXT_ID, status: "queued", position: 2 },
      { id: result.value.id, status: "queued", position: 3 },
    ]);
  });

  it("queue status reports the named channel's entries only", async () => {
    await expectTwoActivePlayoutChannels();
    const orchestrator = await createOrchestrator();

    const channelB = await orchestrator.getChannelQueueStatus(CHANNEL_B_ID);
    const channelA = await orchestrator.getChannelQueueStatus(CHANNEL_A_ID);

    expect(channelB.ok && channelA.ok).toBe(true);
    if (!channelB.ok || !channelA.ok) return;
    expect(channelB.value).toMatchObject({
      channelId: CHANNEL_B_ID,
      channelName: "Channel B",
      nowPlaying: { id: QUEUE_B_PLAYING_ID, channelId: CHANNEL_B_ID },
    });
    expect(channelB.value.upcoming.map((entry) => entry.id)).toEqual([
      QUEUE_B_NEXT_ID,
    ]);
    expect(channelA.value).toMatchObject({
      channelId: CHANNEL_A_ID,
      channelName: "Channel A",
      nowPlaying: { id: QUEUE_A_PLAYING_ID, channelId: CHANNEL_A_ID },
      upcoming: [],
    });
  });
});
