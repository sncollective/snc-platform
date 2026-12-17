---
id: "98jhcbsv-events-integration-pull-show-data-from-bandsintown-as-source-of-truth"
title: "Events integration — pull show data from Bandsintown as source of truth"
created: "2026-12-01T01:07:44Z"
updated: "2026-12-17T18:19:05Z"
workflow: "dev"
stage: "designing"
domain: ["calendar","creators","press"]
kind: "feature"
tags: ["design-review","security"]
surfaces: ["code","api","ui","schema","docs"]
---
Bands manage shows in multiple places (personal calendar, Bandsintown, Spotify). Goal: reduce duplicate entry by treating Bandsintown as the source of truth and pulling from it into the SNC platform.

## Architecture decision (2026-05-07 conversation)

- BIT is source of truth (not SNC platform) — bands enter shows in Bandsintown for Artists.
- BIT auto-pushes to Spotify (within ~24h once artist connects accounts) — no work for us.
- SNC platform pulls from BIT public API (read-only, `app_id` auth, no partnership needed) and displays shows.
- Eventbrite push from SNC is parked as nice-to-have.
- Personal calendar already covered elsewhere; note that BIT publishes per-artist iCal feeds, so platform iCal only matters if aggregating across artists or adding non-show events.

## Why not platform-as-source-of-truth

- No direct push API to Spotify exists (Spotify only ingests via partner ticketing platforms).
- BIT public API is read-only; write access requires their partnership program.
- Spotify ended its Songkick partnership; Bandsintown is now the indie path to Spotify.

## Revisit if

- Bandsintown partnership becomes accessible (cheaper/faster than expected).
- Platform needs to own canonical show data for governance/cooperative-membership reasons.

## Folded in (2026-12-01)

These were separate backlog items covering the same ground. Each is withdrawn with this item named as the reason and keeps its full text under `.work/closed/`.

- **Bandsintown integration (separate epic — reusable)** (`ketx5c15`). Server-fetch the Bandsintown public artist-events API (read-only, `app_id` auth, no partnership needed — researched in `events-integration-bandsintown-source-of-truth`) + cache (rate-limit-aware). Render the live-dates list (date / venue / location / ticket link). Reusable across surfaces: the press page (`creator-press-page-v2`) AND the creator pages — not just press. That's why it's scoped separately from the … *Triage:* Duplicate of 98jhcbsv, which holds the architecture decision.

## Intent

Pull upcoming live show data from Bandsintown as the source of truth and display it across S/NC's public surfaces (Press page Live Dates, Creator public profile, and Landing "Coming Up") using per-creator Bandsintown artist configuration with encrypted per-artist API keys (plus optional platform `BANDSINTOWN_APP_ID` fallback) and server-side Postgres caching.

## Boundaries

- **In scope:** Per-creator Bandsintown config (artist URL / `id_<num>` / artist name + encrypted per-artist API key, optional platform `BANDSINTOWN_APP_ID` fallback), server-side Bandsintown API client (`https://rest.bandsintown.com`), Postgres cache tables + Drizzle migration, periodic refresh + manual sync with cooldown, creator manage UI under `/creators/$creatorId/manage/calendar`, public display on Press page (`LiveDatesSection`), Creator public profile (`/creators/$creatorId`), and Landing "Coming Up" (`/api/events/upcoming` + `EventCard`), plus env/docs updates and full unit + integration test coverage.
- **Out of scope:** Write-back to Bandsintown, Spotify/Eventbrite push, Bandsintown partner API enrollment, live upstream fetching on visitor page views, PDF typesetting changes (`press-pdf.ts` / Typst), and production credential verification (tracked in a separate `operator` task depending on this feature closing).

## Acceptance

- **A1 (Per-creator config & encrypted key storage):** Authorized creator managers (`manageScheduling` permission or platform `admin`) can view, save, validate, and disconnect a creator's Bandsintown integration (accepting a Bandsintown artist URL like `https://www.bandsintown.com/a/15532000-animal-future`, `id_<numeric>`, or artist name, plus an optional per-artist API key; falls back to `BANDSINTOWN_APP_ID` when configured). Stored API keys are AES-256-GCM encrypted at rest with creator-bound AAD and domain-separated key derivation, never returned in API responses (boolean `apiKeyConfigured` only), and never logged (query strings containing `app_id` and raw upstream errors are redacted). Unauthorized callers receive 401/403.
- **A2 (Server-side Bandsintown client, caching & sync):** Outbound fetches pin origin to `https://rest.bandsintown.com`, URL-encode artist segments, enforce timeouts and strict response parsing, and validate `http:`/`https:` on all stored external URLs (`eventUrl`, `ticketUrl`). Saving config validates against Bandsintown and syncs upcoming shows atomically into Postgres (`bandsintown_events`), replacing removed/past rows per creator. Authorized managers can trigger manual sync with a cooldown/rate limit, and a scheduled background refresh updates connected creators on a bounded TTL without issuing upstream requests on visitor reads. Upstream failures preserve existing cached shows and record a sanitized `lastSyncError`.
- **A3 (Press page Live Dates):** `GET /api/creators/:creatorId/press` returns upcoming cached `liveDates` (formatted from local venue datetime without UTC day-shift, carrying validated ticket/event URLs and Bandsintown profile URL fallback when `content.liveDatesUrl` is unset), and `/creators/$creatorId/press` passes `liveDates` into both Template A and Template B `LiveDatesSection`.
- **A4 (Creator public profile shows):** Public creator profiles (`/creators/$creatorId`) display upcoming synced shows (date, venue, city/region, ticket/RSVP link, and "More on Bandsintown ↗" attribution) when synced shows exist, and omit the section cleanly when none exist.
- **A5 (Landing "Coming Up" merge):** `GET /api/events/upcoming` merges upcoming synced Bandsintown shows for active creators alongside public `calendar_events`, ordered chronologically and capped at `limit`. External Bandsintown rows expose `source: "bandsintown"`, safe `ticketUrl`/`externalUrl`, and local date presentation without timezone day-shift; `EventCard` renders an external ticket/show link action instead of the calendar reminder toggle for Bandsintown items while preserving existing reminder toggles for platform calendar events.
- **A6 (Manage UI, docs & verification):** `/creators/$creatorId/manage/calendar` provides a Bandsintown settings & sync section using semantic CSS tokens (`color-leaks.test.ts` clean). Env configuration (`apps/api/src/config.ts`, `.env.example`, and deploy/docs references) documents `BANDSINTOWN_APP_ID`. All required checks (`tests`, `platform-lint`, `migrations`, `doc-links`, `integration`) pass with deterministic unit and real-Postgres integration coverage.

## Design

## Outcome & Constraints

Treat Bandsintown as the read-only source of truth for live show dates across three operator-ratified S/NC public surfaces — **Press page (`LiveDatesSection`)**, **Creator public profile (`/creators/$creatorId`)**, and **Landing "Coming Up" (`/api/events/upcoming` + `EventCard`)** — backed by per-creator configuration in Postgres, AES-256-GCM encrypted per-artist API keys (with optional platform `BANDSINTOWN_APP_ID` fallback), and server-side cached show rows.

Hard constraints:
- **Zero upstream fetches on visitor reads:** Public endpoints (`GET /api/creators/:creatorId/press`, `GET /api/creators/:creatorId/shows`, `GET /api/events/upcoming`) read exclusively from Postgres, inner-joining `creator_bandsintown_configs` and active `creator_profiles`.
- **Single "upcoming" window & venue-local date truth:** Bandsintown returns venue-local `datetime` (`YYYY-MM-DDTHH:MM:SS`, no UTC offset). Display surfaces always render venue-local dates from `localDatetime` via `extractLocalDateParts` (zero UTC day-shift). A show is treated as "upcoming" iff `localDatetime.slice(0, 10) >= utcMinus12HoursDate` (the `YYYY-MM-DD` of `now - 12h` in UTC, corresponding to UTC-12, the westernmost timezone on Earth). Accepted trade-off: shows in eastern timezones (UTC+10..+14) remain listed for up to ~24–26h after local midnight until UTC-12 clears that calendar date, which is safe for live-dates listings and guarantees no show anywhere disappears before it plays.
- **Strict secret & SSRF hygiene:** `app_id` never appears in API responses, structured logs, or persisted `lastSyncError` strings. Outbound fetches pin origin to `https://rest.bandsintown.com` with `redirect: "manual"` (refusing 3xx so `app_id` never leaks cross-origin). `artistUrl` and `eventUrl` are allowlisted exclusively to `https:` on `bandsintown.com` / `www.bandsintown.com` / `m.bandsintown.com`; only `ticketUrl` accepts arbitrary `http:`/`https:` ticketing hosts.
- **Trust boundary (cooperative creator model):** S/NC creator profiles and teams are provisioned by platform admins (not open self-signup); creator managers (`manageScheduling`) are trusted to link their own artist page, and a unique index on `creator_bandsintown_configs.artist_identifier` prevents two creators from linking the same Bandsintown artist and duplicating shows on Landing "Coming Up".

## Alternatives Considered

1. **API credential model:**
   - *Platform-only `BANDSINTOWN_APP_ID`:* Blocked on Bandsintown's manual partner-key review queue; delays launch.
   - *Per-creator encrypted key + optional `BANDSINTOWN_APP_ID` fallback (Chosen):* Artists self-serve an API key immediately in *Bandsintown for Artists → Settings → General → Get API Key*, and S/NC can later set `BANDSINTOWN_APP_ID` as a zero-config fallback without schema changes.
2. **At-rest key derivation:**
   - *New mandatory `BANDSINTOWN_ENCRYPTION_KEY` in production:* Would break existing production deploys before any creator connects Bandsintown.
   - *Optional `BANDSINTOWN_ENCRYPTION_KEY` with HKDF-SHA256 fallback from `SIMULCAST_ENCRYPTION_KEY` (mandatory in prod) / `BETTER_AUTH_SECRET` (dev/test only) (Chosen):* Preserves production fail-closed key separation (distinct HKDF salt + info) while keeping deploys backwards-compatible. Trade-off documented in `.env.example` and standing docs: when `BANDSINTOWN_ENCRYPTION_KEY` is unset, rotating `SIMULCAST_ENCRYPTION_KEY` (or `BETTER_AUTH_SECRET` in dev) invalidates stored Bandsintown keys; setting a dedicated `BANDSINTOWN_ENCRYPTION_KEY` decouples rotation.
3. **Storage & schema home:**
   - *Import Bandsintown shows into `calendar_events`:* Pollutes internal studio/creator scheduling, breaks `createdBy NOT NULL` / reminder FK semantics, and conflates mutable internal events with external read-only cache rows.
   - *Dedicated `apps/api/src/db/schema/bandsintown.schema.ts` with `creator_bandsintown_configs` + `bandsintown_events` (Chosen):* Clean "one domain, one file" boundary and clean separation of external read-only rows from remindable `calendar_events`.
4. **Refresh & concurrency coordination:**
   - *Process-local `Map` + read-then-write timestamp check:* Races across API replicas and between PUT, DELETE, manual sync, and periodic refresh.
   - *Atomic SQL claim (`UPDATE ... WHERE ... RETURNING`) + monotonic `configVersion` fencing (`SELECT ... FOR UPDATE`) + non-reentrant periodic refresh (Chosen):* Linearizes PUT, DELETE, manual sync, and background refresh safely across processes without ghost-row resurrection or stale-artist overwrites.

## Data Model & Schema (`apps/api/src/db/schema/bandsintown.schema.ts`)

Generated exclusively via `bun run --filter @snc/api db:generate` (additive new-tables-only migration; never hand-written SQL).

1. **`creator_bandsintown_configs`**
   - `creatorId`: `text("creator_id").primaryKey().references(() => creatorProfiles.id, { onDelete: "cascade" })`
   - `artistIdentifier`: `text("artist_identifier").notNull()` — canonical API segment (`id_<numeric>` or trimmed artist name)
   - `artistDisplayName`: `text("artist_display_name")` — canonical artist name returned by Bandsintown
   - `artistUrl`: `text("artist_url")` — validated `https://` Bandsintown host profile URL (used for attribution)
   - `encryptedApiKey`: `text("encrypted_api_key")` — nullable AES-256-GCM envelope `enc:v1:<iv>:<tag>:<ct>`; `null` when relying on `BANDSINTOWN_APP_ID`
   - `configVersion`: `integer("config_version").notNull().default(1)` — monotonic version incremented on every PUT; used to fence in-flight syncs
   - `lastSyncedAt`: `timestamp("last_synced_at", { withTimezone: true })` — timestamp of last **successful** sync (preserved across failed retries)
   - `lastSyncAttemptAt`: `timestamp("last_sync_attempt_at", { withTimezone: true })` — timestamp of last sync attempt (success or failure); authoritative SQL bound for both manual 60s cooldown and background 60m TTL
   - `lastSyncStatus`: `text("last_sync_status").$type<BandsintownSyncStatus>().notNull().default("pending")` — DB `CHECK (last_sync_status IN ('ok', 'error', 'pending'))` mirroring `BANDSINTOWN_SYNC_STATUSES`
   - `lastSyncError`: `text("last_sync_error")` — fixed-map sanitized error summary (`null` on success)
   - `createdAt`, `updatedAt`: `timestamp(..., { withTimezone: true }).notNull().defaultNow()`
   - Constraints & Indexes:
     - `uniqueIndex("creator_bandsintown_configs_artist_idx").on(table.artistIdentifier)` (prevents duplicate artist linkage across creators; returns 409 `ConflictError`)
     - `index("creator_bandsintown_configs_attempt_idx").on(table.lastSyncAttemptAt)` (background refresh scan)
     - `check("creator_bandsintown_configs_status_chk", sql\`...\`)`

2. **`bandsintown_events`**
   - `id`: `text("id").primaryKey()` — UUID (`crypto.randomUUID()`), preserved across sync updates via upsert on `(creator_id, external_id)`
   - `creatorId`: `text("creator_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" })`
   - `externalId`: `text("external_id").notNull()` — Bandsintown event ID
   - `title`: `text("title").notNull()` — capped ≤ 200 chars (Bandsintown `title` if non-empty, else `venueName`)
   - `description`: `text("description").notNull().default("")` — capped ≤ 2000 chars
   - `localDatetime`: `text("local_datetime").notNull()` — strict `YYYY-MM-DDTHH:MM:SS` venue-local string; DB `CHECK (local_datetime ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$')`
   - `startsAt`: `timestamp("starts_at", { withTimezone: true }).notNull()` — pseudo-UTC timestamp (`localDatetime + "Z"`) used ONLY as a coarse chronological merge key against `calendar_events`
   - `venueName`: `text("venue_name").notNull()` — capped ≤ 200 chars
   - `venueCity`: `text("venue_city").notNull().default("")` — capped ≤ 100 chars
   - `venueRegion`: `text("venue_region").notNull().default("")` — capped ≤ 100 chars
   - `venueCountry`: `text("venue_country").notNull().default("")` — capped ≤ 100 chars
   - `venueType`: `text("venue_type").notNull().default("Venue")` — capped ≤ 50 chars
   - `eventUrl`: `text("event_url")` — validated `https://` Bandsintown host URL (nullable)
   - `ticketUrl`: `text("ticket_url")` — validated `http:`/`https:` primary offer URL (prefers available `Tickets` offer, then any available offer, then first offer; nullable)
   - `offerStatus`: `text("offer_status")` — capped ≤ 50 chars, nullable
   - `lineup`: `jsonb("lineup").$type<string[]>().notNull().default([])` — capped ≤ 30 entries × 100 chars each
   - `fetchedAt`: `timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow()`
   - Indexes & Constraints:
     - `uniqueIndex("bandsintown_events_creator_external_idx").on(table.creatorId, table.externalId)`
     - `index("bandsintown_events_creator_local_dt_idx").on(table.creatorId, table.localDatetime)` (per-creator ordered upcoming reads)
     - `index("bandsintown_events_starts_idx").on(table.startsAt)` (global landing upcoming merge)
     - `check("bandsintown_events_local_dt_chk", sql\`...\`)`

## Shared Contracts (`packages/shared/src/`)

- **New `packages/shared/src/bandsintown.ts`** (re-exported from `packages/shared/src/index.ts`):
  - Constants: `BANDSINTOWN_SYNC_STATUSES = ["ok", "error", "pending"] as const`, `BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS = 60_000`, `BANDSINTOWN_SYNC_TTL_MS = 60 * 60 * 1000`, `BANDSINTOWN_MAX_EVENTS_PER_CREATOR = 200`.
  - `BandsintownShowSchema`, `BandsintownPublicShowsResponseSchema` (`{ shows, artistUrl, lastSyncedAt }`), `BandsintownConfigResponseSchema` (`{ connected, artistIdentifier, artistDisplayName, artistUrl, apiKeyConfigured, platformFallbackAvailable, lastSyncedAt, lastSyncStatus, lastSyncError, upcomingCount }`), `UpsertBandsintownConfigSchema` (`{ artistIdentifier: z.string().trim().min(1).max(300), apiKey: z.string().trim().min(1).max(512).nullable().optional() }`).
  - `PressLiveDateSchema`: `{ id: z.string(), dateTime: z.string(), dateLabel: z.string(), venue: z.string(), city: z.string(), ticketUrl: z.string().nullable(), ctaLabel: z.string().optional() }` — single source of truth imported by `apps/web/src/components/press/press-types.ts` (replacing its hand-written interface).
  - Pure date/location helpers: `isValidLocalDatetime(raw)` (strict regex + calendar round-trip rejecting e.g. `2026-02-30T20:00:00`), `getUpcomingCutoffDate(now = new Date())` (UTC `now - 12h` formatted `YYYY-MM-DD`), `extractLocalDateParts(localDatetime)` (`{ year, monthIndex, monthShort, day }`), `formatBandsintownDateLabel(localDatetime)` (e.g. `"May 14, 2026"`), `formatBandsintownCity(city, region, country)`.
- **`packages/shared/src/press.ts`:** Add optional `liveDates: z.array(PressLiveDateSchema).optional()` to `PressPagePayloadSchema` (backwards-compatible with existing fixtures).
- **`packages/shared/src/calendar.ts`:** Add backwards-compatible optional fields to `UpcomingEventSchema` with explicit JSDoc noting that when `source === "bandsintown"`, `startAt` is a venue-local-as-UTC chronological sort key (approximate ±14h vs true UTC instants) and display consumers MUST format date/time from `localDatetime` via `extractLocalDateParts`:
  - `source: z.enum(["calendar", "bandsintown"]).optional()`
  - `localDatetime: z.string().nullable().optional()`
  - `ticketUrl: z.string().nullable().optional()`
  - `externalUrl: z.string().nullable().optional()`

## Encryption, Redaction, Client & Sync Architecture (`apps/api/src/`)

- **Env (`apps/api/src/config.ts`, `.env.example`, `.forgejo/workflows/deploy-{demo,prod}.yml`, standing docs):**
  - Add optional `BANDSINTOWN_APP_ID: z.string().min(1).optional()` and optional `BANDSINTOWN_ENCRYPTION_KEY` validated by `decodeBandsintownEncryptionKey` (accepts 32 bytes as 64-char hex or canonical base64/base64url; throws `AppError("BANDSINTOWN_KEY_CONFIGURATION", "BANDSINTOWN_ENCRYPTION_KEY must encode exactly 32 bytes...", 500)` — never referencing `SIMULCAST_ENCRYPTION_KEY`).
  - Pass `BANDSINTOWN_APP_ID` and `BANDSINTOWN_ENCRYPTION_KEY` through deploy workflows and document both in `.env.example` and standing docs (including key-rotation coupling when `BANDSINTOWN_ENCRYPTION_KEY` is omitted and hourly backoff on failing credentials).
- **Log Redaction (`apps/api/src/logging/logger.ts`):**
  - Add `"apiKey"`, `"*.apiKey"`, `"*.app_id"`, `"req.body.apiKey"` to Pino `redact.paths`.
  - Never log caught `fetch` error objects or raw URLs; log only structured `{ creatorId, code }` using the closed `BandsintownClientErrorCode` union.
  - Build `lastSyncError` exclusively from a fixed `Record<BandsintownClientErrorCode | "decrypt_failed", string>` map — never by scrubbing free text.
- **Crypto (`apps/api/src/lib/bandsintown-crypto.ts`):**
  - AES-256-GCM versioned envelope (`enc:v1:<iv>:<tag>:<ct>`) bound to creator-scoped AAD `creator_bandsintown_configs:api_key:v1:${creatorId}`.
  - Key resolution: `BANDSINTOWN_ENCRYPTION_KEY` if set; else HKDF-SHA256 (`salt: "snc:bandsintown-api-key:salt:v1"`, `info: "snc:bandsintown-api-key:v1"`) from `SIMULCAST_ENCRYPTION_KEY` (required in production by `config.ts`) or `BETTER_AUTH_SECRET` (non-production only).
  - Never falls back to plaintext; decrypt failures throw a typed `AppError("BANDSINTOWN_KEY_DECRYPT_FAILED", ..., 500)`.
- **HTTP Client (`apps/api/src/lib/bandsintown-client.ts`):**
  - Injectable `BandsintownClient` interface + `fetch`-backed default implementation.
  - `parseBandsintownArtistInput(raw)`:
    - Rejects empty input or control characters.
    - If input parses as `http:`/`https:` URL: allowlists only `bandsintown.com`, `www.bandsintown.com`, `m.bandsintown.com` (rejects other hosts with `ValidationError`); extracts numeric ID from `/a/<digits>` → canonical `id_<digits>` + `https://www.bandsintown.com/a/<digits>`.
    - Accepts `id_<digits>` directly.
    - Otherwise treats trimmed input as artist name (≤ 200 chars, rejecting `/` or `..` path traversal tokens).
  - Outbound fetch strictly builds `new URL(\`/artists/${encodeURIComponent(artistIdentifier)}\`, "https://rest.bandsintown.com")` and `/events`, sets `app_id` (and `date=upcoming`), passes `redirect: "manual"`, `signal: AbortSignal.timeout(10_000)`, enforces 2 MiB body cap, refuses any 3xx response (`redirect_refused`), and maps all failures to `BandsintownClientErrorCode` (`artist_not_found`, `invalid_credentials`, `rate_limited`, `timeout`, `redirect_refused`, `upstream_error`, `invalid_response`).
  - **Upstream event sanitization & failure policy:**
    - Top-level events response MUST be a JSON array; non-array or invalid JSON fails with `invalid_response` (preserving cached shows).
    - Empty array `[]` is a valid "no upcoming shows" response that clears cached rows and succeeds.
    - Each array element is parsed independently: events missing `id`, missing `venue.name`, or having an invalid `localDatetime` (failing `isValidLocalDatetime` calendar round-trip, e.g. `2026-02-30T20:00:00`) are **skipped** (structured warn log `{ creatorId, skippedCount }`, no raw payload). If a non-empty array yields zero valid events (`raw.length > 0 && valid.length === 0`), return `invalid_response` so a breaking upstream schema change never wipes cached shows; partial valid arrays succeed with the valid subset.
    - Deduplicate by `externalId` (first valid entry wins), sort by `localDatetime ASC, externalId ASC`, cap to `BANDSINTOWN_MAX_EVENTS_PER_CREATOR` (200), and truncate text/lineup fields to column caps.
    - URL validation: `artistUrl` and `eventUrl` MUST satisfy `isAllowedBandsintownUrl` (`https:` + `bandsintown.com` / `www.bandsintown.com` / `m.bandsintown.com`, else `null`); `ticketUrl` MUST satisfy `isAllowedHttpUrl` (`https:` or `http:`, else `null`).
- **Service (`apps/api/src/services/bandsintown.ts`) — Atomic Claims & Fencing:**
  - All exported functions carry behavioural JSDoc and return `Result<T, AppError>`.
  - **`getBandsintownConfig(creatorId)`:** Reads config + upcoming count (`localDatetime >= cutoff`), returns sanitized `BandsintownConfigResponse` (never raw/encrypted key).
  - **`upsertBandsintownConfig(creatorId, input, client?)`:**
    - Normalizes `artistIdentifier`; checks unique artist conflict early/via unique constraint → `ConflictError` (409).
    - Resolves effective `app_id`: `input.apiKey` (string) → encrypt & store; `undefined` → preserve existing decrypted key else `config.BANDSINTOWN_APP_ID`; `null` → clear stored key and require `config.BANDSINTOWN_APP_ID`. Returns `ValidationError` if no usable key exists.
    - Fetches artist metadata + upcoming events concurrently (`Promise.all`) via `client`. Maps `artist_not_found`/`invalid_credentials` to `ValidationError` (400), transient upstream errors to `AppError("BANDSINTOWN_UPSTREAM_ERROR", ..., 502)`.
    - In one `db.transaction`: locks existing config row (if any) with `FOR UPDATE`, upserts `creator_bandsintown_configs` incrementing `configVersion`, setting `lastSyncedAt = now`, `lastSyncAttemptAt = now`, `lastSyncStatus = "ok"`, `lastSyncError = null`, and replaces `bandsintown_events` via upsert on `(creatorId, externalId)` + delete-missing (or delete-all when `[]`).
  - **`syncCreatorBandsintown(creatorId, options?: { cooldownMs?: number; client?: BandsintownClient })`:**
    - **Atomic SQL claim:** Executes `UPDATE creator_bandsintown_configs SET last_sync_attempt_at = now WHERE creator_id = $1 AND (last_sync_attempt_at IS NULL OR last_sync_attempt_at <= now - cooldownMs) RETURNING *`.
      - If 0 rows updated: read config row — if missing return `NotFoundError`; else compute remaining cooldown seconds and return `err(new RateLimitError(...))` with `retryAfterSeconds` metadata so the route sets `Retry-After`.
    - Captures `{ artistIdentifier, configVersion, encryptedApiKey }` from the claimed row. Decrypts key (if decryption fails, updates `lastSyncStatus = "error"`, `lastSyncError = FIXED_ERROR_MAP.decrypt_failed` fenced by `configVersion`, preserves cached shows, returns error).
    - Fetches events from Bandsintown outside the DB transaction.
    - **Fenced commit transaction:** Opens `db.transaction`, locks `SELECT ... FROM creator_bandsintown_configs WHERE creator_id = $1 FOR UPDATE`. If row is missing (disconnected mid-sync) or `row.configVersion !== claimed.configVersion` (reconfigured mid-sync), commits a no-op and returns `ConflictError` / stale-sync skip without touching `bandsintown_events` or config! Otherwise:
      - On upstream error: preserves `bandsintown_events` and `lastSyncedAt`, sets `lastSyncStatus = "error"`, `lastSyncError = FIXED_ERROR_MAP[code]`.
      - On success: upserts valid events on `(creatorId, externalId)`, deletes removed `externalId`s for `creatorId`, sets `lastSyncStatus = "ok"`, `lastSyncError = null`, `lastSyncedAt = now`.
  - **`disconnectBandsintown(creatorId)`:** Opens `db.transaction`, locks config row `FOR UPDATE`, deletes `bandsintown_events` and `creator_bandsintown_configs` for `creatorId`.
  - **`listCreatorUpcomingShows(creatorId, limit?)`:** Queries `bandsintown_events` **inner-joined with `creator_bandsintown_configs`** where `creatorId = $1` and `localDatetime >= cutoffDate`, ordered strictly by `localDatetime ASC, externalId ASC`.
  - **`listAllUpcomingBandsintownShows(limit)`:** Queries `bandsintown_events` **inner-joined with `creator_bandsintown_configs` AND active `creator_profiles` (`status = 'active'`)** where `localDatetime >= cutoffDate`, ordered by `startsAt ASC, localDatetime ASC`, limited to `limit`.
  - **`mapShowsToPressLiveDates(shows)`:** Maps each show to `PressLiveDate` (`ticketUrl: show.ticketUrl ?? show.eventUrl ?? null`, `ctaLabel: show.ticketUrl ? "Tickets" : "RSVP"`).
- **Background refresh (`apps/api/src/jobs/handlers/bandsintown-sync.ts` + `apps/api/src/jobs/register-workers.ts`):**
  - Module-level non-reentrancy guard (`refreshInFlight` boolean in `try/finally`).
  - Selects up to 20 active creator IDs whose `lastSyncAttemptAt IS NULL OR lastSyncAttemptAt < now - BANDSINTOWN_SYNC_TTL_MS`, then invokes `syncCreatorBandsintown(creatorId, { cooldownMs: BANDSINTOWN_SYNC_TTL_MS, client })` sequentially for each (so each creator is still atomically claimed in SQL across replicas, and any single error/decrypt failure records `"error"` + updates `lastSyncAttemptAt` for 60m backoff without stopping the batch).
  - Registered on a 15-minute `setInterval` in `register-workers.ts` alongside `handleEventReminderDispatch` and `handlePlayoutQueueCleanup`.

## HTTP Routes & Surface Integration

1. **New `apps/api/src/routes/bandsintown.routes.ts`** (mounted on `/api/creators` in `apps/api/src/app.ts`):
   - `GET /:creatorId/shows` — Public (`optionalAuth`, `findCreatorProfile(identifier, { activeOnly: true })` → 404 if missing/inactive). Returns `BandsintownPublicShowsResponseSchema`.
   - Manage routes use `findCreatorProfile(identifier)` (non-`activeOnly`, matching `press.routes.ts` and `creator-events.routes.ts` so owners/admins can manage inactive creators before launch; resolve handles and UUIDs identically to `profile.id`):
     - `GET /:creatorId/bandsintown` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)`. Sets `Cache-Control: no-store`. Returns `BandsintownConfigResponseSchema`.
     - `PUT /:creatorId/bandsintown` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)` + secondary IP `rateLimiter({ windowMs: 60_000, max: 10 })`.
     - `POST /:creatorId/bandsintown/sync` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)` + secondary IP `rateLimiter({ windowMs: 60_000, max: 5 })`. Sets `Retry-After` header when DB cooldown returns 429.
     - `DELETE /:creatorId/bandsintown` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)`. Returns 204.
2. **Press route (`apps/api/src/routes/press.routes.ts`):**
   - `GET /:creatorId/press` (already gated on active creator + `content.enabled === true`) fetches `listCreatorUpcomingShows(profile.id)` concurrently with content resolution, attaches `liveDates: mapShowsToPressLiveDates(shows)`, and populates `content.liveDatesUrl` with `artistUrl` when `content.liveDatesUrl` is unset. Intentional boundary: `press-pdf.ts` continues reading `content.liveDatesUrl` directly because PDF typesetting is out of scope per `## Boundaries`.
3. **Landing upcoming events (`apps/api/src/routes/upcoming-events.routes.ts`):**
   - `GET /api/events/upcoming` fetches public `calendar_events` and `listAllUpcomingBandsintownShows(limit)` concurrently via `Promise.all`, tags calendar events with `source: "calendar"`, merges and sorts by `startAt ASC`, and slices to `limit`.
   - `POST /api/events/upcoming/:eventId/remind` remains strictly for `calendar_events` (404 for Bandsintown IDs).

## Web UI Integration (`apps/web/src/`)

Operator ratified Option A across Press, Creator profile, Landing, and Manage Calendar (`Acceptance` A3–A6). All CSS uses semantic tokens (`color-leaks.test.ts` clean); forms validate with `zod/mini`.

1. **Press page (`apps/web/src/routes/creators/$creatorId/press.tsx`, `components/press/press-sections.tsx`, `components/press/press-types.ts`):**
   - Re-export/import `PressLiveDate` from `@snc/shared`; add `readonly liveDates?: readonly PressLiveDate[]` to `DeliveredPressPagePayload`.
   - Pass `liveDates={payload.liveDates}` to `PressTemplateA` and `PressTemplateB`.
   - In `LiveDatesSection`: render `<a href={date.ticketUrl} target="_blank" rel="noopener noreferrer">{date.ctaLabel ?? "Tickets"} ↗</a>` only when `date.ticketUrl !== null`.
2. **Creator public profile (`apps/web/src/routes/creators/$creatorId/index.tsx` + new `apps/web/src/components/creators/creator-shows-section.tsx` & `.module.css`):**
   - Route `loader` fetches `/api/creators/${creatorId}/shows` concurrently via `Promise.all`, catching errors to degrade cleanly to `{ shows: [], artistUrl: null, lastSyncedAt: null }` without affecting profile rendering or `head()`.
   - Renders `CreatorShowsSection` (`<h2>Upcoming Shows</h2>`, matching `<h2>Content</h2>` and `<h2>Merch</h2>`) between Content and Social Links only when `shows.length > 0`, displaying venue-local date, title/venue, city/region, safe ticket/RSVP link (`aria-label` noting `(opens in new tab)` where appropriate), and `"More on Bandsintown ↗"` attribution when `artistUrl` is present.
3. **Landing "Coming Up" (`apps/web/src/components/landing/event-card.tsx` & `.module.css`):**
   - When `event.localDatetime` is present, render month/day from `extractLocalDateParts(event.localDatetime)` (zero UTC/browser timezone drift), falling back to `new Date(event.startAt)` for calendar events.
   - When `event.source === "bandsintown"`: render an accessible external action anchor (`<a className={styles.actionLink} href={actionUrl} target="_blank" rel="noopener noreferrer" aria-label={\`${cta} for ${event.title} (opens in new tab)\`}>` with `ExternalLink` icon) when `event.ticketUrl || event.externalUrl` is set, instead of the calendar reminder bell button (and omit the control if neither URL exists).
4. **Creator manage console (`apps/web/src/routes/creators/$creatorId/manage/calendar.tsx` + new `apps/web/src/components/calendar/bandsintown-settings-panel.tsx` & `.module.css` + `apps/web/src/lib/bandsintown.ts`):**
   - Second `<section className={sectionStyles.section}>` below Calendar with `<h2>Bandsintown Shows</h2>` (preserving `<h1>Calendar</h1>` as the route's sole `h1`).
   - Supports connecting/updating artist identifier + password-masked API key (helper text pointing to *Bandsintown for Artists → Settings → General → Get API Key*, indicating saved-key and platform-fallback status, optional "Clear saved API key" when fallback exists), "Sync now" button (gracefully handling 429 cooldown with `Retry-After` feedback since save also triggers an immediate sync), disconnect button, last synced timestamp, upcoming show count, and `role="status"` / `role="alert"` feedback.

## Decomposition & Implementation Sequence

Single cohesive feature slice (no child items):
1. Shared schemas & pure local-date/cutoff/city helpers (`packages/shared/src/bandsintown.ts`, `press.ts`, `calendar.ts`, `index.ts`).
2. Env config + logger redaction + Drizzle schema + generated migration (`db:generate` + `db:migrate`).
3. Crypto helper, SSRF-safe HTTP client, fenced service, non-reentrant background refresh handler, routes, Press & Landing integrations.
4. Web API helper + Press/Creator/Landing/Manage Calendar UI wiring.
5. Unit tests (shared, API, web) + real-Postgres integration & concurrency tests + standing docs + NextUp checks (`tests`, `platform-lint`, `migrations`, `doc-links`, `integration`).

## Verification Strategy

- **A1 (Config, authz, crypto & redaction):**
  - Unit tests (`bandsintown-crypto.test.ts`): round-trip encrypt/decrypt, wrong-`creatorId` AAD rejection, explicit `BANDSINTOWN_ENCRYPTION_KEY` precedence + `BANDSINTOWN_KEY_CONFIGURATION` error naming, HKDF fallback from `SIMULCAST_ENCRYPTION_KEY` and `BETTER_AUTH_SECRET`, malformed key rejection.
  - Unit test (log/secret redaction): provoke a `fetch` rejection whose message contains `?app_id=secret-test-key`, capture Pino logs via `createRootLogger(cfg, captureStream)`, and assert `secret-test-key` never appears in the returned error, captured logs, or `lastSyncError`.
  - Integration tests (`apps/api/tests/integration/bandsintown.test.ts`, real Postgres + mocked `BandsintownClient`): full 401/403/404 matrix across all 5 routes (unauthenticated → 401; non-member & `viewer` → 403; missing creator → 404; `editor`/`owner`/`admin` → 200/204); handle vs UUID `:creatorId` resolution across all 5 routes; inactive creator manageable on manage routes yet 404 on public `/shows`; `Cache-Control: no-store` on `GET /bandsintown`; `app_id` never appears in any HTTP response; `apiKey` omission preserves existing encrypted key; `apiKey: null` rejected without `BANDSINTOWN_APP_ID` and accepted with it; duplicate `artistIdentifier` across two creators returns 409 `ConflictError`.
- **A2 (Client, SSRF, malformed/duplicate policy, caching & concurrency races):**
  - Unit tests (`bandsintown-client.test.ts` + shared date helpers): URL/ID/name parsing, non-Bandsintown URL & path-traversal rejection, `https://rest.bandsintown.com` origin pin, 3xx `redirect: "manual"` refusal, `artistUrl`/`eventUrl` strict `bandsintown.com` host allowlist, `ticketUrl` `javascript:`/`data:` stripping, `isValidLocalDatetime` calendar round-trip (`2026-02-30` rejected), partial malformed-event skip vs all-malformed `invalid_response`, empty `[]` clearing cache, duplicate `externalId` dedupe, 200-event cap & field truncation, `utcMinus12HoursDate` boundary test (showing UTC-12 retention and UTC+14 over-retention boundary).
  - Real-Postgres integration tests:
    - Save validates & populates `bandsintown_events`; repeat sync upserts unchanged rows (preserving `id`) and deletes removed shows; transaction rolls back cleanly on mid-replace failure; disconnect clears config + events and public `/shows` returns empty.
    - Manual sync within 60s returns 429 `RateLimitError` with `Retry-After` header.
    - Upstream failure preserves existing cached rows and `lastSyncedAt` while recording fixed `lastSyncError` and advancing `lastSyncAttemptAt`.
    - **Rendezvous concurrency tests (barrier promises, zero sleeps):** (1) two concurrent manual syncs → one wins SQL claim, second gets 429; (2) disconnect during in-flight sync → sync finishes upstream after disconnect, zero ghost events resurrected; (3) PUT changing `artistIdentifier`/`configVersion` during in-flight sync → stale sync aborts cleanly without overwriting new artist's cache.
    - `handleBandsintownRefresh`: skips fresh creators, refreshes stale ones, handles per-creator decrypt/upstream errors without halting batch, non-reentrant under concurrent invocation.
- **A3 (Press page):**
  - Integration test: `GET /api/creators/:creatorId/press` returns formatted `liveDates` without UTC day-shift (e.g. `2026-08-15T22:00:00` → `Aug 15, 2026`), supplies `liveDatesUrl` fallback from `artistUrl` when unset, and still returns 404 when press `enabled` is false.
  - Web unit test: `LiveDatesSection` renders populated dates with `ctaLabel` and omits anchor when `ticketUrl === null`.
- **A4 (Creator profile):**
  - Integration test: `GET /api/creators/:creatorId/shows` returns ordered upcoming shows for active creator, empty array when unconnected, 404 for inactive/missing creator.
  - Web unit tests: `CreatorShowsSection` renders shows + `"More on Bandsintown ↗"` attribution and returns `null` when empty; creator profile loader tolerates `/shows` fetch failure without breaking profile render or `head()`.
- **A5 (Landing "Coming Up"):**
  - Shared unit test: `UpcomingEventSchema` stays backwards-compatible with existing calendar fixtures lacking new optional fields.
  - Integration test: `GET /api/events/upcoming` merges `calendar_events` and active creators' `bandsintown_events` chronologically up to `limit` (testing cross-source ordering tolerance), excludes inactive creators' shows; `POST /api/events/upcoming/:bandsintownEventId/remind` returns 404.
  - Web unit test: `EventCard` renders venue-local month/day from `localDatetime` without timezone shift, renders accessible external action anchor (`(opens in new tab)`) for `source: "bandsintown"` (no reminder bell), and preserves reminder toggle for `source: "calendar"`.
- **A6 (Manage UI, accessibility, CSS tokens & checks):**
  - Web unit test: `BandsintownSettingsPanel` renders `<h2>` heading, accessible labels, status/cooldown handling, validates input via `zod/mini`, saves/syncs/disconnects via mocked client, never displays raw key.
  - Checks: `nextup check 98jhcbsv` (`tests` including `color-leaks.test.ts` + `typecheck`, `platform-lint`, `migrations`, `doc-links`, `integration`). Visual check of rendered public surfaces via `screen-audit` / screenshot verification where the live dev server is running before closure.

## Outcome & Constraints

Treat Bandsintown as the read-only source of truth for live show dates across three S/NC public surfaces — **Press page (`LiveDatesSection`)**, **Creator public profile (`/creators/$creatorId`)**, and **Landing "Coming Up" (`/api/events/upcoming` + `EventCard`)** — backed by per-creator configuration in Postgres, AES-256-GCM encrypted per-artist API keys (with optional platform `BANDSINTOWN_APP_ID` fallback), and server-side cached show rows.

Hard constraints:
- **Zero upstream fetches on visitor reads:** Public endpoints (`GET /api/creators/:creatorId/press`, `GET /api/creators/:creatorId/shows`, `GET /api/events/upcoming`) read exclusively from Postgres.
- **No UTC day-shift bugs:** Bandsintown returns venue-local `datetime` (`YYYY-MM-DDTHH:MM:SS`, no UTC offset). Display dates derive from the stored venue-local string; coarse UTC sorting uses a 14-hour lookback grace window so evening shows in western timezones are never prematurely dropped.
- **Strict secret & SSRF hygiene:** `app_id` never appears in API responses, structured logs, or persisted `lastSyncError` strings. Outbound fetches pin origin to `https://rest.bandsintown.com` with `redirect: "manual"` (refusing 3xx so `app_id` is never leaked cross-origin).

## Alternatives Considered

1. **API credential model:**
   - *Platform-only `BANDSINTOWN_APP_ID`:* Blocked on Bandsintown's manual partner-key review queue; delays launch.
   - *Per-creator encrypted key + optional `BANDSINTOWN_APP_ID` fallback (Chosen):* Artists self-serve an API key immediately in *Bandsintown for Artists → Settings → General → Get API Key*, and S/NC can later set `BANDSINTOWN_APP_ID` as a zero-config fallback without schema changes.
2. **At-rest key derivation:**
   - *New mandatory `BANDSINTOWN_ENCRYPTION_KEY` in production:* Would break existing production deploys before any creator connects Bandsintown.
   - *Optional `BANDSINTOWN_ENCRYPTION_KEY` with HKDF-SHA256 fallback from `SIMULCAST_ENCRYPTION_KEY` (mandatory in prod) / `BETTER_AUTH_SECRET` (dev/test only) (Chosen):* Preserves production fail-closed key separation (distinct HKDF salt + info) while keeping deploys backwards-compatible.
3. **Storage & schema home:**
   - *Import Bandsintown shows into `calendar_events`:* Pollutes internal studio/creator scheduling, breaks `createdBy NOT NULL` / reminder FK semantics, and conflates mutable internal events with external read-only cache rows.
   - *Dedicated `apps/api/src/db/schema/bandsintown.schema.ts` with `creator_bandsintown_configs` + `bandsintown_events` (Chosen):* Clean "one domain, one file" boundary, atomic per-creator cache replacement, and clean separation of external read-only rows from remindable `calendar_events`.
4. **Refresh mechanism:**
   - *Stale-while-revalidate triggered on visitor page loads:* Unpredictable burst risk and unauthenticated visitor traffic can trigger upstream requests.
   - *Validate-and-sync on save + rate-limited manual sync + periodic background refresh handler in `register-workers.ts` (Chosen):* Bounded, predictable upstream call volume; aligns with existing `handleEventReminderDispatch` / `handlePlayoutQueueCleanup` periodic handlers.

## Data Model & Schema (`apps/api/src/db/schema/bandsintown.schema.ts`)

Generated via `bun run --filter @snc/api db:generate` (never hand-written SQL).

1. **`creator_bandsintown_configs`**
   - `creatorId`: `text("creator_id").primaryKey().references(() => creatorProfiles.id, { onDelete: "cascade" })`
   - `artistIdentifier`: `text("artist_identifier").notNull()` — canonical API segment (`id_<numeric>` or trimmed artist name)
   - `artistDisplayName`: `text("artist_display_name")` — canonical artist name returned by Bandsintown
   - `artistUrl`: `text("artist_url")` — validated `http:`/`https:` Bandsintown artist profile URL (used for attribution)
   - `encryptedApiKey`: `text("encrypted_api_key")` — nullable AES-256-GCM envelope `enc:v1:<iv>:<tag>:<ct>`; `null` when relying on `BANDSINTOWN_APP_ID`
   - `lastSyncedAt`: `timestamp("last_synced_at", { withTimezone: true })` — timestamp of last **successful** sync (preserved across failed retries)
   - `lastSyncAttemptAt`: `timestamp("last_sync_attempt_at", { withTimezone: true })` — timestamp of last sync attempt (success or failure); governs both manual 60s cooldown and background 60m TTL so failing credentials do not hammer Bandsintown
   - `lastSyncStatus`: `text("last_sync_status").notNull().default("pending")` — `"ok" | "error" | "pending"`
   - `lastSyncError`: `text("last_sync_error")` — sanitized, secret-free error summary (`null` on success)
   - `createdAt`, `updatedAt`: `timestamp(..., { withTimezone: true }).notNull().defaultNow()`

2. **`bandsintown_events`**
   - `id`: `text("id").primaryKey()` — UUID (`crypto.randomUUID()`)
   - `creatorId`: `text("creator_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" })`
   - `externalId`: `text("external_id").notNull()` — Bandsintown event ID
   - `title`: `text("title").notNull()` — Bandsintown `title` if non-empty, else fallback `${venueName}`
   - `description`: `text("description").notNull().default("")`
   - `localDatetime`: `text("local_datetime").notNull()` — venue-local ISO-like timestamp `YYYY-MM-DDTHH:MM:SS`
   - `startsAt`: `timestamp("starts_at", { withTimezone: true }).notNull()` — UTC timestamp parsed from `localDatetime + "Z"` for SQL ordering and coarse future filtering
   - `venueName`: `text("venue_name").notNull()`
   - `venueCity`: `text("venue_city").notNull().default("")`
   - `venueRegion`: `text("venue_region").notNull().default("")`
   - `venueCountry`: `text("venue_country").notNull().default("")`
   - `venueType`: `text("venue_type").notNull().default("Venue")`
   - `eventUrl`: `text("event_url")` — validated `http:`/`https:` Bandsintown event URL
   - `ticketUrl`: `text("ticket_url")` — validated `http:`/`https:` primary ticket/offer URL (prefers available `Tickets` offer, then any available offer, then first offer; nullable)
   - `offerStatus`: `text("offer_status")` — e.g. `"available"`, `"sold out"`, or `null`
   - `lineup`: `jsonb("lineup").$type<string[]>().notNull().default([])`
   - `fetchedAt`: `timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow()`
   - Indexes:
     - `uniqueIndex("bandsintown_events_creator_external_idx").on(table.creatorId, table.externalId)`
     - `index("bandsintown_events_creator_starts_idx").on(table.creatorId, table.startsAt)`
     - `index("bandsintown_events_starts_idx").on(table.startsAt)`

## Shared Contracts (`packages/shared/src/`)

- **New `packages/shared/src/bandsintown.ts`** (re-exported from `packages/shared/src/index.ts`):
  - Constants: `BANDSINTOWN_SYNC_STATUSES = ["ok", "error", "pending"] as const`, `BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS = 60_000`, `BANDSINTOWN_SYNC_TTL_MS = 60 * 60 * 1000`.
  - `BandsintownShowSchema`, `BandsintownPublicShowsResponseSchema` (`{ shows, artistUrl, lastSyncedAt }`), `BandsintownConfigResponseSchema` (`{ connected, artistIdentifier, artistDisplayName, artistUrl, apiKeyConfigured, platformFallbackAvailable, lastSyncedAt, lastSyncStatus, lastSyncError, upcomingCount }`), `UpsertBandsintownConfigSchema` (`{ artistIdentifier: z.string().trim().min(1).max(300), apiKey: z.string().trim().min(1).max(512).nullable().optional() }`).
  - `PressLiveDateSchema`: `{ id, dateTime, dateLabel, venue, city, ticketUrl, ctaLabel? }` — single source of truth imported by `apps/web/src/components/press/press-types.ts` (replacing its hand-written interface).
  - Pure date/location helpers: `extractLocalDateParts(localDatetime)` (parses `YYYY-MM-DD` directly without `Date` timezone conversion), `formatBandsintownDateLabel(localDatetime)` (e.g. `"May 14, 2026"`), `formatBandsintownCity(city, region, country)`.
- **`packages/shared/src/press.ts`:** Add optional `liveDates: z.array(PressLiveDateSchema).optional()` to `PressPagePayloadSchema` (backwards-compatible with existing fixtures).
- **`packages/shared/src/calendar.ts`:** Add backwards-compatible optional fields to `UpcomingEventSchema`:
  - `source: z.enum(["calendar", "bandsintown"]).optional()`
  - `localDatetime: z.string().nullable().optional()`
  - `ticketUrl: z.string().nullable().optional()`
  - `externalUrl: z.string().nullable().optional()`

## Encryption, Client & Service Architecture (`apps/api/src/`)

- **Env (`apps/api/src/config.ts`, `.env.example`, `.forgejo/workflows/deploy-{demo,prod}.yml`):**
  - Add optional `BANDSINTOWN_APP_ID: z.string().min(1).optional()` and optional `BANDSINTOWN_ENCRYPTION_KEY` (validated via `decodeSimulcastEncryptionKey` for exact 32-byte hex/base64/base64url).
  - Wire optional `BANDSINTOWN_APP_ID` pass-through in deploy workflows and document in `.env.example` / standing docs.
- **Crypto (`apps/api/src/lib/bandsintown-crypto.ts`):**
  - Reuses the AES-256-GCM envelope format (`enc:v1:<iv>:<tag>:<ct>`) with AAD `creator_bandsintown_configs:api_key:v1:${creatorId}`.
  - Key resolution: `BANDSINTOWN_ENCRYPTION_KEY` if set; else HKDF-SHA256 (`salt: "snc:bandsintown-api-key:salt:v1"`, `info: "snc:bandsintown-api-key:v1"`) from `SIMULCAST_ENCRYPTION_KEY` (required in production by `config.ts`) or `BETTER_AUTH_SECRET` (non-production only).
  - Never falls back to plaintext; decryption errors throw a typed `AppError` (never raw crypto error with key material).
- **HTTP Client (`apps/api/src/lib/bandsintown-client.ts`):**
  - Exported injectable `BandsintownClient` interface (Ports & Adapters, testable with zero real network calls) plus default `fetch`-backed implementation.
  - `parseBandsintownArtistInput(raw: string)`:
    - Rejects empty input or control chars.
    - If input parses as an `http:`/`https:` URL: allowlist hostnames `bandsintown.com`, `www.bandsintown.com`, `m.bandsintown.com` only (reject other URLs with `ValidationError`); extract numeric artist ID from `/a/<digits>` path (e.g. `https://www.bandsintown.com/a/15532000-animal-future` → `id_15532000`, `artistUrl: "https://www.bandsintown.com/a/15532000"`).
    - Accepts `id_<digits>` directly.
    - Otherwise treats trimmed input as artist name (rejecting `/` or `..` path traversal tokens or leading/trailing dots that alter path segments, max 200 chars).
  - Outbound fetch strictly builds `new URL(\`/artists/${encodeURIComponent(artistIdentifier)}\`, "https://rest.bandsintown.com")` and `/events`, sets `app_id` (and `date=upcoming`), sets `redirect: "manual"`, `signal: AbortSignal.timeout(10_000)`, enforces 2 MiB response cap, treats any 3xx redirect as an upstream error (preventing `app_id` cross-origin leakage), validates JSON with Zod, and strips/sanitizes all external URLs through `sanitizeHttpUrl` (`http:`/`https:` only).
  - Returns typed `Result<..., BandsintownClientError>` with safe error codes (`artist_not_found`, `invalid_credentials`, `rate_limited`, `timeout`, `upstream_error`, `invalid_response`) whose messages never include the request URL or `app_id`.
- **Service (`apps/api/src/services/bandsintown.ts`):**
  - All exported functions carry behavioural JSDoc and return `Result<T, AppError>`.
  - `getBandsintownConfig(creatorId)` — reads config + upcoming show count, returns sanitized `BandsintownConfigResponse`.
  - `upsertBandsintownConfig(creatorId, input, client?)`:
    - Normalizes `artistIdentifier`.
    - Resolves effective `app_id`: `input.apiKey` (string) → use & encrypt; `input.apiKey === undefined` → preserve existing encrypted key if present, else `config.BANDSINTOWN_APP_ID`; `input.apiKey === null` → clear per-artist key and require `config.BANDSINTOWN_APP_ID`. If no usable key exists, returns `err(new ValidationError(...))`.
    - Validates artist + fetches upcoming events concurrently (`Promise.all`) via `client`. Maps `artist_not_found` / `invalid_credentials` to `ValidationError` (400); transient upstream issues to `AppError("BANDSINTOWN_UPSTREAM_ERROR", ..., 502)`.
    - In one `db.transaction`: upserts `creator_bandsintown_configs` and replaces `bandsintown_events` for `creatorId` (`delete` + `insert`).
  - `syncCreatorBandsintown(creatorId, options?: { force?: boolean; client?: BandsintownClient })`:
    - Guards concurrent syncs per `creatorId` via module-scoped in-flight `Map<string, Promise<...>>`.
    - When `force` is false (manual sync), enforces 60s cooldown against `lastSyncAttemptAt` (returns `err(new RateLimitError(...))`).
    - On upstream failure: preserves existing `bandsintown_events`, updates `lastSyncStatus = "error"`, `lastSyncError` (sanitized), and `lastSyncAttemptAt = now` (preserving `lastSyncedAt`).
    - On success: atomically replaces `bandsintown_events` for `creatorId` and sets `lastSyncStatus = "ok"`, `lastSyncError = null`, `lastSyncedAt = now`, `lastSyncAttemptAt = now`.
  - `disconnectBandsintown(creatorId)` — deletes config and cached events in one transaction.
  - `listCreatorUpcomingShows(creatorId, limit?)` — reads upcoming cached `bandsintown_events` (`startsAt >= now - 14h`, further filtered so `localDatetime.slice(0, 10) >= todayUtcMinus14h` / ordered by `localDatetime ASC`) plus `artistUrl` and `lastSyncedAt` in a single concurrent pair (`Promise.all`).
  - `listAllUpcomingBandsintownShows(limit)` — joins `bandsintown_events` with active `creator_profiles` (`status = 'active'`), ordered by `startsAt ASC`, returning bounded `UpcomingEvent`-compatible rows for `/api/events/upcoming`.
  - `mapShowsToPressLiveDates(shows, fallbackArtistUrl)` — deterministic mapping into `PressLiveDate[]`.
- **Background refresh (`apps/api/src/jobs/handlers/bandsintown-sync.ts` + `apps/api/src/jobs/register-workers.ts`):**
  - `handleBandsintownRefresh(client?)` selects up to 20 connected active creators whose `lastSyncAttemptAt IS NULL OR lastSyncAttemptAt < now - BANDSINTOWN_SYNC_TTL_MS`, syncs them sequentially (catching per-creator errors so one bad config never stops the batch), and logs only counts/creatorIds (zero credentials).
  - Registered in `register-workers.ts` on a 15-minute `setInterval` (matching `handleEventReminderDispatch` and `handlePlayoutQueueCleanup`), skipped cleanly if no creators are stale.

## HTTP Routes & Surface Integration

1. **New `apps/api/src/routes/bandsintown.routes.ts`** (mounted on `/api/creators` in `apps/api/src/app.ts`):
   - `GET /:creatorId/shows` — Public (`optionalAuth`, `findCreatorProfile(id, { activeOnly: true })`). Returns `BandsintownPublicShowsResponseSchema`.
   - `GET /:creatorId/bandsintown` — `requireAuth` + `requireCreatorPermission(user.id, profile.id, "manageScheduling", roles)`. Returns `BandsintownConfigResponseSchema`.
   - `PUT /:creatorId/bandsintown` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)` + `rateLimiter({ windowMs: 60_000, max: 10 })`. Validates & saves config + initial sync.
   - `POST /:creatorId/bandsintown/sync` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)` + `rateLimiter({ windowMs: 60_000, max: 5 })`. Triggers manual sync.
   - `DELETE /:creatorId/bandsintown` — `requireAuth` + `requireCreatorPermission(..., "manageScheduling", roles)`. Disconnects & clears cached shows.
   - All handlers use `describeRoute` + shared `validator` from `apps/api/src/lib/validator.ts` and delegate to `services/bandsintown.ts`.
2. **Press route (`apps/api/src/routes/press.routes.ts`):**
   - `GET /:creatorId/press` reads cached shows via `listCreatorUpcomingShows(profile.id)` and includes `liveDates: mapShowsToPressLiveDates(...)` on the response. If `content.liveDatesUrl` is null and `artistUrl` is present on the Bandsintown config, supplies `liveDatesUrl: artistUrl` on the delivered content.
3. **Landing upcoming events (`apps/api/src/routes/upcoming-events.routes.ts`):**
   - `GET /api/events/upcoming` fetches `calendar_events` and `listAllUpcomingBandsintownShows(limit)` concurrently via `Promise.all`, tags calendar items with `source: "calendar"`, merges and sorts by `startAt ASC`, and slices to `limit`.
   - `POST /api/events/upcoming/:eventId/remind` remains strictly for `calendar_events` (returns 404 for unknown/external IDs).

## Web UI Integration (`apps/web/src/`)

All new UI uses existing layout/section patterns (no new navigation paradigm or bespoke design system); all CSS uses semantic tokens passing `color-leaks.test.ts`; client form validation uses `zod/mini`.

1. **Press page (`apps/web/src/routes/creators/$creatorId/press.tsx`, `components/press/press-sections.tsx`, `components/press/press-types.ts`):**
   - Import `PressLiveDate` from `@snc/shared`; add `readonly liveDates?: readonly PressLiveDate[]` to `DeliveredPressPagePayload`.
   - Pass `liveDates={payload.liveDates}` to `PressTemplateA` and `PressTemplateB`.
   - In `LiveDatesSection`: render the ticket link only when `date.ticketUrl` is non-empty, using `${date.ctaLabel ?? "Tickets"} ↗`.
2. **Creator public profile (`apps/web/src/routes/creators/$creatorId/index.tsx` + new `apps/web/src/components/creators/creator-shows-section.tsx` & `.module.css`):**
   - Route `loader` fetches `/api/creators/${creatorId}/shows` concurrently via `Promise.all` (gracefully degrading to empty shows on fetch failure so the profile never fails to load).
   - Renders `CreatorShowsSection` (between Content and Social Links, matching `sectionStyles.section` + `sectionStyles.sectionHeading` `<h2>Upcoming Shows</h2>`) only when `shows.length > 0`, displaying venue-local date badge/label, title/venue, city/region, safe ticket/RSVP link (`target="_blank" rel="noopener noreferrer"`), and `"More on Bandsintown ↗"` attribution when `artistUrl` is present.
3. **Landing "Coming Up" (`apps/web/src/components/landing/event-card.tsx` & `.module.css`):**
   - Extract month/day from `event.localDatetime` via `extractLocalDateParts` when present (avoiding timezone shift), falling back to `new Date(event.startAt)` for calendar events.
   - When `event.source === "bandsintown"`: if `event.ticketUrl || event.externalUrl` is present, render an accessible external action anchor (`<a className={styles.actionLink} href={actionUrl} target="_blank" rel="noopener noreferrer" aria-label={...}>`) with `ExternalLink` icon in the right-hand 36×36 slot instead of the calendar reminder `<button>` (and omit the button entirely if neither URL is present).
4. **Creator manage console (`apps/web/src/routes/creators/$creatorId/manage/calendar.tsx` + new `apps/web/src/components/calendar/bandsintown-settings-panel.tsx` & `.module.css` + `apps/web/src/lib/bandsintown.ts`):**
   - Add `<BandsintownSettingsPanel creatorId={creator.id} />` as a second `<section className={sectionStyles.section}>` below the calendar section on `/creators/$creatorId/manage/calendar`.
   - Supports connecting/updating artist identifier + optional password-masked API key (with clear helper text referencing *Bandsintown for Artists → Settings → General → Get API Key* and indicating saved key / platform fallback status), manual "Sync now", disconnect, and accessible status/error feedback (`role="status"` / `role="alert"`).
   - Add a `bandsintown-settings-panel` client API helper in `apps/web/src/lib/bandsintown.ts`.

## Decomposition & Implementation Sequence

Single cohesive feature slice (no child items needed):
1. Shared schemas & pure local-date/city formatters (`packages/shared/src/bandsintown.ts`, `press.ts`, `calendar.ts`, `index.ts`).
2. Env config (`apps/api/src/config.ts`, `.env.example`, deploy workflows) + Drizzle schema (`apps/api/src/db/schema/bandsintown.schema.ts`) + generated migration (`db:generate` + `db:migrate`).
3. Crypto helper (`bandsintown-crypto.ts`), HTTP client (`bandsintown-client.ts`), service (`services/bandsintown.ts`), periodic refresh handler (`jobs/handlers/bandsintown-sync.ts` + `register-workers.ts`), routes (`routes/bandsintown.routes.ts`, `app.ts`, `press.routes.ts`, `upcoming-events.routes.ts`).
4. Web client + components (`lib/bandsintown.ts`, Press page wiring, `CreatorShowsSection` + creator profile loader, `EventCard` external link + local date, `BandsintownSettingsPanel` + `manage/calendar.tsx`).
5. Unit tests (shared, API, web) + real-Postgres API integration tests + standing docs (`docs/` / `README.md` if env vars are documented there) + full NextUp checks.

## Verification Strategy

- **A1 (Config, authz & encryption):**
  - Unit tests (`apps/api/tests/unit/lib/bandsintown-crypto.test.ts`): round-trip encrypt/decrypt, wrong-`creatorId` AAD rejection, HKDF fallback from `SIMULCAST_ENCRYPTION_KEY` and `BETTER_AUTH_SECRET`, explicit `BANDSINTOWN_ENCRYPTION_KEY` precedence, malformed key rejection.
  - Integration tests (`apps/api/tests/integration/bandsintown.test.ts`, real Postgres + mocked outbound `fetch`): unauthenticated caller gets 401; non-member and `viewer` role get 403; `editor`, `owner`, and platform `admin` succeed; API response never contains plaintext or ciphertext key; `apiKey` omission preserves stored key; `apiKey: null` rejected when `BANDSINTOWN_APP_ID` is unset and accepted when set.
- **A2 (Client, SSRF, caching & sync):**
  - Unit tests (`apps/api/tests/unit/lib/bandsintown-client.test.ts`): URL/ID/name parsing, non-Bandsintown URL rejection, path traversal rejection, pinned origin `https://rest.bandsintown.com`, 3xx redirect refusal (`redirect: "manual"`), `javascript:`/`data:` offer/event URL stripping, timeout & HTTP 401/403/404/429/500 classification with zero `app_id` leakage in errors/logs.
  - Integration tests: save validates & populates `bandsintown_events`; second sync removes deleted/past shows atomically; manual sync within 60s returns 429 (`RateLimitError`); upstream failure preserves existing cached rows and writes sanitized `lastSyncError` without overwriting `lastSyncedAt`; `handleBandsintownRefresh` skips fresh creators and refreshes stale ones.
- **A3 (Press page):**
  - Integration test: `GET /api/creators/:creatorId/press` returns formatted `liveDates` without UTC day-shift (e.g. `2026-08-15T22:00:00` stays `Aug 15, 2026`) and falls back `liveDatesUrl` to `artistUrl` when unset.
  - Web unit test: `LiveDatesSection` renders populated dates and omits `Tickets ↗` when `ticketUrl` is blank.
- **A4 (Creator profile):**
  - Integration test: `GET /api/creators/:creatorId/shows` returns cached shows for active creator, empty array when unconnected, 404 for inactive/missing creator.
  - Web unit test: `CreatorShowsSection` renders shows + `"More on Bandsintown ↗"` attribution and returns `null` when empty.
- **A5 (Landing "Coming Up"):**
  - Integration test: `GET /api/events/upcoming` merges `calendar_events` and active creators' `bandsintown_events` chronologically up to `limit`, excluding inactive creators' shows; `POST /api/events/upcoming/:bandsintownEventId/remind` returns 404.
  - Web unit test: `EventCard` renders venue-local month/day without timezone shift and renders the external ticket/show link (no reminder bell) for `source: "bandsintown"`, while preserving reminder toggle for `source: "calendar"`.
- **A6 (Manage UI, CSS tokens, checks):**
  - Web unit test: `BandsintownSettingsPanel` renders status, validates input, saves/syncs/disconnects via mocked client, never displays raw saved key.
  - Full checks: `nextup check 98jhcbsv` (`tests` including `color-leaks.test.ts` + `typecheck`, `platform-lint`, `migrations`, `doc-links`, `integration`).
