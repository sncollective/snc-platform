import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";

import { config } from "../../config.js";
import { db } from "../../db/connection.js";
import { content } from "../../db/schema/content.schema.js";
import { playoutQueue } from "../../db/schema/playout-queue.schema.js";
import { playoutItems } from "../../db/schema/playout.schema.js";
import type { LiquidsoapClient } from "../liquidsoap-client.js";
import { removeQueued } from "../playout-queue-transitions.js";
import { selectPlayoutRenditionUri } from "../playout-utils.js";

type PlayoutOrchestratorLogger = {
  warn: (bindings: Record<string, unknown>, message: string) => void;
};

const PREFETCH_DEPTH = 3;

/** Remove unpushed queued creator-content rows whose content has been soft-deleted. */
export const retireSoftDeletedQueued = async (
  channelId: string,
  logger: PlayoutOrchestratorLogger,
): Promise<void> => {
  const deleted = await db
    .select({
      id: playoutQueue.id,
      channelId: playoutQueue.channelId,
      status: playoutQueue.status,
    })
    .from(playoutQueue)
    .innerJoin(content, eq(playoutQueue.contentId, content.id))
    .where(
      and(
        eq(playoutQueue.channelId, channelId),
        eq(playoutQueue.status, "queued"),
        eq(playoutQueue.pushedToLiquidsoap, false),
        isNotNull(content.deletedAt),
      ),
    )
    .orderBy(asc(playoutQueue.position));

  for (const entry of deleted) {
    const removal = await removeQueued(entry);
    if (!removal.ok) {
      logger.warn(
        { channelId, entryId: entry.id, error: removal.error },
        "Failed to retire soft-deleted queued track",
      );
    }
  }
};

/**
 * Resolve the S3 URI a queue entry is pushed to Liquidsoap under: the best rendition of a
 * playout item, or a creator content's transcoded media (its source media as fallback).
 * A track-started event echoes this URI back, so it is what identifies the entry that
 * started. Resolution deliberately ignores soft deletion for already-buffered media.
 * Returns null when the source row is missing or has no playable media.
 */
export const resolveContentUri = async (
  entry: { playoutItemId: string | null; contentId: string | null },
): Promise<string | null> => {
  if (entry.playoutItemId) {
    const [item] = await db
      .select()
      .from(playoutItems)
      .where(eq(playoutItems.id, entry.playoutItemId));
    return item ? selectPlayoutRenditionUri(item) : null;
  }
  if (entry.contentId) {
    const [item] = await db
      .select()
      .from(content)
      .where(eq(content.id, entry.contentId));
    if (!item) return null;
    const key = item.transcodedMediaKey ?? item.mediaKey;
    return key ? `s3://${config.S3_BUCKET ?? "snc-storage"}/${key}` : null;
  }
  return null;
};

/**
 * Resolve queue-entry media URIs in two bounded lookups, keyed by queue-entry ID.
 * Missing or unplayable sources map to null. This is the server-side counterpart
 * to the annotate metadata sent to Liquidsoap and deliberately ignores soft
 * deletion so already-playing rows can still be matched to Harbor metadata.
 */
export const resolveContentUris = async (
  entries: readonly {
    id: string;
    playoutItemId: string | null;
    contentId: string | null;
  }[],
): Promise<Map<string, string | null>> => {
  const result = new Map<string, string | null>(
    entries.map((entry) => [entry.id, null]),
  );
  const playoutItemIds = Array.from(new Set(
    entries.map((entry) => entry.playoutItemId).filter((id): id is string => id !== null),
  ));
  const contentIds = Array.from(new Set(
    entries.map((entry) => entry.contentId).filter((id): id is string => id !== null),
  ));

  const [itemRows, contentRows] = await Promise.all([
    playoutItemIds.length > 0
      ? db.select({
          id: playoutItems.id,
          rendition1080pKey: playoutItems.rendition1080pKey,
          rendition720pKey: playoutItems.rendition720pKey,
          rendition480pKey: playoutItems.rendition480pKey,
          sourceKey: playoutItems.sourceKey,
        }).from(playoutItems).where(inArray(playoutItems.id, playoutItemIds))
      : Promise.resolve([]),
    contentIds.length > 0
      ? db.select({
          id: content.id,
          mediaKey: content.mediaKey,
          transcodedMediaKey: content.transcodedMediaKey,
        }).from(content).where(inArray(content.id, contentIds))
      : Promise.resolve([]),
  ]);

  const itemById = new Map(itemRows.map((item) => [item.id, item]));
  const contentById = new Map(contentRows.map((item) => [item.id, item]));
  const bucket = config.S3_BUCKET ?? "snc-storage";

  for (const entry of entries) {
    if (entry.playoutItemId) {
      const item = itemById.get(entry.playoutItemId);
      if (item) result.set(entry.id, selectPlayoutRenditionUri(item));
      continue;
    }
    if (entry.contentId) {
      const item = contentById.get(entry.contentId);
      const key = item?.transcodedMediaKey ?? item?.mediaKey;
      if (key) result.set(entry.id, `s3://${bucket}/${key}`);
    }
  }

  return result;
};

/**
 * Resolve media and title only when an unpushed entry is eligible for playback.
 * Soft-deleted creator content is excluded here, not in `resolveContentUri`, so
 * track-event identity can still recognize media already buffered or playing.
 */
const resolvePlayableContent = async (
  entry: { playoutItemId: string | null; contentId: string | null },
): Promise<{
  playable: { uri: string; title: string | null } | null;
  softDeleted: boolean;
}> => {
  if (entry.playoutItemId) {
    const [item] = await db
      .select()
      .from(playoutItems)
      .where(eq(playoutItems.id, entry.playoutItemId));
    if (!item) return { playable: null, softDeleted: false };
    const uri = selectPlayoutRenditionUri(item);
    return {
      playable: uri === null ? null : { uri, title: item.title },
      softDeleted: false,
    };
  }
  if (!entry.contentId) return { playable: null, softDeleted: false };

  const [item] = await db
    .select()
    .from(content)
    .where(eq(content.id, entry.contentId));
  if (!item) return { playable: null, softDeleted: false };
  if (item.deletedAt != null) return { playable: null, softDeleted: true };
  const key = item.transcodedMediaKey ?? item.mediaKey;
  return {
    playable: key
      ? { uri: `s3://${config.S3_BUCKET ?? "snc-storage"}/${key}`, title: item.title }
      : null,
    softDeleted: false,
  };
};

/**
 * Push playable unpushed queue items up to the prefetch depth.
 *
 * Soft-deleted queued content rows are retired and the selection is refilled so
 * they cannot starve the buffer. Rows without playable media yet stay queued for
 * a later transcode. An unplayable playing row is only skipped: startup can reset
 * its pushed flag while its already-buffered media finishes, and removing a
 * playing row is not a valid transition.
 */
export const pushPrefetchBuffer = async (
  channelId: string,
  client: LiquidsoapClient,
  logger: PlayoutOrchestratorLogger,
): Promise<void> => {
  const attemptedEntryIds = new Set<string>();
  let pushedCount = 0;
  let removedQueuedEntry: boolean;

  do {
    removedQueuedEntry = false;
    const unpushed = await db
      .select({
        id: playoutQueue.id,
        playoutItemId: playoutQueue.playoutItemId,
        contentId: playoutQueue.contentId,
        position: playoutQueue.position,
        status: playoutQueue.status,
      })
      .from(playoutQueue)
      .where(
        and(
          eq(playoutQueue.channelId, channelId),
          inArray(playoutQueue.status, ["queued", "playing"]),
          eq(playoutQueue.pushedToLiquidsoap, false),
        ),
      )
      .orderBy(asc(playoutQueue.position))
      .limit(PREFETCH_DEPTH);

    for (const entry of unpushed) {
      if (pushedCount >= PREFETCH_DEPTH) break;
      if (attemptedEntryIds.has(entry.id)) continue;
      attemptedEntryIds.add(entry.id);

      const { playable, softDeleted } = await resolvePlayableContent({
        playoutItemId: entry.playoutItemId ?? null,
        contentId: entry.contentId ?? null,
      });
      if (!playable) {
        if (entry.status === "playing" || !softDeleted) continue;

        const removal = await removeQueued({
          id: entry.id,
          channelId,
          status: entry.status,
        });
        if (removal.ok) {
          removedQueuedEntry = true;
        } else {
          logger.warn(
            { channelId, entryId: entry.id, error: removal.error },
            "Failed to retire unplayable queued track",
          );
        }
        continue;
      }

      const result = await client.pushTrack(
        channelId,
        playable.uri,
        playable.title,
      );
      if (result.ok) {
        pushedCount += 1;
        await db
          .update(playoutQueue)
          .set({ pushedToLiquidsoap: true })
          .where(eq(playoutQueue.id, entry.id));
      } else {
        logger.warn(
          { channelId, entryId: entry.id, error: result.error },
          "Failed to push track to Liquidsoap",
        );
      }
    }
  } while (removedQueuedEntry && pushedCount < PREFETCH_DEPTH);
};
