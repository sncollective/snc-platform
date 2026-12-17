import { and, eq, isNull, or, sql } from "drizzle-orm";

import {
  BANDSINTOWN_SYNC_TTL_MS,
  ConflictError,
  NotFoundError,
  RateLimitError,
} from "@snc/shared";
import type { AppError } from "@snc/shared";

import { db } from "../../db/connection.js";
import { creatorBandsintownConfigs } from "../../db/schema/bandsintown.schema.js";
import { creatorProfiles } from "../../db/schema/creator.schema.js";
import type { BandsintownClient } from "../../lib/bandsintown-client.js";
import { rootLogger } from "../../logging/logger.js";
import { syncCreatorBandsintown } from "../../services/bandsintown.js";

// ── Constants ──

/** Connected creators refreshed per run. */
const BATCH_SIZE = 20;

// ── Public Types ──

/** What one refresh run did. `skipped` is true when another run was already in flight. */
export interface BandsintownRefreshSummary {
  readonly skipped: boolean;
  readonly selected: number;
  readonly synced: number;
  /** Refused by their own claim, a concurrent reconfiguration, or a missing connection. */
  readonly bypassed: number;
  /** Failed for any other reason; each is logged by code only. */
  readonly failed: number;
}

// ── Private State ──

/**
 * Process-local guard: a run that outlasts its 15-minute interval must not overlap itself.
 * Cross-process overlap is already settled by each sync's atomic SQL claim.
 */
let refreshInFlight = false;

// ── Private Helpers ──

const isExpectedSkip = (error: AppError): boolean =>
  error instanceof ConflictError || error instanceof NotFoundError || error instanceof RateLimitError;

// ── Public API ──

/**
 * Refresh the stalest connected, active creators from Bandsintown: up to {@link BATCH_SIZE}
 * whose last sync attempt is missing or older than `BANDSINTOWN_SYNC_TTL_MS`, oldest attempt
 * first. Each creator goes through `syncCreatorBandsintown` under the TTL as its cooldown, so
 * a creator another process just synced is refused by that claim and skipped.
 *
 * A creator refused by its claim, reconfigured mid-flight (`ConflictError`), or no longer
 * connected (`NotFoundError`) is a harmless skip. Any other failure is logged with the creator
 * id and error code only, and the batch continues. A run invoked while another is in flight
 * returns immediately with `skipped: true` and touches nothing.
 */
export const handleBandsintownRefresh = async (options: {
  client?: BandsintownClient;
  limit?: number;
} = {}): Promise<BandsintownRefreshSummary> => {
  if (refreshInFlight) {
    return { skipped: true, selected: 0, synced: 0, bypassed: 0, failed: 0 };
  }
  refreshInFlight = true;
  try {
    const stale = await db
      .select({ creatorId: creatorBandsintownConfigs.creatorId })
      .from(creatorBandsintownConfigs)
      .innerJoin(creatorProfiles, eq(creatorBandsintownConfigs.creatorId, creatorProfiles.id))
      .where(and(
        eq(creatorProfiles.status, "active"),
        or(
          isNull(creatorBandsintownConfigs.lastSyncAttemptAt),
          sql`${creatorBandsintownConfigs.lastSyncAttemptAt} < now() - (${BANDSINTOWN_SYNC_TTL_MS}::double precision * interval '1 millisecond')`,
        ),
      ))
      .orderBy(sql`${creatorBandsintownConfigs.lastSyncAttemptAt} asc nulls first`)
      .limit(options.limit ?? BATCH_SIZE);

    const summary: { skipped: boolean; selected: number; synced: number; bypassed: number; failed: number } = {
      skipped: false,
      selected: stale.length,
      synced: 0,
      bypassed: 0,
      failed: 0,
    };

    // Sequential on purpose: each iteration is one upstream request, and the per-creator
    // SQL claim inside the sync is what lines this loop up with manual syncs and other replicas.
    for (const { creatorId } of stale) {
      const result = await syncCreatorBandsintown(creatorId, {
        cooldownMs: BANDSINTOWN_SYNC_TTL_MS,
        ...(options.client ? { client: options.client } : {}),
      });
      if (result.ok) {
        summary.synced += 1;
      } else if (isExpectedSkip(result.error)) {
        summary.bypassed += 1;
      } else {
        summary.failed += 1;
        rootLogger.warn(
          { event: "bandsintown_refresh_creator_failed", creatorId, code: result.error.code },
          "Bandsintown refresh could not sync a creator",
        );
      }
    }
    return summary;
  } finally {
    refreshInFlight = false;
  }
};
