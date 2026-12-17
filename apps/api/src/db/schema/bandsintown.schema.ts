import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { BANDSINTOWN_SYNC_STATUSES } from "@snc/shared";
import type { BandsintownSyncStatus } from "@snc/shared";

import { creatorProfiles } from "./creator.schema.js";

// ── Constants ──

/**
 * `YYYY-MM-DDTHH:MM:SS` as Bandsintown reports it: venue-local, with no UTC offset. The
 * same rule runs in `@snc/shared` before a write, so a row can only ever hold this shape.
 */
const LOCAL_DATETIME_CHECK = "local_datetime ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}$'";

// ── Creator Bandsintown Config ──

/**
 * A creator's Bandsintown connection. At most one row per creator; the artist identifier is
 * unique across creators so one Bandsintown artist is never linked twice. This is external,
 * read-only cache state: nothing here is remindable or editable like a `calendar_events` row.
 */
export const creatorBandsintownConfigs = pgTable(
  "creator_bandsintown_configs",
  {
    creatorId: text("creator_id")
      .primaryKey()
      .references(() => creatorProfiles.id, { onDelete: "cascade" }),
    /** Canonical API path segment: `id_<numeric>` when Bandsintown returned a numeric id, else the lowercased artist name. */
    artistIdentifier: text("artist_identifier").notNull(),
    artistDisplayName: text("artist_display_name"),
    /** `https:` Bandsintown artist page, used for attribution links. */
    artistUrl: text("artist_url"),
    /** AES-256-GCM envelope `enc:v1:<iv>:<tag>:<ct>`, or null when relying on `BANDSINTOWN_APP_ID`. */
    encryptedApiKey: text("encrypted_api_key"),
    /** Increments on every save; a sync that started under an older version cannot commit. */
    configVersion: integer("config_version").notNull().default(1),
    /** Time of the last successful sync; kept across failed attempts. */
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    /** Time of the last sync attempt, successful or not. Authoritative bound for the manual cooldown and the background TTL. */
    lastSyncAttemptAt: timestamp("last_sync_attempt_at", { withTimezone: true }),
    lastSyncStatus: text("last_sync_status")
      .$type<BandsintownSyncStatus>()
      .notNull()
      .default("pending"),
    /** Fixed, sanitized summary of the last failed attempt; null after a success. Never free text. */
    lastSyncError: text("last_sync_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("creator_bandsintown_configs_artist_idx").on(table.artistIdentifier),
    index("creator_bandsintown_configs_attempt_idx").on(table.lastSyncAttemptAt),
    check(
      "creator_bandsintown_configs_status_check",
      // Literal SQL, not bound parameters: drizzle-kit renders this text into DDL.
      sql`last_sync_status IN (${sql.raw(BANDSINTOWN_SYNC_STATUSES.map((status) => `'${status}'`).join(", "))})`,
    ),
  ],
);

export type CreatorBandsintownConfigRow = typeof creatorBandsintownConfigs.$inferSelect;

// ── Bandsintown Events ──

/**
 * Upcoming shows cached from Bandsintown, replaced on every sync. Rows are read-only cache:
 * `starts_at` is the venue-local time read as if it were UTC and exists only as a coarse
 * chronological sort key beside `calendar_events`.
 */
export const bandsintownEvents = pgTable(
  "bandsintown_events",
  {
    /** UUID, generated once and preserved across syncs by the upsert on `(creator_id, external_id)`. */
    id: text("id").primaryKey(),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creatorProfiles.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    localDatetime: text("local_datetime").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    venueName: text("venue_name").notNull(),
    venueCity: text("venue_city").notNull().default(""),
    venueRegion: text("venue_region").notNull().default(""),
    venueCountry: text("venue_country").notNull().default(""),
    venueType: text("venue_type").notNull().default("Venue"),
    eventUrl: text("event_url"),
    ticketUrl: text("ticket_url"),
    offerStatus: text("offer_status"),
    lineup: jsonb("lineup").$type<string[]>().notNull().default([]),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bandsintown_events_creator_external_idx").on(table.creatorId, table.externalId),
    index("bandsintown_events_creator_local_dt_idx").on(table.creatorId, table.localDatetime),
    index("bandsintown_events_starts_idx").on(table.startsAt),
    check("bandsintown_events_local_datetime_check", sql.raw(LOCAL_DATETIME_CHECK)),
  ],
);

export type BandsintownEventRow = typeof bandsintownEvents.$inferSelect;
