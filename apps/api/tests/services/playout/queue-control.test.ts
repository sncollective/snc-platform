import { PgDialect, getTableConfig } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { ok } from "@snc/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { channelContent } from "../../../src/db/schema/playout-queue.schema.js";
import type { LiquidsoapClient } from "../../../src/services/liquidsoap-client.js";
import type { selectPlayoutRenditionUri } from "../../../src/services/playout-utils.js";
import type {
  QueueControlLogger,
} from "../../../src/services/playout/queue-control.js";
import type { QueueRow } from "../../../src/services/playout-queue-transitions.js";

// ── In-memory queue store ──

type PoolRow = typeof channelContent.$inferSelect;
/** The playout-item columns the rendition lookup reads. */
type TrackRow = Pick<
  Parameters<typeof selectPlayoutRenditionUri>[0],
  "id" | "rendition1080pKey" | "rendition720pKey" | "rendition480pKey" | "sourceKey"
>;

type Store = {
  /** Queue rows in play order (ascending position). */
  queue: QueueRow[];
  pool: PoolRow[];
  tracks: TrackRow[];
};

// Stands in for the rows a track-started event reads and writes, so a test observes what
// the handler did to the queue rather than the order of its queries. Every Drizzle
// condition is rendered with the real pg dialect and matched on table and SQL text: a
// query this store does not model throws instead of answering with unrelated rows.

const QUEUE_BY_STATUS_SQL =
  '("playout_queue"."channel_id" = $1 and "playout_queue"."status" = $2)';
const QUEUE_BY_ID_SQL = '"playout_queue"."id" = $1';
const POOL_BY_TRACK_SQL =
  '("channel_content"."channel_id" = $1 and "channel_content"."playout_item_id" = $2)';
const TRACK_BY_ID_SQL = '"playout_items"."id" = $1';

const createDb = (store: Store) => {
  const dialect = new PgDialect();

  const unmodelled = (table: PgTable, sql: string): Error =>
    new Error(
      `queue store does not model: ${getTableConfig(table).name} where ${sql}`,
    );

  const read = (table: PgTable, condition: SQL): unknown[] => {
    const { sql, params } = dialect.sqlToQuery(condition);
    const name = getTableConfig(table).name;

    if (name === "playout_queue" && sql === QUEUE_BY_STATUS_SQL) {
      const [channelId, status] = params;
      if (typeof channelId !== "string" || typeof status !== "string") {
        throw unmodelled(table, sql);
      }
      return store.queue.filter(
        (row) => row.channelId === channelId && row.status === status,
      );
    }
    if (name === "playout_items" && sql === TRACK_BY_ID_SQL) {
      return store.tracks.filter((row) => row.id === params[0]);
    }
    throw unmodelled(table, sql);
  };

  const write = (
    table: PgTable,
    condition: SQL,
    values: Record<string, unknown>,
  ): void => {
    const { sql, params } = dialect.sqlToQuery(condition);
    const name = getTableConfig(table).name;
    const { lastPlayedAt } = values;

    if (name === "playout_queue" && sql === QUEUE_BY_ID_SQL) {
      const row = store.queue.find((candidate) => candidate.id === params[0]);
      if (!row) throw new Error(`queue store has no row ${String(params[0])}`);
      Object.assign(row, values);
      return;
    }
    if (name === "channel_content" && sql === POOL_BY_TRACK_SQL) {
      if (!(lastPlayedAt instanceof Date)) {
        throw new Error("queue store expects a Date for lastPlayedAt");
      }
      for (const row of store.pool) {
        if (row.channelId !== params[0] || row.playoutItemId !== params[1]) continue;
        row.lastPlayedAt = lastPlayedAt;
        row.playCount += 1; // the handler's `play_count + 1` expression
      }
      return;
    }
    throw unmodelled(table, sql);
  };

  return {
    select: () => ({
      from: (table: PgTable) => ({
        where: (condition: SQL) => {
          const rows = read(table, condition);
          // Awaitable directly, and chainable into `.orderBy().limit()` as the
          // transitions module does. Rows are already in play order, so ordering is a no-op.
          return Object.assign(Promise.resolve(rows), {
            orderBy: () => ({
              limit: (count: number) => Promise.resolve(rows.slice(0, count)),
            }),
          });
        },
      }),
    }),
    update: (table: PgTable) => ({
      set: (values: Record<string, unknown>) => ({
        where: (condition: SQL) => {
          write(table, condition, values);
          return Promise.resolve([]);
        },
      }),
    }),
  };
};

// ── Module setup ──

/**
 * Import the queue-control module against `store`. Auto-fill and the prefetch push are
 * reduced to spies (their own behaviour is covered elsewhere); the URI resolver stays
 * real so the comparison uses the URI a track is actually pushed under.
 */
const setupModule = async (store: Store) => {
  const autoFill = vi.fn();
  const belowAutoFillThreshold = vi.fn(async () => false);
  const pushPrefetchBuffer = vi.fn();
  const publish = vi.fn();

  vi.doMock("../../../src/db/connection.js", () => ({ db: createDb(store) }));
  vi.doMock("../../../src/config.js", () => ({
    config: { S3_BUCKET: "snc-storage" },
  }));
  vi.doMock("../../../src/logging/logger.js", () => ({
    rootLogger: {
      child: () => ({
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn(),
      }),
    },
  }));
  vi.doMock("../../../src/services/channels.js", () => ({
    findChannelCreatorId: async () => null,
  }));
  vi.doMock("../../../src/services/event-bus.js", () => ({
    eventBus: { publish },
  }));
  vi.doMock("../../../src/services/playout/auto-fill.js", () => ({
    autoFill,
    queueDepthBelowAutoFillThreshold: belowAutoFillThreshold,
  }));
  vi.doMock(
    "../../../src/services/playout/prefetch.js",
    async (importOriginal) => ({
      ...(await importOriginal<
        typeof import("../../../src/services/playout/prefetch.js")
      >()),
      pushPrefetchBuffer,
    }),
  );

  const { onTrackStarted, skip } = await import(
    "../../../src/services/playout/queue-control.js"
  );
  return {
    onTrackStarted,
    skip,
    autoFill,
    belowAutoFillThreshold,
    pushPrefetchBuffer,
    publish,
  };
};

// ── Fixtures ──

const CHANNEL_ID = "channel-1";

const client: LiquidsoapClient = {
  pushTrack: async () => ok(undefined),
  skipTrack: async () => ok(undefined),
  getNowPlaying: async () => null,
  armQueue: async () => ok(undefined),
};

const logger: QueueControlLogger = {
  info: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
};

/** A playout item with a 1080p rendition. */
const makeTrack = (id: string): TrackRow => ({
  id,
  rendition1080pKey: `playout/${id}/1080p.mp4`,
  rendition720pKey: null,
  rendition480pKey: null,
  sourceKey: `playout/${id}/source.mp4`,
});

/** The URI a track is pushed to Liquidsoap under, which its track-started event echoes back. */
const pushedUri = (id: string): string =>
  `s3://snc-storage/playout/${id}/1080p.mp4`;

const makeQueueRow = (
  id: string,
  position: number,
  status: "queued" | "playing",
  trackId: string,
): QueueRow => ({
  id,
  channelId: CHANNEL_ID,
  playoutItemId: trackId,
  contentId: null,
  position,
  status,
  pushedToLiquidsoap: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
});

/** A channel whose pool holds `tracks` and whose queue holds `queue`. */
const createStore = (queue: QueueRow[], tracks: string[]): Store => ({
  queue,
  pool: tracks.map((trackId) => ({
    id: `pool-${trackId}`,
    channelId: CHANNEL_ID,
    playoutItemId: trackId,
    contentId: null,
    lastPlayedAt: null,
    playCount: 0,
    createdAt: new Date("2026-01-01T00:00:00Z"),
  })),
  tracks: tracks.map(makeTrack),
});

/** `<id> <status>` per queue row in play order: everything a delivery can change in the queue. */
const queueState = (store: Store): string[] =>
  store.queue.map((row) => `${row.id} ${row.status}`);

const playCounts = (store: Store): number[] =>
  store.pool.map((row) => row.playCount);

/** `a` playing, then `b` and `c` queued — the queue as it stands while `a` airs. */
const playingAThenBAndC = (): Store =>
  createStore(
    [
      makeQueueRow("a", 1, "playing", "track-a"),
      makeQueueRow("b", 2, "queued", "track-b"),
      makeQueueRow("c", 3, "queued", "track-c"),
    ],
    ["track-a", "track-b", "track-c"],
  );

// ── Tests ──

describe("playout queue-control track-started events", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("advances once when Liquidsoap delivers the same track-started event twice", async () => {
    const store = playingAThenBAndC();
    const {
      onTrackStarted,
      autoFill,
      belowAutoFillThreshold,
      pushPrefetchBuffer,
      publish,
    } = await setupModule(store);

    // b starts: a retires and b is promoted.
    await onTrackStarted(CHANNEL_ID, pushedUri("track-b"), client, logger);
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
    vi.clearAllMocks();

    // The same delivery arrives again.
    const result = await onTrackStarted(
      CHANNEL_ID,
      pushedUri("track-b"),
      client,
      logger,
    );

    expect(result.ok).toBe(true);
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
    expect(playCounts(store)).toEqual([1, 0, 0]);
    expect(belowAutoFillThreshold).not.toHaveBeenCalled();
    expect(autoFill).not.toHaveBeenCalled();
    expect(pushPrefetchBuffer).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it("does not advance again when the event confirms the entry a skip already promoted", async () => {
    const store = playingAThenBAndC();
    const { onTrackStarted, skip } = await setupModule(store);

    await skip(CHANNEL_ID, client, logger);
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);

    // Liquidsoap starts b and reports it.
    await onTrackStarted(CHANNEL_ID, pushedUri("track-b"), client, logger);

    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
  });

  it("still advances when the next queued entry is another copy of the playing track", async () => {
    const store = createStore(
      [
        makeQueueRow("a", 1, "playing", "track-a"),
        makeQueueRow("a-again", 2, "queued", "track-a"),
        makeQueueRow("b", 3, "queued", "track-b"),
      ],
      ["track-a", "track-b"],
    );
    const { onTrackStarted } = await setupModule(store);

    // The second copy of track-a starts; its URI is the same as the retiring entry's.
    await onTrackStarted(CHANNEL_ID, pushedUri("track-a"), client, logger);

    expect(queueState(store)).toEqual(["a played", "a-again playing", "b queued"]);
  });
});
