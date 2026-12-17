import { randomUUID } from "node:crypto";
import { and, asc, count, eq, gte, isNull, notInArray, or, sql } from "drizzle-orm";

import {
  BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS,
  ConflictError,
  NotFoundError,
  RateLimitError,
  UpsertBandsintownConfigSchema,
  ValidationError,
  AppError,
  err,
  formatBandsintownCity,
  formatBandsintownDateLabel,
  getUpcomingCutoffDate,
  ok,
} from "@snc/shared";
import type {
  BandsintownConfigResponse,
  BandsintownShow,
  PressLiveDate,
  Result,
  UpsertBandsintownConfig,
} from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import {
  bandsintownEvents,
  creatorBandsintownConfigs,
} from "../db/schema/bandsintown.schema.js";
import type { BandsintownEventRow, CreatorBandsintownConfigRow } from "../db/schema/bandsintown.schema.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import {
  BANDSINTOWN_CLIENT_ERROR_MESSAGES,
  getDefaultBandsintownClient,
  parseBandsintownArtistInput,
} from "../lib/bandsintown-client.js";
import type {
  BandsintownClient,
  BandsintownClientError,
  BandsintownClientErrorCode,
  BandsintownClientEvent,
} from "../lib/bandsintown-client.js";
import { decryptBandsintownApiKey, encryptBandsintownApiKey } from "../lib/bandsintown-crypto.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";
import { rootLogger } from "../logging/logger.js";

// ── Constants ──

/** Upcoming shows returned per creator on the press page and the public profile. */
const DEFAULT_SHOWS_LIMIT = 50;

const ARTIST_UNIQUE_INDEX = "creator_bandsintown_configs_artist_idx";

type SyncErrorCode = BandsintownClientErrorCode | "decrypt_failed";

/**
 * The only text a `lastSyncError` may hold: one fixed sentence per failure code. It is never
 * built from an upstream body, a URL, or a thrown error message, any of which could carry `app_id`.
 */
export const BANDSINTOWN_SYNC_ERROR_MESSAGES: Readonly<Record<SyncErrorCode, string>> = {
  ...BANDSINTOWN_CLIENT_ERROR_MESSAGES,
  decrypt_failed: "The stored Bandsintown API key could not be read; re-enter it in the calendar settings",
};

const UNLINKED_ERROR_MESSAGE =
  "Another creator is already linked to this Bandsintown artist";
const RECONFIGURED_ERROR_MESSAGE = "Bandsintown configuration changed while syncing — please retry";
const KEY_REQUIRED_ERROR_MESSAGE =
  "A Bandsintown API key is required because no platform fallback key is configured";
const DECRYPT_FAILED_MESSAGE =
  "The stored Bandsintown API key could not be decrypted; re-enter it in the calendar settings";

// ── Public Types ──

/** Manual sync refused because the last attempt is still inside the cooldown window. */
export class BandsintownSyncCooldownError extends RateLimitError {
  readonly details: { readonly retryAfterSeconds: number };

  constructor(retryAfterSeconds: number) {
    super(`Bandsintown sync is cooling down; retry in ${retryAfterSeconds} seconds`);
    this.details = { retryAfterSeconds };
  }
}

/** An upstream Bandsintown failure surfaced to HTTP as 502. `reason` is the closed client code. */
export class BandsintownUpstreamError extends AppError {
  constructor(readonly reason: BandsintownClientErrorCode) {
    super("BANDSINTOWN_UPSTREAM_ERROR", BANDSINTOWN_SYNC_ERROR_MESSAGES[reason], 502);
  }
}

/** A creator's public shows plus the connection metadata the attribution link needs. */
export interface CreatorUpcomingShows {
  readonly shows: readonly BandsintownShow[];
  readonly artistUrl: string | null;
  readonly lastSyncedAt: string | null;
}

/** A show joined with its creator, for the landing-page merge. */
export type BandsintownLandingShow = BandsintownShow & {
  readonly creatorId: string;
  readonly creatorName: string;
};

type EventWriter = Pick<typeof db, "insert" | "delete">;

// ── Private Helpers ──

const logger = rootLogger.child({ service: "bandsintown" });

const platformFallbackAvailable = (): boolean => config.BANDSINTOWN_APP_ID !== undefined;

const toShow = (row: BandsintownEventRow): BandsintownShow => ({
  id: row.id,
  title: row.title,
  description: row.description,
  localDatetime: row.localDatetime,
  startsAt: toISO(row.startsAt),
  venueName: row.venueName,
  venueCity: row.venueCity,
  venueRegion: row.venueRegion,
  venueCountry: row.venueCountry,
  venueType: row.venueType,
  eventUrl: row.eventUrl,
  ticketUrl: row.ticketUrl,
  lineup: row.lineup ?? [],
});

const toConfigResponse = (
  row: CreatorBandsintownConfigRow | undefined,
  upcomingCount: number,
): BandsintownConfigResponse => row === undefined
  ? {
      connected: false,
      artistIdentifier: null,
      artistDisplayName: null,
      artistUrl: null,
      apiKeyConfigured: false,
      platformFallbackAvailable: platformFallbackAvailable(),
      lastSyncedAt: null,
      lastSyncStatus: "pending",
      lastSyncError: null,
      upcomingCount,
    }
  : {
      connected: true,
      artistIdentifier: row.artistIdentifier,
      artistDisplayName: row.artistDisplayName,
      artistUrl: row.artistUrl,
      apiKeyConfigured: row.encryptedApiKey !== null,
      platformFallbackAvailable: platformFallbackAvailable(),
      lastSyncedAt: toISOOrNull(row.lastSyncedAt),
      lastSyncStatus: row.lastSyncStatus,
      lastSyncError: row.lastSyncError,
      upcomingCount,
    };

const countUpcoming = async (creatorId: string): Promise<number> => {
  const rows = await db
    .select({ count: count() })
    .from(bandsintownEvents)
    .where(and(
      eq(bandsintownEvents.creatorId, creatorId),
      gte(bandsintownEvents.localDatetime, getUpcomingCutoffDate()),
    ));
  return rows[0]?.count ?? 0;
};

/** An upstream failure as the HTTP surface reports it: bad input as 400, anything else as 502. */
const toHttpError = (error: BandsintownClientError): AppError =>
  error.code === "artist_not_found" || error.code === "invalid_credentials"
    ? new ValidationError(BANDSINTOWN_SYNC_ERROR_MESSAGES[error.code])
    : new BandsintownUpstreamError(error.code);

/**
 * True when a thrown database error is the one-row-per-artist unique index refusing a second
 * creator. Drizzle wraps the driver error in `cause`, where postgres puts `code` and
 * `constraint_name`. The primary key never reaches here: the save's upsert handles that
 * conflict itself.
 */
const isArtistUniqueViolation = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false;
  const outer = error as { code?: unknown; constraint_name?: unknown; cause?: unknown };
  const inner = typeof outer.cause === "object" && outer.cause !== null
    ? outer.cause as { code?: unknown; constraint_name?: unknown }
    : {};
  const code = outer.code ?? inner.code;
  const constraint = outer.constraint_name ?? inner.constraint_name;
  return code === "23505"
    && (constraint === undefined || constraint === ARTIST_UNIQUE_INDEX);
};

interface ResolvedCredential {
  readonly appId: string;
  readonly encryptedApiKey: string | null;
}

/**
 * Resolve which credential a save will authenticate with and what it will store: a submitted
 * key is used and sealed; an omitted key keeps the stored one (or the platform fallback when
 * none is stored); `null` clears the stored key and requires the platform fallback.
 */
const resolveCredential = async (
  creatorId: string,
  apiKey: string | null | undefined,
): Promise<Result<ResolvedCredential, AppError>> => {
  if (typeof apiKey === "string") {
    return ok({
      appId: apiKey,
      encryptedApiKey: encryptBandsintownApiKey(apiKey, creatorId, config),
    });
  }

  if (apiKey === null) {
    const platform = config.BANDSINTOWN_APP_ID;
    if (platform === undefined) return err(new ValidationError(KEY_REQUIRED_ERROR_MESSAGE));
    return ok({ appId: platform, encryptedApiKey: null });
  }

  const [existing] = await db
    .select({ encryptedApiKey: creatorBandsintownConfigs.encryptedApiKey })
    .from(creatorBandsintownConfigs)
    .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
    .limit(1);
  const stored = existing?.encryptedApiKey ?? null;
  if (stored !== null) {
    const decrypted = decryptBandsintownApiKey(stored, creatorId, config);
    if (!decrypted.ok) return decrypted;
    return ok({ appId: decrypted.value, encryptedApiKey: stored });
  }

  const platform = config.BANDSINTOWN_APP_ID;
  if (platform === undefined) return err(new ValidationError(KEY_REQUIRED_ERROR_MESSAGE));
  return ok({ appId: platform, encryptedApiKey: null });
};

/**
 * Replace a creator's cached shows with a freshly fetched set. Unchanged shows keep their row
 * id through the upsert on `(creator_id, external_id)`; shows upstream no longer lists are
 * deleted. An empty set clears every row.
 */
const replaceCreatorEvents = async (
  tx: EventWriter,
  creatorId: string,
  events: readonly BandsintownClientEvent[],
  fetchedAt: Date,
): Promise<void> => {
  if (events.length > 0) {
    await tx
      .insert(bandsintownEvents)
      .values(events.map((event) => ({
        id: randomUUID(),
        creatorId,
        externalId: event.externalId,
        title: event.title,
        description: event.description,
        localDatetime: event.localDatetime,
        startsAt: event.startsAt,
        venueName: event.venueName,
        venueCity: event.venueCity,
        venueRegion: event.venueRegion,
        venueCountry: event.venueCountry,
        venueType: event.venueType,
        eventUrl: event.eventUrl,
        ticketUrl: event.ticketUrl,
        offerStatus: event.offerStatus,
        lineup: [...event.lineup],
        fetchedAt,
      })))
      .onConflictDoUpdate({
        target: [bandsintownEvents.creatorId, bandsintownEvents.externalId],
        set: {
          title: sql`excluded.title`,
          description: sql`excluded.description`,
          localDatetime: sql`excluded.local_datetime`,
          startsAt: sql`excluded.starts_at`,
          venueName: sql`excluded.venue_name`,
          venueCity: sql`excluded.venue_city`,
          venueRegion: sql`excluded.venue_region`,
          venueCountry: sql`excluded.venue_country`,
          venueType: sql`excluded.venue_type`,
          eventUrl: sql`excluded.event_url`,
          ticketUrl: sql`excluded.ticket_url`,
          offerStatus: sql`excluded.offer_status`,
          lineup: sql`excluded.lineup`,
          fetchedAt: sql`excluded.fetched_at`,
        },
      });
  }

  const externalIds = events.map((event) => event.externalId);
  await tx
    .delete(bandsintownEvents)
    .where(and(
      eq(bandsintownEvents.creatorId, creatorId),
      externalIds.length === 0 ? undefined : notInArray(bandsintownEvents.externalId, externalIds),
    ));
};

/** Record a failed attempt under the claimed config version, leaving cached shows and `lastSyncedAt` alone. */
const recordSyncFailure = async (
  executor: Pick<typeof db, "update">,
  creatorId: string,
  configVersion: number,
  code: SyncErrorCode,
  updatedAt: Date,
): Promise<void> => {
  await executor
    .update(creatorBandsintownConfigs)
    .set({ lastSyncStatus: "error", lastSyncError: BANDSINTOWN_SYNC_ERROR_MESSAGES[code], updatedAt })
    .where(and(
      eq(creatorBandsintownConfigs.creatorId, creatorId),
      eq(creatorBandsintownConfigs.configVersion, configVersion),
    ));
};

// ── Public API ──

/**
 * Read a creator's Bandsintown connection for the manage surface, with the number of cached
 * shows that still count as upcoming. Never returns the API key in any form. An unconnected
 * creator yields `connected: false` with null metadata rather than an error.
 */
export const getBandsintownConfig = async (
  creatorId: string,
): Promise<Result<BandsintownConfigResponse, AppError>> => {
  const [rows, upcomingCount] = await Promise.all([
    db
      .select()
      .from(creatorBandsintownConfigs)
      .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
      .limit(1),
    countUpcoming(creatorId),
  ]);
  return ok(toConfigResponse(rows[0], upcomingCount));
};

/**
 * Validate an artist against Bandsintown and save the connection, syncing its upcoming shows
 * in the same transaction as the config row.
 *
 * The artist identifier is canonicalized to Bandsintown's numeric `id_<n>` when it returns
 * one. The credential follows `input.apiKey`: a string is sealed with AES-256-GCM and used,
 * omission keeps the stored key (or the platform fallback), and `null` clears the stored key
 * and requires the platform fallback. Saving bumps `configVersion`, which fences any sync that
 * started under the previous configuration.
 *
 * Returns `ValidationError` (400) for malformed input, an unknown artist, or a rejected key,
 * `BandsintownUpstreamError` (502) for any other upstream failure, and `ConflictError` (409)
 * when another creator already links this artist. Nothing is written unless both upstream
 * reads succeed.
 *
 * @throws AppError when the configured encryption key is invalid.
 */
export const upsertBandsintownConfig = async (
  creatorId: string,
  input: UpsertBandsintownConfig,
  options: { client?: BandsintownClient } = {},
): Promise<Result<BandsintownConfigResponse, AppError>> => {
  const parsed = UpsertBandsintownConfigSchema.safeParse(input);
  if (!parsed.success) {
    return err(new ValidationError(
      "Invalid Bandsintown configuration",
      parsed.error.issues.map((issue) => issue.path.join(".")),
    ));
  }
  const artistInput = parseBandsintownArtistInput(parsed.data.artistIdentifier);
  const client = options.client ?? getDefaultBandsintownClient();

  const credential = await resolveCredential(creatorId, parsed.data.apiKey);
  if (!credential.ok) return credential;

  const artist = await client.getArtist(artistInput.segment, credential.value.appId);
  if (!artist.ok) {
    logger.warn({ event: "bandsintown_save_failed", creatorId, code: artist.error.code });
    return err(toHttpError(artist.error));
  }

  const canonicalName = artist.value.name.toLowerCase().trim();
  const artistIdentifier = artist.value.id !== null
    ? `id_${artist.value.id}`
    : canonicalName.length > 0 ? canonicalName : artistInput.segment;
  const artistUrl = artist.value.url ?? artistInput.canonicalArtistUrl;
  const artistDisplayName = artist.value.name || null;

  const events = await client.getUpcomingEvents(artistIdentifier, credential.value.appId);
  if (!events.ok) {
    logger.warn({ event: "bandsintown_save_failed", creatorId, code: events.error.code });
    return err(toHttpError(events.error));
  }

  const now = new Date();
  try {
    await db.transaction(async (tx) => {
      // Serializes with an in-flight sync's fenced commit, which takes the same row lock.
      await tx
        .select({ creatorId: creatorBandsintownConfigs.creatorId })
        .from(creatorBandsintownConfigs)
        .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
        .for("update");
      await tx
        .insert(creatorBandsintownConfigs)
        .values({
          creatorId,
          artistIdentifier,
          artistDisplayName,
          artistUrl,
          encryptedApiKey: credential.value.encryptedApiKey,
          lastSyncedAt: sql`now()`,
          lastSyncAttemptAt: sql`now()`,
          lastSyncStatus: "ok",
          createdAt: now,
          updatedAt: now,
        })
        // Handles the primary key itself, so two concurrent first-time saves both succeed;
        // the artist unique index still raises, and is mapped to a 409 below.
        .onConflictDoUpdate({
          target: creatorBandsintownConfigs.creatorId,
          set: {
            artistIdentifier,
            artistDisplayName,
            artistUrl,
            encryptedApiKey: credential.value.encryptedApiKey,
            configVersion: sql`${creatorBandsintownConfigs.configVersion} + 1`,
            lastSyncedAt: sql`now()`,
            lastSyncAttemptAt: sql`now()`,
            lastSyncStatus: "ok",
            lastSyncError: null,
            updatedAt: now,
          },
        });
      await replaceCreatorEvents(tx, creatorId, events.value, now);
    });
  } catch (error) {
    if (isArtistUniqueViolation(error)) return err(new ConflictError(UNLINKED_ERROR_MESSAGE));
    throw error;
  }

  return getBandsintownConfig(creatorId);
};

/**
 * Sync a connected creator's upcoming shows from Bandsintown.
 *
 * The call first claims the work with a single conditional `UPDATE` on
 * `last_sync_attempt_at`, so of two concurrent syncs only the one that moves the timestamp
 * proceeds and the other is refused with `BandsintownSyncCooldownError` (429, with
 * `retryAfterSeconds`). The upstream fetch then runs outside any transaction, and the result is
 * committed only if the config row still exists and still carries the claimed `configVersion`;
 * otherwise nothing is written and `ConflictError` (409) is returned.
 *
 * An upstream failure keeps the cached shows and `lastSyncedAt`, records a fixed
 * `lastSyncError`, and returns `BandsintownUpstreamError` (502). A stored key that cannot be
 * decrypted is recorded the same way and returns `BANDSINTOWN_KEY_DECRYPT_FAILED` (500).
 * `NotFoundError` means the creator is not connected. On success the shows are replaced
 * atomically and the refreshed connection is returned.
 *
 * @throws AppError when the configured encryption key is invalid.
 */
export const syncCreatorBandsintown = async (
  creatorId: string,
  options: { cooldownMs?: number; client?: BandsintownClient } = {},
): Promise<Result<BandsintownConfigResponse, AppError>> => {
  const cooldownMs = options.cooldownMs ?? BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS;
  const client = options.client ?? getDefaultBandsintownClient();

  const claimedRows = await db
    .update(creatorBandsintownConfigs)
    .set({ lastSyncAttemptAt: sql`now()` })
    .where(and(
      eq(creatorBandsintownConfigs.creatorId, creatorId),
      or(
        isNull(creatorBandsintownConfigs.lastSyncAttemptAt),
        sql`${creatorBandsintownConfigs.lastSyncAttemptAt} <= now() - (${cooldownMs}::double precision * interval '1 millisecond')`,
      ),
    ))
    .returning({
      artistIdentifier: creatorBandsintownConfigs.artistIdentifier,
      configVersion: creatorBandsintownConfigs.configVersion,
      encryptedApiKey: creatorBandsintownConfigs.encryptedApiKey,
    });
  const claimed = claimedRows[0];

  if (claimed === undefined) {
    // Both timestamps and the comparison stay on the database clock.
    const [row] = await db
      .select({
        retryAfterSeconds: sql<number>`ceil(extract(epoch from (${creatorBandsintownConfigs.lastSyncAttemptAt} + (${cooldownMs}::double precision * interval '1 millisecond') - now())))`,
      })
      .from(creatorBandsintownConfigs)
      .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
      .limit(1);
    if (row === undefined) return err(new NotFoundError("Bandsintown is not connected for this creator"));
    return err(new BandsintownSyncCooldownError(Math.max(1, row.retryAfterSeconds)));
  }

  // A stored key that will not decrypt, or a connection left without its platform fallback,
  // both leave the sync with no credential: record it and leave the cache alone.
  const key = claimed.encryptedApiKey !== null
    ? decryptBandsintownApiKey(claimed.encryptedApiKey, creatorId, config)
    : ok(config.BANDSINTOWN_APP_ID ?? null);
  if (!key.ok || key.value === null) {
    logger.warn({ event: "bandsintown_key_unreadable", creatorId, code: "decrypt_failed" });
    await recordSyncFailure(db, creatorId, claimed.configVersion, "decrypt_failed", new Date());
    return err(new AppError("BANDSINTOWN_KEY_DECRYPT_FAILED", DECRYPT_FAILED_MESSAGE, 500));
  }
  const appId = key.value;

  const events = await client.getUpcomingEvents(claimed.artistIdentifier, appId);
  if (!events.ok) {
    logger.warn({ event: "bandsintown_sync_failed", creatorId, code: events.error.code });
  }

  const now = new Date();
  const committed = await db.transaction(async (tx): Promise<boolean> => {
    const [row] = await tx
      .select({ configVersion: creatorBandsintownConfigs.configVersion })
      .from(creatorBandsintownConfigs)
      .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
      .for("update");
    // Disconnected or reconfigured while the upstream request was in flight: write nothing.
    if (row === undefined || row.configVersion !== claimed.configVersion) return false;

    if (!events.ok) {
      await recordSyncFailure(tx, creatorId, claimed.configVersion, events.error.code, now);
    } else {
      await replaceCreatorEvents(tx, creatorId, events.value, now);
      await tx
        .update(creatorBandsintownConfigs)
        .set({ lastSyncStatus: "ok", lastSyncError: null, lastSyncedAt: sql`now()`, updatedAt: now })
        .where(eq(creatorBandsintownConfigs.creatorId, creatorId));
    }
    return true;
  });

  if (!committed) return err(new ConflictError(RECONFIGURED_ERROR_MESSAGE));
  if (!events.ok) return err(new BandsintownUpstreamError(events.error.code));
  return getBandsintownConfig(creatorId);
};

/**
 * Remove a creator's Bandsintown connection and every cached show, under the same row lock a
 * sync's commit takes, so a sync that is mid-flight finds no row and writes nothing.
 * Idempotent for a creator that is not connected.
 */
export const disconnectBandsintown = async (
  creatorId: string,
): Promise<Result<void, AppError>> => {
  await db.transaction(async (tx) => {
    await tx
      .select({ creatorId: creatorBandsintownConfigs.creatorId })
      .from(creatorBandsintownConfigs)
      .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
      .for("update");
    await tx.delete(bandsintownEvents).where(eq(bandsintownEvents.creatorId, creatorId));
    await tx.delete(creatorBandsintownConfigs).where(eq(creatorBandsintownConfigs.creatorId, creatorId));
  });
  return ok(undefined);
};

/**
 * A creator's cached shows whose venue-local date still counts as upcoming, ordered by local
 * datetime then external id. Rows exist only while the creator is connected, and no upstream
 * request is ever made. The metadata comes from the connection, so an unconnected creator
 * resolves to empty shows with null `artistUrl` and `lastSyncedAt`.
 */
export const listCreatorUpcomingShows = async (
  creatorId: string,
  limit: number = DEFAULT_SHOWS_LIMIT,
): Promise<Result<CreatorUpcomingShows, AppError>> => {
  const [eventRows, configRows] = await Promise.all([
    db
      .select({ event: bandsintownEvents })
      .from(bandsintownEvents)
      .innerJoin(
        creatorBandsintownConfigs,
        eq(bandsintownEvents.creatorId, creatorBandsintownConfigs.creatorId),
      )
      .where(and(
        eq(bandsintownEvents.creatorId, creatorId),
        gte(bandsintownEvents.localDatetime, getUpcomingCutoffDate()),
      ))
      .orderBy(asc(bandsintownEvents.localDatetime), asc(bandsintownEvents.externalId))
      .limit(limit),
    db
      .select({
        artistUrl: creatorBandsintownConfigs.artistUrl,
        lastSyncedAt: creatorBandsintownConfigs.lastSyncedAt,
      })
      .from(creatorBandsintownConfigs)
      .where(eq(creatorBandsintownConfigs.creatorId, creatorId))
      .limit(1),
  ]);
  const meta = configRows[0];
  return ok({
    shows: eventRows.map(({ event }) => toShow(event)),
    artistUrl: meta?.artistUrl ?? null,
    lastSyncedAt: toISOOrNull(meta?.lastSyncedAt ?? null),
  });
};

/**
 * Cached shows of every connected, active creator whose venue-local date still counts as
 * upcoming, ordered by the pseudo-UTC sort key `startsAt` so they interleave chronologically
 * with `calendar_events`. Shows of inactive creators are excluded. Makes no upstream request.
 */
export const listAllUpcomingBandsintownShows = async (
  limit: number,
): Promise<Result<readonly BandsintownLandingShow[], AppError>> => {
  const rows = await db
    .select({ event: bandsintownEvents, creatorName: creatorProfiles.displayName })
    .from(bandsintownEvents)
    .innerJoin(
      creatorBandsintownConfigs,
      eq(bandsintownEvents.creatorId, creatorBandsintownConfigs.creatorId),
    )
    .innerJoin(creatorProfiles, eq(bandsintownEvents.creatorId, creatorProfiles.id))
    .where(and(
      eq(creatorProfiles.status, "active"),
      gte(bandsintownEvents.localDatetime, getUpcomingCutoffDate()),
    ))
    .orderBy(asc(bandsintownEvents.startsAt), asc(bandsintownEvents.localDatetime))
    .limit(limit);
  return ok(rows.map(({ event, creatorName }) => ({
    ...toShow(event),
    creatorId: event.creatorId,
    creatorName,
  })));
};

/**
 * Shape cached shows for the press page's live-dates list. `ticketUrl` falls back from the
 * ticket offer to the Bandsintown event page, and `ctaLabel` names which one it is.
 */
export const mapShowsToPressLiveDates = (
  shows: readonly BandsintownShow[],
): readonly PressLiveDate[] => shows.map((show) => ({
  id: show.id,
  dateTime: show.localDatetime,
  dateLabel: formatBandsintownDateLabel(show.localDatetime),
  venue: show.venueName,
  city: formatBandsintownCity(show.venueCity, show.venueRegion, show.venueCountry),
  ticketUrl: show.ticketUrl ?? show.eventUrl ?? null,
  ctaLabel: show.ticketUrl === null ? "RSVP" : "Tickets",
}));
