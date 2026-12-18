import { afterEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import type { PgTable } from "drizzle-orm/pg-core";
import { ok } from "@snc/shared";

import type { LiquidsoapClient } from "../../../src/services/liquidsoap-client.js";

type QueueEntry = {
  id: string;
  channelId: string;
  playoutItemId: string | null;
  contentId: string | null;
  position: number;
  status: "queued" | "playing";
  pushedToLiquidsoap: boolean;
};

type ContentEntry = {
  id: string;
  title: string;
  mediaKey: string | null;
  transcodedMediaKey: string | null;
  deletedAt: Date | null;
};

type Store = {
  queue: QueueEntry[];
  content: ContentEntry[];
};

const mockRemoveQueued = vi.fn();

/** Model only the queue, content, and pushed-flag operations prefetch performs. */
const createDb = (store: Store) => {
  const dialect = new PgDialect();

  return {
    select: vi.fn(() => ({
      from: (table: unknown) => ({
        where: (condition: SQL) => {
          const tableName = getTableConfig(table as PgTable).name;
          if (tableName === "playout_queue") {
            return {
              orderBy: () => ({
                limit: (limit: number) => Promise.resolve(
                  store.queue
                    .filter((entry) => !entry.pushedToLiquidsoap)
                    .sort((a, b) => a.position - b.position)
                    .slice(0, limit),
                ),
              }),
            };
          }
          if (tableName === "content") {
            const query = dialect.sqlToQuery(condition);
            const row = store.content.find((entry) => entry.id === query.params[0]);
            const excludesDeleted = query.sql.includes("deleted_at");
            return Promise.resolve(
              row && (!excludesDeleted || row.deletedAt === null) ? [row] : [],
            );
          }
          throw new Error("Unexpected prefetch table read");
        },
      }),
    })),
    update: vi.fn(() => ({
      set: (values: { pushedToLiquidsoap: boolean }) => ({
        where: (condition: SQL) => {
          const query = dialect.sqlToQuery(condition);
          const row = store.queue.find((entry) => entry.id === query.params[0]);
          if (row) row.pushedToLiquidsoap = values.pushedToLiquidsoap;
          return Promise.resolve([]);
        },
      }),
    })),
  };
};

const setupModule = async (store: Store) => {
  const db = createDb(store);
  vi.doMock("../../../src/db/connection.js", () => ({ db }));
  vi.doMock("../../../src/config.js", () => ({ config: { S3_BUCKET: "test-bucket" } }));
  vi.doMock("../../../src/services/playout-queue-transitions.js", () => ({
    removeQueued: mockRemoveQueued,
  }));
  mockRemoveQueued.mockImplementation(async (entry: { id: string }) => {
    store.queue = store.queue.filter((candidate) => candidate.id !== entry.id);
    return ok(undefined);
  });

  return await import("../../../src/services/playout/prefetch.js");
};

const queuedContent = (id: string, position: number, status: "queued" | "playing" = "queued"): QueueEntry => ({
  id: `queue-${id}`,
  channelId: "channel-1",
  playoutItemId: null,
  contentId: id,
  position,
  status,
  pushedToLiquidsoap: false,
});

const contentEntry = (id: string, deletedAt: Date | null = null): ContentEntry => ({
  id,
  title: `Title ${id}`,
  mediaKey: `media/${id}.mp4`,
  transcodedMediaKey: null,
  deletedAt,
});

const makeClient = () => ({
  pushTrack: vi.fn().mockResolvedValue(ok(undefined)),
  skipTrack: vi.fn(),
  getNowPlaying: vi.fn(),
  armQueue: vi.fn(),
}) satisfies LiquidsoapClient;

const logger = { warn: vi.fn() };

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("playout prefetch eligibility", () => {
  it("retires a full page of deleted rows and backfills with the next playable entry", async () => {
    const deletedAt = new Date("2026-12-01T00:00:00Z");
    const store: Store = {
      queue: [
        queuedContent("deleted-1", 1),
        queuedContent("deleted-2", 2),
        queuedContent("deleted-3", 3),
        queuedContent("playable", 4),
      ],
      content: [
        contentEntry("deleted-1", deletedAt),
        contentEntry("deleted-2", deletedAt),
        contentEntry("deleted-3", deletedAt),
        contentEntry("playable"),
      ],
    };
    const client = makeClient();
    const { pushPrefetchBuffer } = await setupModule(store);

    await pushPrefetchBuffer("channel-1", client, logger);

    expect(mockRemoveQueued).toHaveBeenCalledTimes(3);
    expect(store.queue.map((entry) => entry.contentId)).toEqual(["playable"]);
    expect(client.pushTrack).toHaveBeenCalledTimes(1);
    expect(client.pushTrack).toHaveBeenCalledWith(
      "channel-1",
      "s3://test-bucket/media/playable.mp4",
      "Title playable",
    );
    expect(store.queue[0]?.pushedToLiquidsoap).toBe(true);
  });

  it("skips an unpushed deleted playing row without removing it", async () => {
    const store: Store = {
      queue: [
        queuedContent("deleted-playing", 1, "playing"),
        queuedContent("playable", 2),
      ],
      content: [
        contentEntry("deleted-playing", new Date("2026-12-01T00:00:00Z")),
        contentEntry("playable"),
      ],
    };
    const client = makeClient();
    const { pushPrefetchBuffer } = await setupModule(store);

    await pushPrefetchBuffer("channel-1", client, logger);

    expect(mockRemoveQueued).not.toHaveBeenCalled();
    expect(store.queue).toHaveLength(2);
    expect(store.queue[0]?.pushedToLiquidsoap).toBe(false);
    expect(client.pushTrack).toHaveBeenCalledWith(
      "channel-1",
      "s3://test-bucket/media/playable.mp4",
      "Title playable",
    );
  });

  it("keeps a non-deleted queued row whose media is not transcoded yet", async () => {
    const store: Store = {
      queue: [queuedContent("missing-media", 1)],
      content: [{ ...contentEntry("missing-media"), mediaKey: null }],
    };
    const client = makeClient();
    const { pushPrefetchBuffer } = await setupModule(store);

    await pushPrefetchBuffer("channel-1", client, logger);

    expect(mockRemoveQueued).not.toHaveBeenCalled();
    expect(store.queue).toHaveLength(1);
    expect(store.queue[0]?.pushedToLiquidsoap).toBe(false);
    expect(client.pushTrack).not.toHaveBeenCalled();
  });

  it("pushes at most the prefetch depth after retiring deleted rows", async () => {
    const deletedAt = new Date("2026-12-01T00:00:00Z");
    const playableIds = ["playable-1", "playable-2", "playable-3", "playable-4", "playable-5"];
    const store: Store = {
      queue: [
        queuedContent("deleted-1", 1),
        queuedContent("deleted-2", 2),
        queuedContent("deleted-3", 3),
        ...playableIds.map((id, index) => queuedContent(id, index + 4)),
      ],
      content: [
        contentEntry("deleted-1", deletedAt),
        contentEntry("deleted-2", deletedAt),
        contentEntry("deleted-3", deletedAt),
        ...playableIds.map((id) => contentEntry(id)),
      ],
    };
    const client = makeClient();
    const { pushPrefetchBuffer } = await setupModule(store);

    await pushPrefetchBuffer("channel-1", client, logger);

    expect(mockRemoveQueued).toHaveBeenCalledTimes(3);
    expect(client.pushTrack).toHaveBeenCalledTimes(3);
    expect(store.queue.map((entry) => entry.contentId)).toEqual(playableIds);
    expect(store.queue.map((entry) => entry.pushedToLiquidsoap)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("keeps URI resolution deletion-agnostic for track-event identity", async () => {
    const store: Store = {
      queue: [],
      content: [contentEntry("deleted-playing", new Date("2026-12-01T00:00:00Z"))],
    };
    const { resolveContentUri } = await setupModule(store);

    await expect(resolveContentUri({
      playoutItemId: null,
      contentId: "deleted-playing",
    })).resolves.toBe("s3://test-bucket/media/deleted-playing.mp4");
  });
});
