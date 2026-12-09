import { createPlayoutChannelApi } from "./playout-channel-api.js";
import { apiMutate } from "./fetch-utils.js";

// ── Public API ──

const channelApi = createPlayoutChannelApi("/api/playout/channels");

/** Fetch queue status for a playout channel. */
export const fetchChannelQueue = channelApi.fetchChannelQueue;

/**
 * Insert a source into a channel's queue at an optional position.
 *
 * @param source - Exactly one of `{ playoutItemId }` (library item) or
 *   `{ contentId }` (creator content); the route validates the exactly-one-of.
 */
export const insertQueueItem = channelApi.insertQueueItem;

/** Remove an item from a channel's queue by entry ID. */
export const removeQueueItem = channelApi.removeQueueItem;

/** Skip the current track on a channel. */
export const skipChannelTrack = channelApi.skipChannelTrack;

/** Fetch the content pool for a channel. */
export const fetchChannelContent = channelApi.fetchChannelContent;

/** Search for items available to add to a channel's pool. */
export const searchAvailableContent = channelApi.searchAvailableContent;

/** Assign playout items or creator content to a channel's pool. */
export const assignChannelContent = channelApi.assignChannelContent;

/** Remove playout items or creator content from a channel's pool. */
export const removeChannelContent = channelApi.removeChannelContent;

/** Create a new playout channel with the given name. */
export const createChannel = (name: string): Promise<{ channelId: string; engineRestarting: boolean; engineReady: boolean }> =>
  apiMutate<{ channelId: string; engineRestarting: boolean; engineReady: boolean }>("/api/playout/channels", {
    method: "POST",
    body: { name },
  });

/** Deactivate a playout channel by ID. */
export const deleteChannel = (channelId: string): Promise<{ ok: boolean; engineRestarting: boolean; engineReady: boolean }> =>
  apiMutate<{ ok: boolean; engineRestarting: boolean; engineReady: boolean }>(
    `/api/playout/channels/${channelId}`,
    { method: "DELETE" },
  );
