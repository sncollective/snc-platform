import { PgDialect, getTableConfig } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { ok } from "@snc/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { channelContent } from "../../../src/db/schema/playout-queue.schema.js";
import type { LiquidsoapClient } from "../../../src/services/liquidsoap-client.js";
import type { playoutItems } from "../../../src/db/schema/playout.schema.js";
import type { QueueRow } from "../../../src/services/playout-queue-transitions.js";

// ── In-memory queue store ──

type PoolRow = typeof channelContent.$inferSelect;
/** The playout-item columns the rendition lookup reads. */
type TrackRow = Pick<
  typeof playoutItems.$inferSelect,
  "id" | "rendition1080pKey" | "rendition720pKey" | "rendition480pKey" | "sourceKey"
>;
/** The creator-content columns URI resolution and soft-deletion retirement read. */
type ContentRow = {
  id: string;
  mediaKey: string | null;
  transcodedMediaKey: string | null;
  deletedAt: Date | null;
};

type Store = {
  /** Queue rows in play order (ascending position). */
  queue: QueueRow[];
  pool: PoolRow[];
  tracks: TrackRow[];
  content: ContentRow[];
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
const CONTENT_BY_ID_SQL = '"content"."id" = $1';
const SOFT_DELETED_JOIN_SQL = '"playout_queue"."content_id" = "content"."id"';
const SOFT_DELETED_QUEUE_SQL =
  '("playout_queue"."channel_id" = $1 and "playout_queue"."status" = $2 and "playout_queue"."pushed_to_liquidsoap" = $3 and "content"."deleted_at" is not null)';

/**
 * A `db` over `store`. Besides the row reads and writes a track-started event
 * makes, it answers the queue-depth count auto-fill reads and the raw candidate
 * query auto-fill issues, and counts both.
 */
const createDb = (store: Store) => {
  const dialect = new PgDialect();
  const reads = { depth: 0, autoFillCandidates: 0 };

  const unmodelled = (table: PgTable, sql: string): Error =>
    new Error(
      `queue store does not model: ${getTableConfig(table).name} where ${sql}`,
    );

  const readSoftDeletedQueue = (condition: SQL): QueueRow[] => {
    const { sql, params } = dialect.sqlToQuery(condition);
    if (sql !== SOFT_DELETED_QUEUE_SQL) {
      throw new Error(`queue store got an unexpected retirement predicate: ${sql}`);
    }
    const [channelId, status, pushedToLiquidsoap] = params;
    if (
      typeof channelId !== "string" ||
      status !== "queued" ||
      pushedToLiquidsoap !== false
    ) {
      throw new Error("queue store got unexpected retirement parameters");
    }

    return store.queue.filter(
      (row) =>
        row.channelId === channelId &&
        row.status === status &&
        row.pushedToLiquidsoap === pushedToLiquidsoap &&
        store.content.some(
          (item) => item.id === row.contentId && item.deletedAt !== null,
        ),
    );
  };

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
    if (name === "content" && sql === CONTENT_BY_ID_SQL) {
      return store.content.filter((row) => row.id === params[0]);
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
    select: (projection: Record<string, unknown> | undefined) => ({
      from: (table: PgTable) => ({
        where: (condition: SQL) => {
          // A depth count projects `count(*)` instead of queue rows.
          if (projection !== undefined && "count" in projection) {
            reads.depth += 1;
            const active = store.queue.filter(
              (row) => row.status === "queued" || row.status === "playing",
            ).length;
            return Promise.resolve([{ count: active }]);
          }

          const rows = read(table, condition);
          // Awaitable directly, and chainable into `.orderBy().limit()` as the
          // transitions module does. Rows are already in play order, so ordering is a no-op.
          return Object.assign(Promise.resolve(rows), {
            orderBy: () => ({
              limit: (count: number) => Promise.resolve(rows.slice(0, count)),
            }),
          });
        },
        innerJoin: (joinedTable: PgTable, joinCondition: SQL) => {
          const join = dialect.sqlToQuery(joinCondition);
          if (
            getTableConfig(table).name !== "playout_queue" ||
            getTableConfig(joinedTable).name !== "content" ||
            join.sql !== SOFT_DELETED_JOIN_SQL
          ) {
            throw new Error(`queue store does not model join: ${join.sql}`);
          }
          return {
            where: (condition: SQL) => ({
              orderBy: () => Promise.resolve(readSoftDeletedQueue(condition)),
            }),
          };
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
    delete: (table: PgTable) => ({
      where: (condition: SQL) => {
        const { sql, params } = dialect.sqlToQuery(condition);
        if (getTableConfig(table).name !== "playout_queue" || sql !== QUEUE_BY_ID_SQL) {
          throw unmodelled(table, sql);
        }
        const index = store.queue.findIndex((row) => row.id === params[0]);
        if (index < 0) throw new Error(`queue store has no row ${String(params[0])}`);
        store.queue.splice(index, 1);
        return Promise.resolve([]);
      },
    }),
    // Auto-fill looks for pool candidates with raw SQL; the pool is always empty here.
    execute: (_query: SQL) => {
      reads.autoFillCandidates += 1;
      return Promise.resolve([]);
    },
    reads,
  };
};

// ── Module setup ──

/**
 * Import the queue-control module against `store`. Auto-fill stays real so a test
 * sees how many times a delivery reads the queue depth before offering a refill; the
 * pool scope resolves to the platform pool and the prefetch push is a spy (covered
 * elsewhere). Soft-deletion retirement and URI resolution stay real so these tests
 * exercise their interaction with queue advancement.
 */
const setupModule = async (store: Store) => {
  const pushPrefetchBuffer = vi.fn();
  const publish = vi.fn();
  const db = createDb(store);

  vi.doMock("../../../src/db/connection.js", () => ({ db }));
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
  vi.doMock("../../../src/services/playout/pool-scope.js", () => ({
    resolvePoolScope: async () => ok({ allCreators: true }),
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
    db,
    pushPrefetchBuffer,
    publish,
  };
};

/** `<depth reads, candidate queries>` a delivery made while offering a refill. */
const refillReads = (db: ReturnType<typeof createDb>): [number, number] => [
  db.reads.depth,
  db.reads.autoFillCandidates,
];

// ── Fixtures ──

const CHANNEL_ID = "channel-1";

const client: LiquidsoapClient = {
  pushTrack: async () => ok(undefined),
  skipTrack: async () => ok(undefined),
  getNowPlaying: async () => null,
  armQueue: async () => ok(undefined),
};

// Typed structurally at each call site, as the handlers' own logger parameters are private.
const logger = {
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

const makeContentQueueRow = (
  id: string,
  position: number,
  contentId: string,
  pushedToLiquidsoap: boolean,
): QueueRow => ({
  ...makeQueueRow(id, position, "queued", "unused-track"),
  playoutItemId: null,
  contentId,
  pushedToLiquidsoap,
});

const makeContent = (id: string, deletedAt: Date | null): ContentRow => ({
  id,
  mediaKey: `media/${id}.mp4`,
  transcodedMediaKey: null,
  deletedAt,
});

const contentUri = (id: string): string =>
  `s3://snc-storage/media/${id}.mp4`;

/** A channel whose pool holds `tracks` and whose queue holds `queue`. */
const createStore = (
  queue: QueueRow[],
  tracks: string[],
  content: ContentRow[] = [],
): Store => ({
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
  content,
});

/** `<id> <status>` per queue row in play order: everything a delivery can change in the queue. */
const queueState = (store: Store): string[] =>
  store.queue.map((row) => `${row.id} ${row.status}`);

const playCounts = (store: Store): number[] =>
  store.pool.map((row) => row.playCount);

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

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

/** `a` playing, soft-deleted creator content `b` queued, then eligible `c`. */
const playingAThenDeletedBAndC = (pushedToLiquidsoap: boolean): Store =>
  createStore(
    [
      makeQueueRow("a", 1, "playing", "track-a"),
      makeContentQueueRow("b", 2, "content-b", pushedToLiquidsoap),
      makeQueueRow("c", 3, "queued", "track-c"),
    ],
    ["track-a", "track-c"],
    [makeContent("content-b", new Date("2026-12-01T00:00:00Z"))],
  );

// ── Tests ──

describe("playout queue-control track-started events", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("advances once when Liquidsoap delivers the same track-started event twice", async () => {
    const store = playingAThenBAndC();
    const { onTrackStarted, db, pushPrefetchBuffer, publish } = await setupModule(store);

    // b starts: a retires and b is promoted.
    await onTrackStarted(CHANNEL_ID, pushedUri("track-b"), client, logger);
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
    expect(refillReads(db)).toEqual([1, 1]);
    vi.clearAllMocks();
    const readsAfterFirstDelivery = refillReads(db);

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
    // An event the queue already applied changes nothing: no depth read, no refill.
    expect(refillReads(db)).toEqual(readsAfterFirstDelivery);
    expect(pushPrefetchBuffer).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it("reads the queue depth once when a track-started event leaves the queue below the refill threshold", async () => {
    const store = playingAThenBAndC();
    const { onTrackStarted, db } = await setupModule(store);

    await onTrackStarted(CHANNEL_ID, pushedUri("track-b"), client, logger);

    // Two entries remain active, so auto-fill reads the depth and looks for candidates.
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
    expect(refillReads(db)).toEqual([1, 1]);
  });

  it("reads the queue depth once when a skip leaves the queue below the refill threshold", async () => {
    const store = playingAThenBAndC();
    const { skip, db } = await setupModule(store);

    await skip(CHANNEL_ID, client, logger);

    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
    expect(refillReads(db)).toEqual([1, 1]);
  });

  it("offers no refill once auto-fill has read a queue at the threshold depth", async () => {
    const letters = ["a", "b", "c", "d", "e", "f"] as const;
    const store = createStore(
      letters.map((letter, index) =>
        makeQueueRow(letter, index + 1, index === 0 ? "playing" : "queued", `track-${letter}`),
      ),
      [...letters],
    );
    const { skip, db } = await setupModule(store);

    await skip(CHANNEL_ID, client, logger);

    // Five entries remain active: auto-fill applies its own threshold and stops
    // after the depth read, which is why the caller needs no separate check.
    expect(refillReads(db)).toEqual([1, 0]);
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

  it("serializes a track-started event triggered while skip is advancing the queue", async () => {
    const store = playingAThenBAndC();
    const { onTrackStarted, skip } = await setupModule(store);
    const skipEntered = deferred();
    const finishSkip = deferred();
    let trackEvent!: Promise<unknown>;
    const racingClient: LiquidsoapClient = {
      ...client,
      skipTrack: async () => {
        // Liquidsoap starts b while skip still holds its channel transition.
        trackEvent = onTrackStarted(
          CHANNEL_ID,
          pushedUri("track-b"),
          racingClient,
          logger,
        );
        skipEntered.resolve();
        await finishSkip.promise;
        return ok(undefined);
      },
    };

    const skipping = skip(CHANNEL_ID, racingClient, logger);
    await skipEntered.promise;
    // Let an unserialized event run through the in-memory DB before allowing
    // skipTrack to return; the lock instead keeps it queued behind skip.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(queueState(store)).toEqual(["a played", "b queued", "c queued"]);

    finishSkip.resolve();
    await Promise.all([skipping, trackEvent]);

    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
    expect(store.queue.filter((row) => row.status === "playing")).toHaveLength(1);
    expect(playCounts(store)).toEqual([0, 0, 0]);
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

  it("keeps pushed soft-deleted content through skip and recognizes its track-started echo", async () => {
    const store = playingAThenDeletedBAndC(true);
    const { onTrackStarted, skip } = await setupModule(store);

    await skip(CHANNEL_ID, client, logger);

    // b is already buffered, so retirement leaves it for skip to promote.
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);

    await onTrackStarted(CHANNEL_ID, contentUri("content-b"), client, logger);

    // The echo confirms b rather than advancing a second time and skipping c.
    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
  });

  it("promotes pushed soft-deleted content on its natural track-started event", async () => {
    const store = playingAThenDeletedBAndC(true);
    const { onTrackStarted } = await setupModule(store);

    await onTrackStarted(CHANNEL_ID, contentUri("content-b"), client, logger);

    expect(queueState(store)).toEqual(["a played", "b playing", "c queued"]);
  });

  it("retires unpushed soft-deleted content before skip promotes the next eligible row", async () => {
    const store = playingAThenDeletedBAndC(false);
    const { skip } = await setupModule(store);

    await skip(CHANNEL_ID, client, logger);

    expect(queueState(store)).toEqual(["a played", "c playing"]);
  });

  it("retires unpushed soft-deleted content before a track-started event promotes the next eligible row", async () => {
    const store = playingAThenDeletedBAndC(false);
    const { onTrackStarted } = await setupModule(store);

    await onTrackStarted(CHANNEL_ID, contentUri("content-b"), client, logger);

    expect(queueState(store)).toEqual(["a played", "c playing"]);
  });
});
