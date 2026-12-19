import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";

import {
  AppError,
  NotFoundError,
  ValidationError,
  err,
  ok,
} from "@snc/shared";
import type {
  BroadcastFeaturedLiveCreatorResponse,
  Result,
} from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { channels, streamSessions } from "../db/schema/streaming.schema.js";
import { rootLogger } from "../logging/logger.js";
import { teardownLiveChannel } from "./stream-lifecycle.js";
import { closeSession } from "./stream-sessions.js";

const SRS_TIMEOUT_MS = 5_000;
const CARRY_STARTUP_GRACE_MS = 15_000;
const MAX_SRS_RESPONSE_BYTES = 65_536;

const SrsStreamsResponseSchema = z.object({
  streams: z.array(
    z.object({
      publish: z
        .object({ active: z.boolean(), cid: z.string().nullish() })
        .nullish(),
    }),
  ),
});

const SrsKickResponseSchema = z.object({ code: z.number().int() });

export type ActiveCarriedSession = {
  readonly sessionId: string;
  readonly creatorId: string;
  readonly srsClientId: string;
};

const openCarriedSessionSelection = {
  sessionId: streamSessions.id,
  creatorId: streamSessions.creatorId,
  srsClientId: streamSessions.srsClientId,
  startedAt: streamSessions.startedAt,
} as const;

const readJson = async (response: Response): Promise<unknown | null> => {
  const text = await response.text();
  if (text.length > MAX_SRS_RESPONSE_BYTES) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

const activePublisherClientIds = async (): Promise<ReadonlySet<string> | null> => {
  if (!config.SRS_API_URL) return null;

  try {
    const response = await fetch(
      `${config.SRS_API_URL}/api/v1/streams?count=100`,
      { signal: AbortSignal.timeout(SRS_TIMEOUT_MS), redirect: "error" },
    );
    if (response.status !== 200) return null;

    const parsed = SrsStreamsResponseSchema.safeParse(await readJson(response));
    if (!parsed.success) return null;

    const activeClientIds = new Set<string>();
    for (const stream of parsed.data.streams) {
      if (stream.publish?.active && !stream.publish.cid) return null;
      if (stream.publish?.active && stream.publish.cid) {
        activeClientIds.add(stream.publish.cid);
      }
    }
    return activeClientIds;
  } catch {
    return null;
  }
};

const confirmSrsClientDisconnected = async (srsClientId: string): Promise<boolean> => {
  if (!config.SRS_API_URL) return false;

  try {
    const response = await fetch(
      `${config.SRS_API_URL}/api/v1/clients/${encodeURIComponent(srsClientId)}`,
      {
        method: "DELETE",
        signal: AbortSignal.timeout(SRS_TIMEOUT_MS),
        redirect: "error",
      },
    );
    if (response.status === 404) return true;
    if (!response.ok) return false;

    const parsed = SrsKickResponseSchema.safeParse(await readJson(response));
    return parsed.success && (parsed.data.code === 0 || parsed.data.code === 2049);
  } catch {
    return false;
  }
};

const liveConflictError = (): AppError =>
  new AppError(
    "FEATURED_CREATOR_LIVE",
    "Cannot change S/NC TV carry while a carried creator stream is live. Wait for it to end or force-clear the active carry.",
    409,
  );

const kickFailedError = (message = "Failed to disconnect active carried stream from SRS; carry remains locked so you can retry."): AppError =>
  new AppError("SRS_KICK_FAILED", message, 502);

/**
 * Reconcile open carried sessions against SRS publisher presence.
 *
 * Sessions younger than 15 seconds are left untouched. Mature sessions absent from
 * a valid SRS stream listing are closed and their channels torn down; transport,
 * timeout, status, and payload failures preserve every session. Returns the sessions
 * that remain open after confirmed reconciliation, without calling SRS when none exist.
 */
export const reconcileActiveCarriedSessions = async (): Promise<ActiveCarriedSession[]> => {
  const openSessions = await db
    .select(openCarriedSessionSelection)
    .from(streamSessions)
    .where(
      and(
        isNull(streamSessions.endedAt),
        eq(streamSessions.carriedOnBroadcast, true),
      ),
    );

  if (openSessions.length === 0) return [];

  const matureSessions = openSessions.filter(
    (session) => Date.now() - session.startedAt.getTime() >= CARRY_STARTUP_GRACE_MS,
  );
  if (matureSessions.length === 0 || !config.SRS_API_URL) return openSessions;

  const activeClientIds = await activePublisherClientIds();
  if (activeClientIds === null) return openSessions;

  const staleSessions = matureSessions.filter(
    (session) => !activeClientIds.has(session.srsClientId),
  );
  const closedSessionIds = new Set<string>();

  await Promise.all(
    staleSessions.map(async (session) => {
      try {
        const result = await closeSession({
          srsClientId: session.srsClientId,
          callbackPayload: { reason: "reconciled_stale_carry" },
        });
        if (!result.ok) return;

        await teardownLiveChannel(session.srsClientId);
        closedSessionIds.add(session.sessionId);
      } catch {
        rootLogger.warn(
          { event: "carried_session_reconcile_failed", sessionId: session.sessionId },
          "Failed to reconcile stale carried session; leaving it open",
        );
      }
    }),
  );

  return openSessions.filter((session) => !closedSessionIds.has(session.sessionId));
};

/**
 * Read the admin carry selector state from the active broadcast and open carried sessions.
 *
 * Active creators populate the options. Carry liveness and identity come from any open
 * carried session, independently of the broadcast's selected creator, so deactivating or
 * archiving that creator cannot hide the lock or force-clear control.
 */
export const getBroadcastFeaturedLiveCreator = async (): Promise<BroadcastFeaturedLiveCreatorResponse> => {
  const [[broadcast], activeCreators, carriedSessions] = await Promise.all([
    db
      .select({ featuredLiveCreatorId: channels.featuredLiveCreatorId })
      .from(channels)
      .where(and(eq(channels.role, "broadcast"), eq(channels.isActive, true)))
      .limit(1),
    db
      .select({
        id: creatorProfiles.id,
        displayName: creatorProfiles.displayName,
        handle: creatorProfiles.handle,
      })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.status, "active"))
      .orderBy(asc(creatorProfiles.displayName), asc(creatorProfiles.id)),
    db
      .select({
        creatorId: streamSessions.creatorId,
        displayName: creatorProfiles.displayName,
        handle: creatorProfiles.handle,
      })
      .from(streamSessions)
      .innerJoin(creatorProfiles, eq(creatorProfiles.id, streamSessions.creatorId))
      .where(
        and(
          isNull(streamSessions.endedAt),
          eq(streamSessions.carriedOnBroadcast, true),
        ),
      )
      .orderBy(asc(streamSessions.startedAt)),
  ]);

  const carried = carriedSessions[0];
  return {
    featuredLiveCreatorId: broadcast?.featuredLiveCreatorId ?? null,
    isFeaturedCreatorLive: carriedSessions.length > 0,
    carriedCreator: carried
      ? { id: carried.creatorId, displayName: carried.displayName, handle: carried.handle }
      : null,
    creators: activeCreators,
  };
};

/**
 * Select or clear the active broadcast channel's opt-in creator carry target.
 *
 * A conflicting open carry returns FEATURED_CREATOR_LIVE (409) unless force is set.
 * Force first confirms every conflicting SRS publisher disconnected, then locks the
 * broadcast row and rechecks for races before clearing only those confirmed sessions and
 * updating the selection. Missing SRS configuration, unsuccessful SRS response codes,
 * malformed responses, and transport failures return SRS_KICK_FAILED (502) without any
 * database mutation. Unknown and non-active targets return NOT_FOUND and VALIDATION_ERROR.
 */
export const setBroadcastFeaturedLiveCreator = async (
  creatorId: string | null,
  opts?: { readonly force?: boolean },
): Promise<Result<BroadcastFeaturedLiveCreatorResponse, AppError>> => {
  await reconcileActiveCarriedSessions();

  if (creatorId !== null) {
    const [creator] = await db
      .select({ status: creatorProfiles.status })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.id, creatorId))
      .limit(1);
    if (!creator) return err(new NotFoundError("Creator not found"));
    if (creator.status !== "active") {
      return err(new ValidationError("Featured live creator must be active"));
    }
  }

  const initialCarriedSessions = await db
    .select(openCarriedSessionSelection)
    .from(streamSessions)
    .where(
      and(
        isNull(streamSessions.endedAt),
        eq(streamSessions.carriedOnBroadcast, true),
      ),
    );
  const conflictingSessions = initialCarriedSessions.filter(
    (session) => session.creatorId !== creatorId,
  );

  if (conflictingSessions.length > 0 && opts?.force === true) {
    if (!config.SRS_API_URL) {
      return err(
        kickFailedError("Cannot force-clear active carry because SRS_API_URL is not configured."),
      );
    }

    const kickResults = await Promise.all(
      conflictingSessions.map((session) => confirmSrsClientDisconnected(session.srsClientId)),
    );
    if (kickResults.some((confirmed) => !confirmed)) return err(kickFailedError());
  }

  const kickedSessionIds = new Set(
    opts?.force === true ? conflictingSessions.map((session) => session.sessionId) : [],
  );

  const updateResult = await db.transaction(async (tx): Promise<Result<void, AppError>> => {
    const [broadcast] = await tx
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.role, "broadcast"), eq(channels.isActive, true)))
      .limit(1)
      .for("update");
    if (!broadcast) return err(new NotFoundError("Active broadcast channel not found"));

    const currentCarriedSessions = await tx
      .select(openCarriedSessionSelection)
      .from(streamSessions)
      .where(
        and(
          isNull(streamSessions.endedAt),
          eq(streamSessions.carriedOnBroadcast, true),
        ),
      );
    const currentConflicts = currentCarriedSessions.filter(
      (session) => session.creatorId !== creatorId,
    );
    if (
      currentConflicts.some((session) => !kickedSessionIds.has(session.sessionId))
    ) {
      return err(liveConflictError());
    }

    if (currentConflicts.length > 0) {
      await tx
        .update(streamSessions)
        .set({ carriedOnBroadcast: false })
        .where(
          and(
            eq(streamSessions.carriedOnBroadcast, true),
            isNull(streamSessions.endedAt),
            inArray(
              streamSessions.id,
              currentConflicts.map((session) => session.sessionId),
            ),
          ),
        );
    }

    await tx
      .update(channels)
      .set({ featuredLiveCreatorId: creatorId, updatedAt: new Date() })
      .where(eq(channels.id, broadcast.id));

    return ok(undefined);
  });

  if (!updateResult.ok) return updateResult;
  return ok(await getBroadcastFeaturedLiveCreator());
};

/**
 * Clear every channel's featured-creator reference to the given creator.
 *
 * Open carried session markers are deliberately preserved so an inactive or archived
 * publisher still blocks a second Liquidsoap carry until it ends or is force-cleared.
 */
export const clearFeaturedLiveCreator = async (creatorId: string): Promise<void> => {
  await db
    .update(channels)
    .set({ featuredLiveCreatorId: null, updatedAt: new Date() })
    .where(eq(channels.featuredLiveCreatorId, creatorId));
};
