import type {
  ChannelContent,
  ChannelQueueStatus,
  PlayoutQueueEntry,
  PoolCandidate,
  QueueInsertSource,
} from "@snc/shared";

import { apiGet, apiMutate } from "./fetch-utils.js";

// ── Public Types ──

/** The per-channel playout queue and content-pool operations a client exposes. */
export interface PlayoutChannelApi {
  readonly fetchChannelQueue: (
    channelId: string,
    signal?: AbortSignal,
  ) => Promise<ChannelQueueStatus>;
  readonly fetchChannelContent: (
    channelId: string,
    signal?: AbortSignal,
  ) => Promise<{ items: ChannelContent[] }>;
  readonly searchAvailableContent: (
    channelId: string,
    query: string,
    signal?: AbortSignal,
  ) => Promise<{ items: PoolCandidate[] }>;
  readonly skipChannelTrack: (channelId: string) => Promise<void>;
  /**
   * Insert a source into a channel's queue at an optional position.
   *
   * @param source - Exactly one of `{ playoutItemId }` (library item) or
   *   `{ contentId }` (creator content); the route validates the exactly-one-of.
   */
  readonly insertQueueItem: (
    channelId: string,
    source: QueueInsertSource,
    position?: number,
  ) => Promise<PlayoutQueueEntry>;
  readonly removeQueueItem: (channelId: string, entryId: string) => Promise<void>;
  /** Assign playout items or creator content to a channel's pool. */
  readonly assignChannelContent: (
    channelId: string,
    playoutItemIds?: string[],
    contentIds?: string[],
  ) => Promise<void>;
  /** Remove playout items or creator content from a channel's pool. */
  readonly removeChannelContent: (
    channelId: string,
    playoutItemIds?: string[],
    contentIds?: string[],
  ) => Promise<void>;
}

// ── Public API ──

/**
 * Build the per-channel playout client against `basePath`.
 *
 * The admin and creator routes expose the same queue and content-pool operations
 * under different base paths and auth gates. One implementation serves both, so
 * the two clients' requests differ in nothing but the base path: a creator
 * client reaches `/api/creator/playout/channels/*` and never the admin
 * `/api/playout/channels/*` routes. Channel CRUD is admin-only and is not part
 * of this contract.
 */
export function createPlayoutChannelApi(basePath: string): PlayoutChannelApi {
  const channel = (channelId: string): string => `${basePath}/${channelId}`;
  return {
    fetchChannelQueue: (channelId, signal) =>
      apiGet<ChannelQueueStatus>(`${channel(channelId)}/queue`, undefined, signal),
    fetchChannelContent: (channelId, signal) =>
      apiGet<{ items: ChannelContent[] }>(`${channel(channelId)}/content`, undefined, signal),
    searchAvailableContent: (channelId, query, signal) =>
      apiGet<{ items: PoolCandidate[] }>(`${channel(channelId)}/content/search`, { q: query }, signal),
    skipChannelTrack: (channelId) =>
      apiMutate<void>(`${channel(channelId)}/skip`, { method: "POST" }),
    insertQueueItem: (channelId, source, position) =>
      apiMutate<PlayoutQueueEntry>(`${channel(channelId)}/queue/items`, {
        method: "POST",
        body: { ...source, position },
      }),
    removeQueueItem: (channelId, entryId) =>
      apiMutate<void>(`${channel(channelId)}/queue/items/${entryId}`, { method: "DELETE" }),
    assignChannelContent: (channelId, playoutItemIds, contentIds) =>
      apiMutate<void>(`${channel(channelId)}/content`, {
        method: "POST",
        body: { playoutItemIds, contentIds },
      }),
    removeChannelContent: (channelId, playoutItemIds, contentIds) =>
      apiMutate<void>(`${channel(channelId)}/content`, {
        method: "DELETE",
        body: { playoutItemIds, contentIds },
      }),
  };
}
