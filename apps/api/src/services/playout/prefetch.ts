import { and, asc, eq, inArray } from "drizzle-orm";

import { config } from "../../config.js";
import { db } from "../../db/connection.js";
import { content } from "../../db/schema/content.schema.js";
import { playoutQueue } from "../../db/schema/playout-queue.schema.js";
import { playoutItems } from "../../db/schema/playout.schema.js";
import type { LiquidsoapClient } from "../liquidsoap-client.js";
import { selectPlayoutRenditionUri } from "../playout-utils.js";

export type PlayoutOrchestratorLogger = {
  warn: (bindings: Record<string, unknown>, message: string) => void;
};

const PREFETCH_DEPTH = 3;

/**
 * Resolve the S3 URI a queue entry is pushed to Liquidsoap under: the best rendition of a
 * playout item, or a creator content's transcoded media (its source media as fallback).
 * A track-started event echoes this URI back, so it is what identifies the entry that
 * started. Returns null when the source row is missing or has no playable media.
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

/** Push unpushed queue items to Liquidsoap up to the prefetch depth. */
export const pushPrefetchBuffer = async (
  channelId: string,
  client: LiquidsoapClient,
  logger: PlayoutOrchestratorLogger,
): Promise<void> => {
  const unpushed = await db
    .select({
      id: playoutQueue.id,
      playoutItemId: playoutQueue.playoutItemId,
      contentId: playoutQueue.contentId,
      position: playoutQueue.position,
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
    const uri = await resolveContentUri({
      playoutItemId: entry.playoutItemId ?? null,
      contentId: entry.contentId ?? null,
    });
    if (!uri) continue;

    const result = await client.pushTrack(channelId, uri);
    if (result.ok) {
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
};
