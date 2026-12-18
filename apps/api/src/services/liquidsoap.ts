import { and, eq } from "drizzle-orm";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { channels } from "../db/schema/streaming.schema.js";
import { rootLogger } from "../logging/logger.js";

import type { LiquidsoapNowPlaying } from "./liquidsoap-client.js";

const logger = rootLogger.child({ service: "liquidsoap" });

/**
 * Resolve the broadcast channel's id (S/NC TV — ownership=platform, role=broadcast).
 * Returns null when no broadcast channel exists (e.g. an un-seeded environment).
 */
const getBroadcastChannelId = async (): Promise<string | null> => {
  const [row] = await db
    .select({ id: channels.id })
    .from(channels)
    .where(and(eq(channels.ownership, "platform"), eq(channels.role, "broadcast")));
  return row?.id ?? null;
};

// ── Public API ──

/**
 * Fetch a channel's now-playing metadata and selected source ID from Liquidsoap.
 * Returns null when Liquidsoap is unconfigured, unreachable, times out, or rejects
 * the request; callers can therefore apply their own last-known grace policy.
 */
export const getChannelNowPlaying = async (
  channelId: string,
): Promise<LiquidsoapNowPlaying | null> => {
  if (!config.LIQUIDSOAP_API_URL) return null;

  try {
    const res = await fetch(
      `${config.LIQUIDSOAP_API_URL}/channels/${channelId}/now-playing`,
      { signal: AbortSignal.timeout(3000) },
    );
    if (!res.ok) return null;

    const data = (await res.json()) as LiquidsoapNowPlaying;
    return {
      uri: data.uri,
      title: data.title,
      elapsed: data.elapsed,
      remaining: data.remaining,
      ...(data.selected !== undefined ? { selected: data.selected } : {}),
    };
  } catch (e) {
    logger.debug(
      { channelId, error: e instanceof Error ? e.message : String(e) },
      "Liquidsoap unreachable",
    );
    return null;
  }
};

/**
 * Fetch now-playing metadata for the platform broadcast channel. Returns null
 * when no broadcast channel is seeded or its Harbor probe is unavailable.
 */
export const getNowPlaying = async (): Promise<LiquidsoapNowPlaying | null> => {
  if (!config.LIQUIDSOAP_API_URL) return null;

  const broadcastId = await getBroadcastChannelId();
  return broadcastId === null ? null : getChannelNowPlaying(broadcastId);
};
