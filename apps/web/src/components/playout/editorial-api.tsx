import { createContext, useContext } from "react";
import type React from "react";

import * as adminChannels from "../../lib/playout-channels.js";
import * as creatorChannels from "../../lib/creator-playout-channels.js";
import type { PlayoutChannelApi } from "../../lib/playout-channel-api.js";

// ── Contract ──

/**
 * The injectable editorial data layer for `<EditorialSurface>` and its child pickers.
 *
 * The surface is presentational over a channel's playout API; the *mount* owns which
 * scope those calls target. The admin mount injects the admin `playout-channels.ts`
 * functions (`/api/playout/*`); the creator mount injects the creator
 * `creator-playout-channels.ts` functions (`/api/creator/playout/*`). One surface,
 * two mounts, no admin-endpoint footgun in the creator path.
 *
 * The contract is the playout channel client itself: its functions are exactly
 * those the surface and its pickers (`ContentSearchPicker`, `AddContentForm`) call.
 */
export type EditorialApi = PlayoutChannelApi;

// ── Bundles ──

/** Admin editorial data layer — `/api/playout/*` (the admin playout mount injects this). */
export const ADMIN_EDITORIAL_API: EditorialApi = {
  fetchChannelQueue: adminChannels.fetchChannelQueue,
  fetchChannelContent: adminChannels.fetchChannelContent,
  searchAvailableContent: adminChannels.searchAvailableContent,
  skipChannelTrack: adminChannels.skipChannelTrack,
  insertQueueItem: adminChannels.insertQueueItem,
  removeQueueItem: adminChannels.removeQueueItem,
  assignChannelContent: adminChannels.assignChannelContent,
  removeChannelContent: adminChannels.removeChannelContent,
};

/** Creator editorial data layer — `/api/creator/playout/*` (the creator mount injects this). */
export const CREATOR_EDITORIAL_API: EditorialApi = {
  fetchChannelQueue: creatorChannels.fetchChannelQueue,
  fetchChannelContent: creatorChannels.fetchChannelContent,
  searchAvailableContent: creatorChannels.searchAvailableContent,
  skipChannelTrack: creatorChannels.skipChannelTrack,
  insertQueueItem: creatorChannels.insertQueueItem,
  removeQueueItem: creatorChannels.removeQueueItem,
  assignChannelContent: creatorChannels.assignChannelContent,
  removeChannelContent: creatorChannels.removeChannelContent,
};

// ── Context ──

// No default bundle. A missing provider must fail loudly (see `useEditorialApi`)
// rather than silently resolve to the admin scope — a forgotten provider on a new
// mount would otherwise hit `/api/playout/*` (admin) instead of the mount's intended
// scope. Both production mounts wrap `<EditorialApiProvider>` explicitly, so neither
// relies on a default.
const EditorialApiContext = createContext<EditorialApi | undefined>(undefined);

// ── Provider + Hook ──

/** Inject the editorial data layer for the wrapped `<EditorialSurface>` subtree. */
export function EditorialApiProvider({
  api,
  children,
}: {
  readonly api: EditorialApi;
  readonly children: React.ReactNode;
}): React.ReactElement {
  return (
    <EditorialApiContext.Provider value={api}>
      {children}
    </EditorialApiContext.Provider>
  );
}

/**
 * Read the injected editorial data layer.
 *
 * @throws {Error} When no `<EditorialApiProvider>` wraps the consumer — fail-closed
 * so a mount that forgets the provider errors loudly instead of silently hitting the
 * admin scope.
 */
export function useEditorialApi(): EditorialApi {
  const api = useContext(EditorialApiContext);
  if (api === undefined) {
    throw new Error("useEditorialApi must be used within an EditorialApiProvider");
  }
  return api;
}
