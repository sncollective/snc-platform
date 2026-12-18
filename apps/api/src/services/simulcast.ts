import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  isAllowedSimulcastRtmpUrl,
  isSimulcastPlatform,
  SIMULCAST_URL_MESSAGES,
  MAX_CREATOR_SIMULCAST_DESTINATIONS,
  ok,
  err,
} from "@snc/shared";
import type {
  SimulcastDestination,
  CreateSimulcastDestination,
  UpdateSimulcastDestination,
  Result,
} from "@snc/shared";

import { db } from "../db/connection.js";
import {
  channels,
  simulcastDestinations,
} from "../db/schema/streaming.schema.js";
import { checkCreatorPermission } from "./creator-team.js";
import { config } from "../config.js";
import { toISO } from "../lib/response-helpers.js";
import {
  deriveSimulcastStreamKeyPrefix,
  encryptSimulcastStreamKey,
  readStoredSimulcastStreamKey,
} from "../lib/simulcast-crypto.js";
import type { SimulcastKeyUnreadableError } from "../lib/simulcast-crypto.js";
import { rootLogger } from "../logging/logger.js";
import { assertRtmpHostResolvesPublicly } from "./simulcast-host.js";

const logger = rootLogger.child({ service: "simulcast" });

// ── Response Transformer ──

type UnreadableOperation = "list" | "update" | "forward";

type DestinationRow = typeof simulcastDestinations.$inferSelect;

function logUnreadableKey(
  row: Pick<DestinationRow, "id" | "creatorId">,
  operation: UnreadableOperation,
  error: SimulcastKeyUnreadableError,
): void {
  logger.warn(
    {
      event: "simulcast_key_unreadable",
      destinationId: row.id,
      creatorId: row.creatorId,
      operation,
      reason: error.reason,
    },
    "A stored simulcast stream key is unreadable; its credential was not used",
  );
}

function toDestinationResponse(
  row: DestinationRow,
  operation: "list" | "update",
  submittedPlaintext?: string,
): SimulcastDestination {
  let streamKeyPrefix = "";
  if (submittedPlaintext !== undefined) {
    streamKeyPrefix = deriveSimulcastStreamKeyPrefix(submittedPlaintext);
  } else {
    const storedKey = readStoredSimulcastStreamKey(row.streamKey, row.id, config);
    if (storedKey.ok) {
      streamKeyPrefix = deriveSimulcastStreamKeyPrefix(storedKey.value);
    } else {
      logUnreadableKey(row, operation, storedKey.error);
    }
  }

  return {
    id: row.id,
    platform: row.platform as SimulcastDestination["platform"],
    label: row.label,
    rtmpUrl: row.rtmpUrl,
    streamKeyPrefix,
    isActive: row.isActive,
    creatorId: row.creatorId ?? null,
    createdAt: toISO(row.createdAt),
    updatedAt: toISO(row.updatedAt),
  };
}

// ── Private Helpers ──

/**
 * Gate creator-scoped simulcast management on the `manageStreaming` permission.
 * Grants: creator owners; platform admins (admin role bypass inside checkCreatorPermission).
 */
async function requireSimulcastAccess(
  userId: string,
  creatorId: string,
  userRoles: string[] | undefined,
): Promise<Result<void>> {
  const allowed = await checkCreatorPermission(userId, creatorId, "manageStreaming", userRoles);
  if (!allowed) {
    return err(
      new ForbiddenError("Only creator owners or platform admins can manage simulcast destinations"),
    );
  }
  return ok(undefined);
}

/**
 * Syntactic half of the address guard, applied to the platform / RTMP URL pair a
 * destination will hold: refuses a URL that is not RTMP(S) on its default port, 1935 or
 * 443, or whose host is an internal or non-canonical address, and refuses a built-in
 * platform on a URL outside its ingest domain. The stored platform is accepted as an
 * arbitrary string; one outside the registry gets no domain restriction.
 */
function checkDestinationPair(platform: string, rtmpUrl: string): Result<void> {
  const knownPlatform = isSimulcastPlatform(platform) ? platform : undefined;
  if (!isAllowedSimulcastRtmpUrl(rtmpUrl)) {
    return err(new ValidationError(SIMULCAST_URL_MESSAGES.publicHost));
  }
  if (!isAllowedSimulcastRtmpUrl(rtmpUrl, knownPlatform)) {
    return err(new ValidationError(SIMULCAST_URL_MESSAGES.ingestDomain));
  }
  return ok(undefined);
}

/**
 * Apply a patch to the simulcast destination matching `scope` and return the updated row.
 *
 * A patch that moves `platform` or `rtmpUrl` is checked against the pair the row will
 * hold — the patched field joined with the stored one — so a patch that moves only one
 * of the two cannot leave a built-in platform pointing off its ingest domain. Both
 * values are then written in the same statement as the rest of the patch, so two
 * overlapping single-field patches cannot interleave into an unguarded pair. A patch
 * that moves neither is written without a lookup and is not re-checked.
 *
 * Returns `NotFoundError` when no destination matches `scope`, and the `ValidationError`
 * of the address guard when the resulting pair fails it. No side effects beyond the row.
 *
 * A submitted `streamKey` is encrypted with `destinationId` as associated data before
 * the statement runs, so a patch never stores plaintext and an encryption failure writes
 * nothing. Without one, the stored key is neither selected nor rewritten.
 */
async function patchDestination(
  destinationId: string,
  scope: SQL | undefined,
  input: UpdateSimulcastDestination,
): Promise<Result<DestinationRow>> {
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.label !== undefined) updates.label = input.label;
  if (input.streamKey !== undefined) {
    updates.streamKey = encryptSimulcastStreamKey(input.streamKey, destinationId, config);
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  if (input.platform !== undefined || input.rtmpUrl !== undefined) {
    const [stored] = await db
      .select({
        platform: simulcastDestinations.platform,
        rtmpUrl: simulcastDestinations.rtmpUrl,
      })
      .from(simulcastDestinations)
      .where(scope);
    if (!stored) return err(new NotFoundError("Simulcast destination not found"));

    const platform = input.platform ?? stored.platform;
    const rtmpUrl = input.rtmpUrl ?? stored.rtmpUrl;
    // When only the platform moves, this re-checks the stored URL.
    const pair = checkDestinationPair(platform, rtmpUrl);
    if (!pair.ok) return pair;
    if (input.rtmpUrl !== undefined) {
      const host = await assertRtmpHostResolvesPublicly(rtmpUrl);
      if (!host.ok) return host;
    }

    updates.platform = platform;
    updates.rtmpUrl = rtmpUrl;
  }

  const [updated] = await db
    .update(simulcastDestinations)
    .set(updates)
    .where(scope)
    .returning();
  if (!updated) return err(new NotFoundError("Simulcast destination not found"));
  return ok(updated);
}

// ── Admin CRUD ──

/**
 * List platform-level simulcast destinations. Each row exposes at most the policy-derived
 * key prefix; an unreadable stored key yields an empty prefix for that row alone.
 */
export async function listSimulcastDestinations(): Promise<
  Result<SimulcastDestination[]>
> {
  const rows = await db
    .select()
    .from(simulcastDestinations)
    .where(isNull(simulcastDestinations.creatorId));
  return ok(rows.map((row) => toDestinationResponse(row, "list")));
}

/**
 * Create a platform simulcast destination. The address guard runs on the platform /
 * RTMP URL pair whatever the caller validated: it refuses, without writing, a URL the
 * syntactic guard rejects and a host that does not resolve to public addresses only.
 * The stream key is stored as an authenticated envelope. The success response is formed
 * before playout forward restarts, so an unreadable stored key cannot fail after that
 * side effect.
 */
export async function createSimulcastDestination(
  input: CreateSimulcastDestination,
): Promise<Result<SimulcastDestination>> {
  const pair = checkDestinationPair(input.platform, input.rtmpUrl);
  if (!pair.ok) return pair;
  const host = await assertRtmpHostResolvesPublicly(input.rtmpUrl);
  if (!host.ok) return host;

  const id = randomUUID();
  const streamKey = encryptSimulcastStreamKey(input.streamKey, id, config);
  const [inserted] = await db
    .insert(simulcastDestinations)
    .values({
      id,
      platform: input.platform,
      label: input.label,
      rtmpUrl: input.rtmpUrl,
      streamKey,
    })
    .returning();

  if (!inserted) return err(new AppError("INSERT_FAILED", "Failed to create destination", 500));

  const response = toDestinationResponse(inserted, "update", input.streamKey);
  await restartPlayoutForward();
  return ok(response);
}

/**
 * Update a platform simulcast destination. The platform / RTMP URL pair is checked
 * against the address guard as the row will hold it (see `patchDestination`). The
 * response exposes at most the policy-derived key prefix: an unreadable stored key
 * yields an empty prefix and a logged event rather than an error. Restarts playout
 * forward only after the response is formed.
 */
export async function updateSimulcastDestination(
  id: string,
  input: UpdateSimulcastDestination,
): Promise<Result<SimulcastDestination>> {
  const patched = await patchDestination(id, eq(simulcastDestinations.id, id), input);
  if (!patched.ok) return patched;

  const response = toDestinationResponse(patched.value, "update", input.streamKey);
  await restartPlayoutForward();
  return ok(response);
}

/** Delete a platform simulcast destination. Restarts playout forward. */
export async function deleteSimulcastDestination(
  id: string,
): Promise<Result<void>> {
  const [deleted] = await db
    .delete(simulcastDestinations)
    .where(eq(simulcastDestinations.id, id))
    .returning({ id: simulcastDestinations.id });

  if (!deleted) return err(new NotFoundError("Simulcast destination not found"));

  await restartPlayoutForward();
  return ok(undefined);
}

// ── Creator-Scoped CRUD ──

/**
 * List simulcast destinations for a creator (owner or platform admin). Each row exposes at
 * most the policy-derived key prefix; an unreadable stored key yields an empty prefix for
 * that row alone and leaves the rest of the list intact.
 */
export async function listCreatorSimulcastDestinations(
  userId: string,
  creatorId: string,
  userRoles?: string[],
): Promise<Result<SimulcastDestination[]>> {
  const access = await requireSimulcastAccess(userId, creatorId, userRoles);
  if (!access.ok) return access;

  const rows = await db
    .select()
    .from(simulcastDestinations)
    .where(eq(simulcastDestinations.creatorId, creatorId));
  return ok(rows.map((row) => toDestinationResponse(row, "list")));
}

/**
 * Create a simulcast destination for a creator, for a caller holding `manageStreaming`
 * (platform admins included). The address guard runs on the platform / RTMP URL pair
 * whatever the caller validated: it refuses, without writing, a URL the syntactic guard
 * rejects and a host that does not resolve to public addresses only, or a creator
 * already at the per-creator cap. The stream key is stored as an authenticated envelope
 * and the response carries at most its policy-derived prefix. Never restarts playout forward.
 */
export async function createCreatorSimulcastDestination(
  userId: string,
  creatorId: string,
  input: CreateSimulcastDestination,
  userRoles?: string[],
): Promise<Result<SimulcastDestination>> {
  const access = await requireSimulcastAccess(userId, creatorId, userRoles);
  if (!access.ok) return access;

  const pair = checkDestinationPair(input.platform, input.rtmpUrl);
  if (!pair.ok) return pair;

  // The per-creator cap and the host check are independent of each other.
  const [countRows, host] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(simulcastDestinations)
      .where(eq(simulcastDestinations.creatorId, creatorId)),
    assertRtmpHostResolvesPublicly(input.rtmpUrl),
  ]);
  if (!host.ok) return host;

  const count = countRows[0]?.count ?? 0;

  if (count >= MAX_CREATOR_SIMULCAST_DESTINATIONS) {
    return err(
      new ValidationError(
        `Maximum of ${MAX_CREATOR_SIMULCAST_DESTINATIONS} simulcast destinations per creator`,
      ),
    );
  }

  const id = randomUUID();
  const streamKey = encryptSimulcastStreamKey(input.streamKey, id, config);
  const [inserted] = await db
    .insert(simulcastDestinations)
    .values({
      id,
      platform: input.platform,
      label: input.label,
      rtmpUrl: input.rtmpUrl,
      streamKey,
      creatorId,
    })
    .returning();

  if (!inserted)
    return err(new AppError("INSERT_FAILED", "Failed to create destination", 500));

  // Creator forward changes apply on next stream — no SRS restart needed.
  // SRS on_forward fires per-publish, and kicking a creator's OBS would be disruptive.
  return ok(toDestinationResponse(inserted, "update", input.streamKey));
}

/**
 * Update a creator's simulcast destination, for a caller holding `manageStreaming`
 * (platform admins included). The platform / RTMP URL pair is checked against the
 * address guard as the row will hold it (see `patchDestination`). A destination outside
 * `creatorId` reads as not found. The response exposes at most the policy-derived key
 * prefix: an unreadable stored key yields an empty prefix and a logged event, never an error.
 */
export async function updateCreatorSimulcastDestination(
  userId: string,
  creatorId: string,
  destId: string,
  input: UpdateSimulcastDestination,
  userRoles?: string[],
): Promise<Result<SimulcastDestination>> {
  const access = await requireSimulcastAccess(userId, creatorId, userRoles);
  if (!access.ok) return access;

  const patched = await patchDestination(
    destId,
    and(
      eq(simulcastDestinations.id, destId),
      eq(simulcastDestinations.creatorId, creatorId),
    ),
    input,
  );
  if (!patched.ok) return patched;

  return ok(toDestinationResponse(patched.value, "update", input.streamKey));
}

/** Delete a creator's simulcast destination (owner or platform admin). */
export async function deleteCreatorSimulcastDestination(
  userId: string,
  creatorId: string,
  destId: string,
  userRoles?: string[],
): Promise<Result<void>> {
  const access = await requireSimulcastAccess(userId, creatorId, userRoles);
  if (!access.ok) return access;

  const [deleted] = await db
    .delete(simulcastDestinations)
    .where(
      and(
        eq(simulcastDestinations.id, destId),
        eq(simulcastDestinations.creatorId, creatorId),
      ),
    )
    .returning({ id: simulcastDestinations.id });

  if (!deleted) return err(new NotFoundError("Simulcast destination not found"));

  return ok(undefined);
}

// ── on_forward Query ──

/**
 * Return composed RTMP URLs for the active simulcast destinations that pass the
 * syntactic address guard.
 * No creatorId = platform destinations (playout on_forward).
 * With creatorId = creator destinations (creator on_forward).
 *
 * A stored destination that fails the guard — a row saved before the guard covered
 * its spelling, or written outside the service — is left out with a warning, so SRS is
 * never handed it. Hosts are not resolved here.
 *
 * Each accepted row's key is read through its authenticated envelope, or through the
 * controlled legacy read. A row whose key cannot be read is skipped with a logged event
 * naming ids and the reason only; its valid siblings are still returned.
 */
export async function getActiveSimulcastUrls(
  creatorId?: string,
): Promise<string[]> {
  const conditions = [eq(simulcastDestinations.isActive, true)];

  if (creatorId !== undefined) {
    conditions.push(eq(simulcastDestinations.creatorId, creatorId));
  } else {
    conditions.push(isNull(simulcastDestinations.creatorId));
  }

  const rows = await db
    .select({
      id: simulcastDestinations.id,
      creatorId: simulcastDestinations.creatorId,
      platform: simulcastDestinations.platform,
      rtmpUrl: simulcastDestinations.rtmpUrl,
      streamKey: simulcastDestinations.streamKey,
    })
    .from(simulcastDestinations)
    .where(and(...conditions));

  const forwardable = rows.filter((row) => {
    const platform = isSimulcastPlatform(row.platform) ? row.platform : undefined;
    if (isAllowedSimulcastRtmpUrl(row.rtmpUrl, platform)) return true;
    logger.warn(
      {
        event: "simulcast_destination_refused",
        at: "forward",
        destinationId: row.id,
        creatorId: row.creatorId,
      },
      "Skipped an active simulcast destination that fails the address guard",
    );
    return false;
  });

  const urls: string[] = [];
  for (const row of forwardable) {
    const storedKey = readStoredSimulcastStreamKey(row.streamKey, row.id, config);
    if (!storedKey.ok) {
      logUnreadableKey(row, "forward", storedKey.error);
      continue;
    }
    urls.push(`${row.rtmpUrl}/${storedKey.value}`);
  }
  return urls;
}

// ── SRS Forward Restart ──

/**
 * Restart SRS forward for the broadcast stream by kicking its publisher.
 *
 * SRS on_forward fires once per publish and is not re-triggered by config reload.
 * Kicking the broadcast publisher causes Liquidsoap to reconnect, which fires a
 * fresh on_forward that picks up the latest platform simulcast destinations.
 * Background playout and creator live-ingest publishers are left untouched.
 */
async function restartPlayoutForward(): Promise<void> {
  const srsApiUrl = config.SRS_API_URL;
  if (!srsApiUrl) return;

  try {
    const broadcastChannels = await db
      .select({ srsStreamName: channels.srsStreamName })
      .from(channels)
      .where(and(eq(channels.isActive, true), eq(channels.role, "broadcast")));

    const broadcastStreams = new Set(
      broadcastChannels.map((c) => c.srsStreamName),
    );

    if (broadcastStreams.size === 0) return;

    const res = await fetch(`${srsApiUrl}/api/v1/streams?count=100`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return;

    const data = (await res.json()) as {
      streams?: Array<{
        name: string;
        publish?: { active?: boolean; cid?: string };
      }>;
    };

    for (const stream of data.streams ?? []) {
      if (
        broadcastStreams.has(stream.name) &&
        stream.publish?.active &&
        stream.publish.cid
      ) {
        logger.info({ stream: stream.name }, "Kicking broadcast publisher to restart forward");
        await fetch(`${srsApiUrl}/api/v1/clients/${stream.publish.cid}`, {
          method: "DELETE",
          signal: AbortSignal.timeout(5_000),
        });
      }
    }
  } catch (e) {
    logger.warn(
      { error: e instanceof Error ? e.message : String(e) },
      "Failed to restart broadcast forward — destinations won't update until next publish",
    );
  }
}
