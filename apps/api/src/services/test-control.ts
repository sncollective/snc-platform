import { randomUUID } from "node:crypto";

import type Stripe from "stripe";
import { and, asc, eq, like, notLike, or } from "drizzle-orm";
import { AppError, NotFoundError, ok, err, ValidationError } from "@snc/shared";
import type { FounderCadence, FounderPreference, Result } from "@snc/shared";

import { db } from "../db/connection.js";
import { content } from "../db/schema/content.schema.js";
import { channelContent, playoutQueue } from "../db/schema/playout-queue.schema.js";
import { playoutItems } from "../db/schema/playout.schema.js";
import { channels } from "../db/schema/streaming.schema.js";
import { studioInquiries } from "../db/schema/studio.schema.js";
import { founderContributions, founderSupporters, userSubscriptions } from "../db/schema/subscription.schema.js";
import { users } from "../db/schema/user.schema.js";
import { config } from "../config.js";
import { regenerateAndRestart, waitForHealth } from "./liquidsoap-config.js";
import { enqueue } from "./playout-queue-transitions.js";
import { orchestrator } from "../routes/playout-channels.init.js";
import { FOUNDER_E2E_EMAIL_PATTERN, recordFounderCheckoutCompleted } from "./founder-supporter.js";

// ── Stable Demo Fixture IDs ──

const TEST_CONTROL_PREFIX = "e2e-tc-maya-programming";
const MAYA_CREATOR_ID = "00000000-0000-4000-a000-000000000002";
const MAYA_CHANNEL_ID = "00000000-0000-4000-c000-000000000001";
const STUDIO_TOUR_CONTENT_ID = "00000000-0000-4000-a000-000000000103";

const MAYA_POOL_ROW_ID = `${TEST_CONTROL_PREFIX}-pool-studio-tour`;
const MAYA_QUEUE_ROW_ID = `${TEST_CONTROL_PREFIX}-queue-studio-tour`;
const DEFAULT_QUEUE_POSITION = 1;

const ADMIN_PLAYOUT_PREFIX = "e2e-tc-admin-playout";
const DEFAULT_ADMIN_PLAYOUT_TITLE = "E2E Played Playout Track";
const DEFAULT_ADMIN_PLAYOUT_LAST_PLAYED_ISO = "2026-01-15T11:30:00.000Z";
const DEFAULT_ADMIN_PLAYOUT_CREATED_ISO = "2026-01-15T10:00:00.000Z";
const DEFAULT_ADMIN_PLAYOUT_PLAY_COUNT = 2;
const DEFAULT_ADMIN_PLAYOUT_POSITION = 9900;

export type AdminPlayoutSeedOptions = {
  readonly fixtureId: string;
  readonly title?: string | undefined;
  readonly lastPlayedAtIso?: string | undefined;
  readonly playCount?: number | undefined;
  readonly createdAtIso?: string | undefined;
};

export type AdminPlayoutPoolState = {
  readonly channelId: string;
  readonly channelName: string;
  readonly playoutItemId: string;
  readonly poolRowId: string;
  readonly title: string;
  readonly fixtureId: string;
  readonly lastPlayedAt: string;
  readonly playCount: number;
  readonly createdChannel: boolean;
};

export type FounderSupporterSeedOptions = {
  readonly email: string;
  readonly cadence: FounderCadence;
  readonly amountCents: number;
  readonly preference?: FounderPreference | null | undefined;
};

export type FounderSupporterSeed = {
  readonly userId: string;
  readonly stripeCheckoutSessionId: string;
  readonly stripeSubscriptionId: string | null;
};

export type MayaProgrammingSeedOptions = {
  pool?: boolean | undefined;
  queue?: boolean | undefined;
  fixtureId?: string | undefined;
  title?: string | undefined;
  timestampIso?: string | undefined;
  channelActive?: boolean | undefined;
  syncPlaybackEngine?: boolean | undefined;
};

export type MayaProgrammingState = {
  channelId: string;
  creatorId: string;
  contentId: string;
  title: string;
  fixtureId: string | null;
  seededPool: boolean;
  seededQueue: boolean;
  channelActive: boolean;
  playbackEngineSynced: boolean;
};

// ── Private Helpers ──

const fixtureContentId = (fixtureId: string): string =>
  `${TEST_CONTROL_PREFIX}-content-${fixtureId}`;

const fixturePoolRowId = (fixtureId: string): string =>
  `${TEST_CONTROL_PREFIX}-pool-${fixtureId}`;

const fixtureQueueRowId = (fixtureId: string): string =>
  `${TEST_CONTROL_PREFIX}-queue-${fixtureId}`;

const fixtureSlug = (fixtureId: string): string => `${TEST_CONTROL_PREFIX}-${fixtureId}`;

const adminPlayoutChannelId = (fixtureId: string): string =>
  `${ADMIN_PLAYOUT_PREFIX}-channel-${fixtureId}`;

const adminPlayoutItemId = (fixtureId: string): string =>
  `${ADMIN_PLAYOUT_PREFIX}-item-${fixtureId}`;

const adminPlayoutPoolRowId = (fixtureId: string): string =>
  `${ADMIN_PLAYOUT_PREFIX}-pool-${fixtureId}`;

const assertValidFixtureId = (fixtureId: string): Result<void, AppError> => {
  if (/^[a-z0-9][a-z0-9-]{2,120}$/.test(fixtureId)) return ok(undefined);

  return err(
    new AppError(
      "TEST_CONTROL_INVALID_FIXTURE",
      "Test-control fixtureId must be a stable lowercase slug",
      400,
    ),
  );
};

const resolveFixture = (options: MayaProgrammingSeedOptions = {}) => {
  const fixtureId = options.fixtureId;
  const title = options.title ?? "Studio Tour 2026";

  if (!fixtureId) {
    return {
      fixtureId: null,
      contentId: STUDIO_TOUR_CONTENT_ID,
      poolRowId: MAYA_POOL_ROW_ID,
      queueRowId: MAYA_QUEUE_ROW_ID,
      title,
    };
  }

  return {
    fixtureId,
    contentId: fixtureContentId(fixtureId),
    poolRowId: fixturePoolRowId(fixtureId),
    queueRowId: fixtureQueueRowId(fixtureId),
    title,
  };
};

const verifyMayaDemoRows = async (): Promise<Result<void, AppError>> => {
  const [channel] = await db
    .select({ id: channels.id })
    .from(channels)
    .where(
      and(
        eq(channels.id, MAYA_CHANNEL_ID),
        eq(channels.creatorId, MAYA_CREATOR_ID),
        eq(channels.ownership, "creator"),
        eq(channels.role, "live-ingest"),
      ),
    );

  if (!channel) {
    return err(
      new AppError(
        "TEST_CONTROL_SEED_MISSING",
        "Maya creator-programming channel is not seeded",
        409,
      ),
    );
  }

  const [studioTour] = await db
    .select({ id: content.id })
    .from(content)
    .where(
      and(
        eq(content.id, STUDIO_TOUR_CONTENT_ID),
        eq(content.creatorId, MAYA_CREATOR_ID),
      ),
    );

  if (!studioTour) {
    return err(
      new AppError(
        "TEST_CONTROL_SEED_MISSING",
        "Maya Studio Tour content is not seeded",
        409,
      ),
    );
  }

  return ok(undefined);
};

const setMayaChannelActive = async (isActive: boolean): Promise<void> => {
  await db
    .update(channels)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(channels.id, MAYA_CHANNEL_ID));
};

/**
 * Poll Maya's creator-channel harbor now-playing endpoint until a handler is
 * registered (any 2xx or 4xx with a JSON/XHTML harbor body, NOT a connection
 * reset or 404 "page not available"). Returns true once the handler is live.
 */
const waitForMayaChannelHarbor = async (
  maxAttempts: number,
  intervalMs: number,
): Promise<boolean> => {
  const baseUrl = config.LIQUIDSOAP_API_URL;
  if (!baseUrl) return true;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(
        `${baseUrl}/channels/${MAYA_CHANNEL_ID}/now-playing`,
        { signal: AbortSignal.timeout(1_500) },
      );
      // A registered handler returns 200 with JSON; an unregistered harbor path
      // returns 404 with an XHTML "page not available" body. Connection reset /
      // ECONNREFUSED means the process is still restarting.
      if (res.ok) return true;
    } catch {
      // still restarting or handler not registered yet
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
};

const syncPlaybackEngine = async (
  options: { expectChannelActive?: boolean } = {},
): Promise<Result<void, AppError>> => {
  const restart = await regenerateAndRestart();
  if (!restart.ok) return restart;

  const healthy = await waitForHealth(15, 2_000);
  if (!healthy) {
    return err(
      new AppError(
        "TEST_CONTROL_PLAYBACK_ENGINE_UNHEALTHY",
        "Liquidsoap did not become healthy after playback test-control sync",
        502,
      ),
    );
  }

  // The /health endpoint can respond before Liquidsoap has finished registering
  // the per-channel harbor handlers after a restart — the orchestrator's
  // prefetch push would then 404 and leave queued content unpushed (the
  // nowPlaying-never-promotes race). When the channel is being activated for a
  // playback proof, poll Maya's channel harbor endpoint until a handler is
  // registered before initializing the orchestrator. Skip this when
  // deactivating: the handler is intentionally absent for an inactive channel.
  if (options.expectChannelActive) {
    // Allow up to 30s so repeated Docker restart backoffs during back-to-back
    // playback proofs still finish registering Maya's harbor handler.
    const harborReady = await waitForMayaChannelHarbor(60, 500);
    if (!harborReady) {
      return err(
        new AppError(
          "TEST_CONTROL_PLAYBACK_HARBOR_NOT_READY",
          "Liquidsoap harbor handlers were not registered for Maya's channel after restart",
          502,
        ),
      );
    }
  }

  await orchestrator.initialize();
  return ok(undefined);
};

// ── Public API ──

/**
 * Delete one uniquely addressed soft-launch e2e inquiry and OTP-created user.
 * The route restricts addresses to the reserved example.com e2e namespace; cascades
 * remove follows, consent and auth rows belonging to the temporary user.
 */
export const cleanupSoftLaunchE2eState = async (
  email: string,
): Promise<{ readonly inquiriesDeleted: number; readonly usersDeleted: number }> => {
  const deletedInquiries = await db.delete(studioInquiries)
    .where(eq(studioInquiries.email, email)).returning({ id: studioInquiries.id });
  const deletedUsers = await db.delete(users)
    .where(eq(users.email, email)).returning({ id: users.id });
  return { inquiriesDeleted: deletedInquiries.length, usersDeleted: deletedUsers.length };
};

/**
 * Remove Maya creator-programming rows that make pool-mutating e2e specs order-dependent.
 *
 * Without a fixtureId, deletes prefixed deterministic test-control rows plus any prior
 * UI-created pool/queue rows for the original demo Studio Tour content. With a fixtureId,
 * cleanup is scoped to that deterministic content/pool/queue fixture so parallel e2e
 * workers do not delete each other's state. Queue rows go first to satisfy FK constraints.
 */
export const resetMayaCreatorProgramming = async (
  options: Pick<
    MayaProgrammingSeedOptions,
    "fixtureId" | "title" | "channelActive" | "syncPlaybackEngine"
  > = {},
): Promise<Result<MayaProgrammingState, AppError>> => {
  const verified = await verifyMayaDemoRows();
  if (!verified.ok) return verified;

  if (options.fixtureId) {
    const validFixture = assertValidFixtureId(options.fixtureId);
    if (!validFixture.ok) return validFixture;
  }

  const fixture = resolveFixture(options);
  const queuePredicate = fixture.fixtureId
    ? or(
        eq(playoutQueue.contentId, fixture.contentId),
        eq(playoutQueue.id, fixture.queueRowId),
      )
    : or(
        eq(playoutQueue.contentId, STUDIO_TOUR_CONTENT_ID),
        like(playoutQueue.id, `${TEST_CONTROL_PREFIX}-%`),
      );
  const poolPredicate = fixture.fixtureId
    ? or(
        eq(channelContent.contentId, fixture.contentId),
        eq(channelContent.id, fixture.poolRowId),
      )
    : or(
        eq(channelContent.contentId, STUDIO_TOUR_CONTENT_ID),
        like(channelContent.id, `${TEST_CONTROL_PREFIX}-%`),
      );

  await db
    .delete(playoutQueue)
    .where(and(eq(playoutQueue.channelId, MAYA_CHANNEL_ID), queuePredicate));

  await db
    .delete(channelContent)
    .where(and(eq(channelContent.channelId, MAYA_CHANNEL_ID), poolPredicate));

  if (fixture.fixtureId) {
    await db.delete(content).where(eq(content.id, fixture.contentId));
  } else {
    await db.delete(content).where(like(content.id, `${TEST_CONTROL_PREFIX}-content-%`));
  }

  if (options.channelActive !== undefined) {
    await setMayaChannelActive(options.channelActive);
  }

  if (options.syncPlaybackEngine) {
    const synced = await syncPlaybackEngine({
      expectChannelActive: options.channelActive ?? false,
    });
    if (!synced.ok) return synced;
  }

  return ok({
    channelId: MAYA_CHANNEL_ID,
    creatorId: MAYA_CREATOR_ID,
    contentId: fixture.contentId,
    title: fixture.title,
    fixtureId: fixture.fixtureId,
    seededPool: false,
    seededQueue: false,
    channelActive: options.channelActive ?? false,
    playbackEngineSynced: options.syncPlaybackEngine ?? false,
  });
};

/** Reset Maya programming state, then optionally seed a deterministic pool/queue fixture. */
export const seedMayaCreatorProgramming = async (
  options: MayaProgrammingSeedOptions = {},
): Promise<Result<MayaProgrammingState, AppError>> => {
  const reset = await resetMayaCreatorProgramming({
    ...options,
    syncPlaybackEngine: false,
  });
  if (!reset.ok) return reset;

  const seedPool = options.pool ?? true;
  const seedQueue = options.queue ?? false;
  const fixture = resolveFixture(options);

  if (seedQueue && !seedPool) {
    return err(
      new AppError(
        "TEST_CONTROL_INVALID_SEED",
        "Cannot seed queue without seeding the content pool",
        400,
      ),
    );
  }

  if (fixture.fixtureId) {
    const timestamp = options.timestampIso
      ? new Date(options.timestampIso)
      : new Date();
    await db.insert(content).values({
      id: fixture.contentId,
      creatorId: MAYA_CREATOR_ID,
      type: "video",
      title: fixture.title,
      slug: fixtureSlug(fixture.fixtureId),
      description: "Deterministic e2e creator-programming fixture.",
      visibility: "public",
      sourceType: "upload",
      mediaKey: `content/${fixture.contentId}/media/studio-tour.mp4`,
      thumbnailKey: `content/${fixture.contentId}/thumbnail/thumb.jpg`,
      publishedAt: timestamp,
      processingStatus: "ready",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  if (seedPool) {
    await db.insert(channelContent).values({
      id: fixture.poolRowId,
      channelId: MAYA_CHANNEL_ID,
      contentId: fixture.contentId,
      playoutItemId: null,
    });
  }

  if (seedQueue) {
    await enqueue({
      id: fixture.queueRowId,
      channelId: MAYA_CHANNEL_ID,
      source: { contentId: fixture.contentId },
      position: DEFAULT_QUEUE_POSITION,
    });
  }

  if (options.syncPlaybackEngine) {
    const synced = await syncPlaybackEngine({
      expectChannelActive: options.channelActive ?? false,
    });
    if (!synced.ok) return synced;
  }

  return ok({
    channelId: MAYA_CHANNEL_ID,
    creatorId: MAYA_CREATOR_ID,
    contentId: fixture.contentId,
    title: fixture.title,
    fixtureId: fixture.fixtureId,
    seededPool: seedPool,
    seededQueue: seedQueue,
    channelActive: options.channelActive ?? false,
    playbackEngineSynced: options.syncPlaybackEngine ?? false,
  });
};

/**
 * Remove deterministic admin-playout fixture rows for a single `fixtureId`.
 * Deletes queue rows, pool rows, the fixture playout item, and — only if the
 * seed created a temporary fixture channel — that prefixed channel row. Real
 * platform playout channels (such as S/NC Classics) are never deleted.
 */
export const resetAdminPlayoutPool = async (
  options: Pick<AdminPlayoutSeedOptions, "fixtureId">,
): Promise<Result<{ readonly fixtureId: string; readonly reset: true }, AppError>> => {
  const validFixture = assertValidFixtureId(options.fixtureId);
  if (!validFixture.ok) return validFixture;

  const itemId = adminPlayoutItemId(options.fixtureId);
  const poolRowId = adminPlayoutPoolRowId(options.fixtureId);
  const tempChannelId = adminPlayoutChannelId(options.fixtureId);

  await db
    .delete(playoutQueue)
    .where(eq(playoutQueue.playoutItemId, itemId));

  await db
    .delete(channelContent)
    .where(
      or(
        eq(channelContent.id, poolRowId),
        eq(channelContent.playoutItemId, itemId),
      ),
    );

  await db.delete(playoutItems).where(eq(playoutItems.id, itemId));
  await db.delete(channels).where(eq(channels.id, tempChannelId));

  return ok({ fixtureId: options.fixtureId, reset: true });
};

/**
 * Reset then seed a deterministic played pool row (`last_played_at IS NOT NULL`)
 * on an active platform playout channel for admin playout e2e setup.
 *
 * Targets the first active platform playout channel when one is already seeded;
 * in bare CI databases without `db:seed-channels`, creates a temporary prefixed
 * active platform playout channel that `resetAdminPlayoutPool` removes cleanly.
 */
export const seedAdminPlayoutPool = async (
  options: AdminPlayoutSeedOptions,
): Promise<Result<AdminPlayoutPoolState, AppError>> => {
  const reset = await resetAdminPlayoutPool({ fixtureId: options.fixtureId });
  if (!reset.ok) return reset;

  const title = options.title ?? DEFAULT_ADMIN_PLAYOUT_TITLE;
  const lastPlayedAtIso = options.lastPlayedAtIso ?? DEFAULT_ADMIN_PLAYOUT_LAST_PLAYED_ISO;
  const createdAtIso = options.createdAtIso ?? DEFAULT_ADMIN_PLAYOUT_CREATED_ISO;
  const playCount = options.playCount ?? DEFAULT_ADMIN_PLAYOUT_PLAY_COUNT;
  const lastPlayedAt = new Date(lastPlayedAtIso);
  const createdAt = new Date(createdAtIso);

  const [existingChannel] = await db
    .select({ id: channels.id, name: channels.name })
    .from(channels)
    .where(
      and(
        eq(channels.ownership, "platform"),
        eq(channels.role, "playout"),
        eq(channels.isActive, true),
        // Never attach one fixture onto another fixture's temporary channel:
        // resetting the first fixture deletes its temp channel and cascades.
        notLike(channels.id, `${ADMIN_PLAYOUT_PREFIX}-%`),
      ),
    )
    .orderBy(asc(channels.createdAt), asc(channels.id))
    .limit(1);

  let targetChannelId: string;
  let targetChannelName: string;
  let createdChannel = false;

  if (existingChannel) {
    targetChannelId = existingChannel.id;
    targetChannelName = existingChannel.name;
  } else {
    targetChannelId = adminPlayoutChannelId(options.fixtureId);
    targetChannelName = "E2E Playout Channel";
    createdChannel = true;

    await db.insert(channels).values({
      id: targetChannelId,
      name: targetChannelName,
      ownership: "platform",
      role: "playout",
      srsStreamName: `${ADMIN_PLAYOUT_PREFIX}-${options.fixtureId}`,
      isActive: true,
      createdAt,
      updatedAt: createdAt,
    });
  }

  const itemId = adminPlayoutItemId(options.fixtureId);
  const poolRowId = adminPlayoutPoolRowId(options.fixtureId);

  await db.insert(playoutItems).values({
    id: itemId,
    title,
    duration: 180,
    s3KeyPrefix: `${ADMIN_PLAYOUT_PREFIX}/${options.fixtureId}/`,
    processingStatus: "ready",
    position: DEFAULT_ADMIN_PLAYOUT_POSITION,
    enabled: true,
    createdAt,
    updatedAt: createdAt,
  });

  await db.insert(channelContent).values({
    id: poolRowId,
    channelId: targetChannelId,
    playoutItemId: itemId,
    contentId: null,
    lastPlayedAt,
    playCount,
    createdAt,
  });

  return ok({
    channelId: targetChannelId,
    channelName: targetChannelName,
    playoutItemId: itemId,
    poolRowId,
    title,
    fixtureId: options.fixtureId,
    lastPlayedAt: lastPlayedAt.toISOString(),
    playCount,
    createdChannel,
  });
};

/**
 * Mark a reserved `e2e-founder-*@example.com` user as a paid Founder Supporter by running the
 * real webhook handler over a synthetic, already-settled Stripe checkout session. The user
 * must already exist: the Founder journey registers it through the UI first, as a real
 * supporter would. Monthly seeds carry a synthetic live subscription (active, renewing in
 * 30 days) so the handler records the subscription row exactly as a webhook would.
 *
 * @returns The seeded ids, or `ValidationError` (400) for an address outside the reserved
 *   namespace and `NotFoundError` (404) when no reserved user has that address.
 */
export const seedFounderSupporterE2e = async (
  options: FounderSupporterSeedOptions,
): Promise<Result<FounderSupporterSeed, AppError>> => {
  if (!FOUNDER_E2E_EMAIL_PATTERN.test(options.email)) {
    return err(new ValidationError("Only reserved founder e2e addresses can be seeded"));
  }
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, options.email))
    .limit(1);
  if (!user) return err(new NotFoundError("Reserved founder e2e user not found; register it first"));

  const monthly = options.cadence === "monthly";
  const stripeCheckoutSessionId = `cs_e2e_${randomUUID()}`;
  const stripeSubscriptionId = monthly ? `sub_e2e_${randomUUID()}` : null;
  const preference = options.preference ?? null;
  const session = {
    id: stripeCheckoutSessionId,
    object: "checkout.session",
    mode: monthly ? "subscription" : "payment",
    payment_status: "paid",
    currency: "usd",
    amount_total: options.amountCents,
    customer: `cus_e2e_${randomUUID()}`,
    subscription: stripeSubscriptionId,
    payment_intent: `pi_e2e_${randomUUID()}`,
    metadata: {
      checkoutKind: "founder",
      userId: user.id,
      cadence: options.cadence,
      amountCents: String(options.amountCents),
      ...(preference
        ? { preferenceOption: preference.option, ...(preference.otherText ? { preferenceOther: preference.otherText } : {}) }
        : {}),
    },
    created: Math.floor(Date.now() / 1000),
  } as unknown as Stripe.Checkout.Session;
  const liveSub = monthly
    ? {
        status: "active" as const,
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        unitAmountCents: options.amountCents,
        currency: "usd",
      }
    : null;

  const recorded = await db.transaction((tx) => recordFounderCheckoutCompleted(tx, session, liveSub));
  if (!recorded.ok) return recorded;

  return ok({ userId: user.id, stripeCheckoutSessionId, stripeSubscriptionId });
};

/**
 * Delete a reserved `e2e-founder-*@example.com` user and every Founder billing row that
 * belongs to them: contributions, the supporter row, and their subscriptions. The shared
 * canonical Founder plan is never touched, and the address pattern keeps the delete inside
 * the reserved namespace.
 *
 * @returns How many rows of each kind were removed, or `ValidationError` (400) for an
 *   address outside the reserved namespace.
 */
export const cleanupFounderSupporterE2e = async (
  email: string,
): Promise<
  Result<
    {
      readonly contributionsDeleted: number;
      readonly supportersDeleted: number;
      readonly subscriptionsDeleted: number;
      readonly usersDeleted: number;
    },
    AppError
  >
> => {
  if (!FOUNDER_E2E_EMAIL_PATTERN.test(email)) {
    return err(new ValidationError("Only reserved founder e2e addresses can be cleaned up"));
  }
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!user) {
    return ok({ contributionsDeleted: 0, supportersDeleted: 0, subscriptionsDeleted: 0, usersDeleted: 0 });
  }

  const deleted = await db.transaction(async (tx) => {
    const contributions = await tx.delete(founderContributions)
      .where(eq(founderContributions.userId, user.id)).returning({ id: founderContributions.id });
    const supporters = await tx.delete(founderSupporters)
      .where(eq(founderSupporters.userId, user.id)).returning({ id: founderSupporters.userId });
    const subscriptions = await tx.delete(userSubscriptions)
      .where(eq(userSubscriptions.userId, user.id)).returning({ id: userSubscriptions.id });
    const removedUsers = await tx.delete(users).where(eq(users.id, user.id)).returning({ id: users.id });
    return {
      contributionsDeleted: contributions.length,
      supportersDeleted: supporters.length,
      subscriptionsDeleted: subscriptions.length,
      usersDeleted: removedUsers.length,
    };
  });
  return ok(deleted);
};
