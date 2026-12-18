import { and, eq, sql } from "drizzle-orm";
import { AppError, ForbiddenError, NotFoundError, err, ok } from "@snc/shared";
import type { PlayoutQueueEntry, Result } from "@snc/shared";

import { db } from "../../db/connection.js";
import { content } from "../../db/schema/content.schema.js";
import {
  channelContent,
  playoutQueue,
} from "../../db/schema/playout-queue.schema.js";
import { playoutItems } from "../../db/schema/playout.schema.js";
import type { LiquidsoapClient } from "../liquidsoap-client.js";
import {
  enqueue,
  findNextQueued,
  markPlayed,
  promoteNext,
  removeQueued,
} from "../playout-queue-transitions.js";
import type { QueueRow, QueueSource } from "../playout-queue-transitions.js";
import { autoFill } from "./auto-fill.js";
import { resolvePoolScope } from "./pool-scope.js";
import {
  pushPrefetchBuffer,
  resolveContentUri,
  retireSoftDeletedQueued,
} from "./prefetch.js";
import { toQueueEntry } from "./queue-projections.js";

type QueueControlLogger = {
  info: (bindings: Record<string, unknown>, message: string) => void;
  warn: (bindings: Record<string, unknown>, message: string) => void;
  debug: (bindings: Record<string, unknown>, message: string) => void;
};

// ── Private helpers ──

const channelQueueTails = new Map<string, Promise<void>>();

/** Serialize queue transitions for one channel without blocking other channels. */
const withChannelQueueLock = async <T>(
  channelId: string,
  fn: () => Promise<T>,
): Promise<T> => {
  const previous = channelQueueTails.get(channelId) ?? Promise.resolve();
  const run = previous.then(fn);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  channelQueueTails.set(channelId, tail);

  try {
    return await run;
  } finally {
    if (channelQueueTails.get(channelId) === tail) {
      channelQueueTails.delete(channelId);
    }
  }
};

/**
 * Whether the transition a track-started event announces has been applied already: the
 * event names the entry the queue records as `playing`, because an earlier delivery of the
 * same event or a skip already advanced the queue to it.
 *
 * A second copy of the same track queued directly behind the playing entry resolves to the
 * same URI, so its start event cannot be told from a repeat; it is not treated as one.
 * Advancing on a true repeat falls back into step on the next event, whereas swallowing a
 * real start would leave the queue one track behind for good.
 */
const eventAlreadyApplied = async (
  channelId: string,
  uri: string,
  playing: QueueRow,
): Promise<boolean> => {
  if ((await resolveContentUri(playing)) !== uri) return false;

  const next = await findNextQueued(channelId);
  return next === null || (await resolveContentUri(next)) !== uri;
};

/**
 * Handle a track-started event from Liquidsoap and advance the channel queue.
 *
 * Retires the entry recorded as `playing` (bumping its play stats), promotes the
 * lowest-position `queued` entry, auto-fills when the queue is below the depth threshold,
 * and pushes the prefetch buffer. An event naming the entry already recorded as `playing`
 * announces a transition the queue has applied — unless the next queued entry is another
 * copy of that track — and changes nothing. Never returns `err`; a failed query throws.
 */
export const onTrackStarted = async (
  channelId: string,
  uri: string,
  client: LiquidsoapClient,
  logger: QueueControlLogger,
): Promise<Result<void, AppError>> =>
  withChannelQueueLock(channelId, async () => {
    logger.info({ channelId, uri }, "Track started event received");

    const [playing] = await db
      .select()
      .from(playoutQueue)
      .where(
        and(
          eq(playoutQueue.channelId, channelId),
          eq(playoutQueue.status, "playing"),
        ),
      );

    if (playing && (await eventAlreadyApplied(channelId, uri, playing))) {
      logger.info(
        { channelId, uri, entryId: playing.id },
        "Track started event already applied; queue left unchanged",
      );
      return ok(undefined);
    }

    if (playing) {
      await markPlayed(playing.id, playing.channelId);

      const poolMatch = playing.playoutItemId
        ? eq(channelContent.playoutItemId, playing.playoutItemId)
        : eq(channelContent.contentId, playing.contentId!);

      await db
        .update(channelContent)
        .set({
          lastPlayedAt: new Date(),
          playCount: sql`${channelContent.playCount} + 1`,
        })
        .where(and(eq(channelContent.channelId, channelId), poolMatch));
    }

    // Establish the next playing row before refilling or prefetching. A
    // concurrent event can then recognize this transition as already applied.
    await retireSoftDeletedQueued(channelId, logger);
    await promoteNext(channelId);

    await autoFill(channelId, logger);
    await pushPrefetchBuffer(channelId, client, logger);

    return ok(undefined);
  });

/** Insert an item into the queue at a given position (default: end). */
export const insertIntoQueue = async (
  channelId: string,
  source: QueueSource,
  position: number | undefined,
  client: LiquidsoapClient,
  logger: QueueControlLogger,
): Promise<Result<PlayoutQueueEntry, AppError>> => {
  const scopeResult = await resolvePoolScope(channelId);
  if (!scopeResult.ok) return scopeResult;
  const scope = scopeResult.value;

  const isPlayoutSource = "playoutItemId" in source;
  const sourceId = isPlayoutSource ? source.playoutItemId : source.contentId;

  if ("creatorId" in scope) {
    const poolRows = isPlayoutSource
      ? ((await db.execute(sql`
          SELECT 1
          FROM channel_content
          WHERE channel_id = ${channelId}
            AND playout_item_id = ${sourceId}
        `)) as Array<unknown>)
      : ((await db.execute(sql`
          SELECT 1
          FROM channel_content
          WHERE channel_id = ${channelId}
            AND content_id = ${sourceId}
        `)) as Array<unknown>);

    const inPool = Array.isArray(poolRows) && poolRows.length > 0;
    if (!inPool) {
      logger.warn(
        { channelId, creatorId: scope.creatorId, sourceId, isPlayoutSource },
        "Rejected creator queue insert — source not in channel's scoped pool",
      );
      return err(
        new ForbiddenError(
          "Item is not in this channel's content pool",
        ),
      );
    }
  }

  let title: string | null;
  let duration: number | null;
  let sourceType: "playout" | "content";
  if (isPlayoutSource) {
    const [item] = await db
      .select()
      .from(playoutItems)
      .where(eq(playoutItems.id, sourceId));
    if (!item) {
      return err(new NotFoundError("Playout item not found"));
    }
    title = item.title;
    duration = item.duration;
    sourceType = "playout";
  } else {
    const [item] = await db
      .select()
      .from(content)
      .where(eq(content.id, sourceId));
    if (!item) {
      return err(new NotFoundError("Content not found"));
    }
    title = item.title;
    duration = item.duration;
    sourceType = "content";
  }

  const row = await enqueue({
    channelId,
    source,
    ...(position !== undefined ? { position } : {}),
  });

  if (!row) {
    return err(new AppError("INSERT_FAILED", "Failed to insert queue entry", 500));
  }

  await pushPrefetchBuffer(channelId, client, logger);

  return ok(toQueueEntry({ ...row, sourceType, title, duration }));
};

/** Remove a queued item. Cannot remove the currently playing item. */
export const removeFromQueue = async (
  channelId: string,
  queueEntryId: string,
): Promise<Result<void, AppError>> => {
  const [entry] = await db
    .select()
    .from(playoutQueue)
    .where(
      and(
        eq(playoutQueue.id, queueEntryId),
        eq(playoutQueue.channelId, channelId),
      ),
    );

  if (!entry) {
    return err(new NotFoundError("Queue entry not found"));
  }

  return removeQueued(entry);
};

/** Skip the current track. Marks as played and advances queue. */
export const skip = async (
  channelId: string,
  client: LiquidsoapClient,
  logger: QueueControlLogger,
): Promise<Result<void, AppError>> =>
  withChannelQueueLock(channelId, async () => {
    const [playing] = await db
      .select()
      .from(playoutQueue)
      .where(
        and(
          eq(playoutQueue.channelId, channelId),
          eq(playoutQueue.status, "playing"),
        ),
      );

    if (playing) {
      await markPlayed(playing.id, playing.channelId);
    }

    const skipResult = await client.skipTrack(channelId);
    if (!skipResult.ok) {
      logger.warn({ channelId, error: skipResult.error }, "Liquidsoap skipTrack failed");
    }

    // Promote while this channel is locked. The track-started event triggered
    // by skipTrack then observes the promoted row instead of advancing again.
    await retireSoftDeletedQueued(channelId, logger);
    await promoteNext(channelId);

    await autoFill(channelId, logger);
    await pushPrefetchBuffer(channelId, client, logger);

    return ok(undefined);
  });
