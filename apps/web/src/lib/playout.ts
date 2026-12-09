import type {
  PlayoutItem,
  PlayoutItemListResponse,
  CreatePlayoutItem,
  UpdatePlayoutItem,
  ReorderPlayoutItems,
  SavePlaylist,
} from "@snc/shared";

import { apiGet, apiMutate } from "./fetch-utils.js";

/** List all playout items. */
export async function fetchPlayoutItems(): Promise<PlayoutItemListResponse> {
  return apiGet<PlayoutItemListResponse>("/api/playout/items");
}

/** Get a single playout item. */
export async function fetchPlayoutItem(id: string): Promise<PlayoutItem> {
  return apiGet<PlayoutItem>(`/api/playout/items/${encodeURIComponent(id)}`);
}

/** Create a new playout item. */
export async function createPlayoutItem(
  data: CreatePlayoutItem,
): Promise<PlayoutItem> {
  return apiMutate<PlayoutItem>("/api/playout/items", {
    method: "POST",
    body: data,
  });
}

/** Update a playout item. */
export async function updatePlayoutItem(
  id: string,
  data: UpdatePlayoutItem,
): Promise<PlayoutItem> {
  return apiMutate<PlayoutItem>(
    `/api/playout/items/${encodeURIComponent(id)}`,
    { method: "PATCH", body: data },
  );
}

/** Delete a playout item. */
export async function deletePlayoutItem(id: string): Promise<void> {
  await apiMutate(`/api/playout/items/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** Reorder playout items. */
export async function reorderPlayoutItems(
  orderedIds: readonly string[],
): Promise<PlayoutItemListResponse> {
  return apiMutate<PlayoutItemListResponse>("/api/playout/items/reorder", {
    method: "PUT",
    body: { orderedIds: [...orderedIds] } satisfies ReorderPlayoutItems,
  });
}

/** Batch-save playlist enabled flags and positions. */
export async function savePlaylist(
  data: SavePlaylist,
): Promise<PlayoutItemListResponse> {
  return apiMutate<PlayoutItemListResponse>("/api/playout/playlist", {
    method: "PUT",
    body: data,
  });
}

/** Re-enqueue the ingest job for a failed playout item. */
export async function retryPlayoutIngest(id: string): Promise<void> {
  await apiMutate(`/api/playout/items/${encodeURIComponent(id)}/retry`, {
    method: "POST",
  });
}
