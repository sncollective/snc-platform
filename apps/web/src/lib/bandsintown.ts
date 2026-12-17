import type { BandsintownConfigResponse, UpsertBandsintownConfig } from "@snc/shared";

import { ApiServerError } from "./errors.js";
import { apiGet, apiMutate, throwIfNotOk } from "./fetch-utils.js";

// ── Public Types ──

/** A manual sync refused by its cooldown. `retryAfterSeconds` is the server's `Retry-After` value. */
export class BandsintownCooldownError extends ApiServerError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message: string) {
    super(message, 429, "RATE_LIMIT_EXCEEDED");
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// ── Private Helpers ──

const configEndpoint = (creatorId: string): string =>
  `/api/creators/${encodeURIComponent(creatorId)}/bandsintown`;

// ── Public API ──

/** Fetch a creator's Bandsintown connection status (never includes the API key). */
export async function fetchBandsintownConfig(
  creatorId: string,
): Promise<BandsintownConfigResponse> {
  return apiGet<BandsintownConfigResponse>(configEndpoint(creatorId));
}

/** Validate and save a creator's Bandsintown connection. Saving syncs the shows immediately. */
export async function saveBandsintownConfig(
  creatorId: string,
  input: UpsertBandsintownConfig,
): Promise<BandsintownConfigResponse> {
  return apiMutate<BandsintownConfigResponse>(configEndpoint(creatorId), {
    method: "PUT",
    body: input,
  });
}

/**
 * Sync a creator's shows now. Rejects with `BandsintownCooldownError` when the server's
 * cooldown refuses the sync, so the caller can say when to try again.
 */
export async function syncBandsintown(
  creatorId: string,
): Promise<BandsintownConfigResponse> {
  const response = await fetch(`${configEndpoint(creatorId)}/sync`, {
    method: "POST",
    credentials: "include",
  });
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string; details?: { retryAfterSeconds?: number } };
    } | null;
    const seconds = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter
      : (body?.error?.details?.retryAfterSeconds ?? 60);
    throw new BandsintownCooldownError(seconds, body?.error?.message ?? "Sync is cooling down");
  }
  await throwIfNotOk(response);
  return (await response.json()) as BandsintownConfigResponse;
}

/** Disconnect a creator from Bandsintown and clear its cached shows. */
export async function disconnectBandsintown(creatorId: string): Promise<void> {
  await apiMutate<undefined>(configEndpoint(creatorId), { method: "DELETE" });
}
