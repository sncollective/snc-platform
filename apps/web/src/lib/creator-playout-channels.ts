import { createPlayoutChannelApi } from "./playout-channel-api.js";

// Creator-scoped editorial fetchers. The same operations as the admin
// `playout-channels.ts` client, built from one factory and differing only in the
// base path: these hit `/api/creator/playout/channels/*` (gated by
// `requireCreatorChannelPermission("manageStreaming")`), so a creator drives their own
// channel without touching the admin `/api/playout/*` routes.
// Channel CRUD (create/delete) is intentionally absent — that is admin-only.

// ── Public API ──

const channelApi = createPlayoutChannelApi("/api/creator/playout/channels");

/** Fetch queue status for a creator-owned playout channel. */
export const fetchChannelQueue = channelApi.fetchChannelQueue;

/**
 * Insert a source into a creator channel's queue at an optional position.
 *
 * @param source - Exactly one of `{ playoutItemId }` (library item) or
 *   `{ contentId }` (the creator's own content); the route validates the
 *   exactly-one-of and rejects sources outside the channel's scoped pool.
 */
export const insertQueueItem = channelApi.insertQueueItem;

/** Remove an item from a creator channel's queue by entry ID. */
export const removeQueueItem = channelApi.removeQueueItem;

/** Skip the current track on a creator channel. */
export const skipChannelTrack = channelApi.skipChannelTrack;

/** Fetch the content pool for a creator channel. */
export const fetchChannelContent = channelApi.fetchChannelContent;

/** Search for items available to add to a creator channel's pool. */
export const searchAvailableContent = channelApi.searchAvailableContent;

/** Assign playout items or creator content to a creator channel's pool. */
export const assignChannelContent = channelApi.assignChannelContent;

/** Remove playout items or creator content from a creator channel's pool. */
export const removeChannelContent = channelApi.removeChannelContent;
