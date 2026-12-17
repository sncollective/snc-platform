# Bandsintown Shows

Bands manage their live dates in Bandsintown for Artists, which also feeds Spotify. The
platform treats Bandsintown as the read-only source of truth for a creator's upcoming shows
and pulls them into its own cache, so nobody re-enters a show and no visitor page view ever
reaches Bandsintown. This is the rejected alternative to importing shows into
`calendar_events`: internal studio and creator scheduling stays remindable and editable,
while the external read-only cache lives in its own tables. See [calendar.md](calendar.md)
for the events the platform owns itself and [creators.md](creators.md) for the creator model.

## How it works

- **Connection.** A creator manager (`manageScheduling`: owners and editors, or a platform
  admin) saves an artist identifier and an optional per-artist API key under
  `/creators/$creatorId/manage/calendar`. Saving validates the artist against Bandsintown,
  canonicalizes the identifier to Bandsintown's numeric `id_<n>` (the lowercased name only when
  Bandsintown returns no numeric id), and syncs the upcoming shows in the same transaction.
- **Credential.** A per-artist API key is used when one is stored; otherwise the platform
  `BANDSINTOWN_APP_ID` is the fallback. Stored keys are AES-256-GCM encrypted with
  creator-bound AAD; the API never returns a key and only reports `apiKeyConfigured`.
- **Sync.** A sync replaces the creator's cached shows with what Bandsintown lists now.
  Unchanged shows keep their row id through the upsert on `(creator_id, external_id)`; shows
  Bandsintown no longer lists are deleted. An empty list is a valid answer that clears the cache.
- **Reads.** The press page, the creator's public profile and the landing "Coming Up" list read
  only the cache. No public endpoint makes an upstream request.

### Dates are venue-local

Bandsintown reports `datetime` as a venue-local `YYYY-MM-DDTHH:MM:SS` with no offset. That
value is stored verbatim in `local_datetime` and is the only thing display code may format
(`extractLocalDateParts`, `formatBandsintownDateLabel` in `@snc/shared`), so a show reads as
the date on its ticket in every browser timezone. `starts_at` is the same local time read as
if it were UTC and exists only as a coarse chronological sort key beside `calendar_events`;
it can sit up to ±14h from the true instant.

A show counts as upcoming while its `local_datetime` date is on or after the UTC calendar
date of `now - 12h` (UTC-12, the westernmost timezone). Nothing disappears before it plays;
shows in eastern time zones stay listed for up to about 26 hours after their local midnight.

### Concurrency

Manual syncs, the background refresh, saves and disconnects are lined up in PostgreSQL, not in
process memory:

- A sync first claims the work with one conditional `UPDATE` on `last_sync_attempt_at` (the
  manual cooldown is 60s, the background TTL 60 minutes). Of two concurrent syncs only the one
  that moves the timestamp proceeds; the other is refused with a 429 and `Retry-After`.
- The upstream request runs outside any transaction. Its result is committed only if the config
  row still exists and still carries the `config_version` the sync claimed. A save bumps that
  version, a disconnect removes the row: either one makes the stale sync a 409 no-op that writes
  nothing.
- An upstream failure keeps the cached shows and `last_synced_at`, records a fixed
  `last_sync_error` sentence and advances `last_sync_attempt_at`.

## Routes

Mounted under `/api/creators` in `apps/api/src/routes/bandsintown.routes.ts`. `creatorId`
accepts a UUID or a handle.

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| `GET` | `/:creatorId/shows` | optional | -- | Active creator's upcoming cached shows in performance order, with `artistUrl` and `lastSyncedAt`. Empty arrays when the creator is not connected; 404 for an inactive or unknown creator. |
| `GET` | `/:creatorId/bandsintown` | required | `manageScheduling` | The connection status. `Cache-Control: no-store`; never includes the API key. |
| `PUT` | `/:creatorId/bandsintown` | required | `manageScheduling` | Validate and save `{ artistIdentifier, apiKey? }`, syncing shows. `apiKey` omitted keeps the stored key, `null` clears it (platform fallback required), a string replaces it. 400 for bad input, an unknown artist or a rejected key; 409 when another creator already links the artist; 502 for other upstream failures. |
| `POST` | `/:creatorId/bandsintown/sync` | required | `manageScheduling` | Sync now. 429 with `Retry-After` inside the cooldown; 404 when not connected; 409 when the connection changed mid-flight; 502 when upstream failed. |
| `DELETE` | `/:creatorId/bandsintown` | required | `manageScheduling` | Disconnect and clear the cached shows. Idempotent. |

The two mutating manage routes also carry per-IP rate limits (10 saves and 5 syncs a minute).

The manage routes resolve the creator without requiring it to be active, so a team can connect
an artist before the profile goes live; the public `/shows` route requires an active creator.
The press payload (`GET /:creatorId/press`) carries the same shows as `liveDates`, with
`content.liveDatesUrl` falling back to the artist page when the press config leaves it unset.
`GET /api/events/upcoming` merges active creators' shows with public `calendar_events`,
earliest first; Bandsintown rows carry `source: "bandsintown"` with `localDatetime`,
`ticketUrl` and `externalUrl`, and `POST /api/events/upcoming/:eventId/remind` answers 404 for
them because only calendar events carry reminders.

## Schema

Source: `apps/api/src/db/schema/bandsintown.schema.ts`

### `creator_bandsintown_configs`

| Column | Type | Notes |
|---|---|---|
| `creator_id` | `text` PK/FK | `creator_profiles.id`, ON DELETE CASCADE. One connection per creator. |
| `artist_identifier` | `text` NOT NULL | Canonical API segment. Unique across creators (`creator_bandsintown_configs_artist_idx`), so one artist is never linked twice. |
| `artist_display_name` | `text` | Name as Bandsintown returned it. |
| `artist_url` | `text` | `https:` Bandsintown artist page. |
| `encrypted_api_key` | `text` | `enc:v1:<iv>:<tag>:<ct>` envelope, or NULL when relying on the platform key. |
| `config_version` | `integer` NOT NULL DEFAULT 1 | Incremented on every save; fences in-flight syncs. |
| `last_synced_at` | `timestamptz` | Last successful sync; kept across failures. |
| `last_sync_attempt_at` | `timestamptz` | Last attempt, successful or not. Indexed; bounds both the cooldown and the TTL. |
| `last_sync_status` | `text` NOT NULL DEFAULT `'pending'` | `ok`, `error` or `pending`, enforced by a CHECK constraint. |
| `last_sync_error` | `text` | One fixed sentence per failure code, or NULL. Never free text. |

### `bandsintown_events`

| Column | Type | Notes |
|---|---|---|
| `id` | `text` PK | UUID, preserved across syncs. |
| `creator_id` | `text` NOT NULL FK | `creator_profiles.id`, ON DELETE CASCADE. |
| `external_id` | `text` NOT NULL | Bandsintown event id. Unique with `creator_id`. |
| `title` | `text` NOT NULL | Event title, or the venue name when blank. Max 200 chars. |
| `description` | `text` NOT NULL DEFAULT `''` | Max 2000 chars. |
| `local_datetime` | `text` NOT NULL | Venue-local `YYYY-MM-DDTHH:MM:SS`; shape enforced by a CHECK constraint. |
| `starts_at` | `timestamptz` NOT NULL | `local_datetime` read as UTC: sort key only. Indexed. |
| `venue_name` | `text` NOT NULL | |
| `venue_city`, `venue_region`, `venue_country` | `text` NOT NULL DEFAULT `''` | Max 100 chars each. |
| `venue_type` | `text` NOT NULL DEFAULT `'Venue'` | |
| `event_url` | `text` | `https:` Bandsintown event page, or NULL. |
| `ticket_url` | `text` | `http:`/`https:` ticket offer, or NULL. |
| `offer_status` | `text` | Status of the chosen offer. |
| `lineup` | `jsonb` NOT NULL DEFAULT `[]` | Up to 30 artist names. |
| `fetched_at` | `timestamptz` NOT NULL | |

At most 200 shows are kept per creator. Text and lineup fields are truncated to their caps,
never rejected, so one long upstream value cannot fail a sync.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `BANDSINTOWN_APP_ID` | unset | Platform fallback API key for creators without a per-artist key. |
| `BANDSINTOWN_ENCRYPTION_KEY` | unset | AES-256 key for stored per-artist keys: exactly 32 bytes as 64 hex characters or canonical base64/base64url (`openssl rand -hex 32`). Anything else is refused at startup. |

When `BANDSINTOWN_ENCRYPTION_KEY` is unset the API derives a key with HKDF-SHA256 from
`SIMULCAST_ENCRYPTION_KEY` (required in production) and otherwise from `BETTER_AUTH_SECRET`.
The derivation uses its own salt and label, so one secret never yields the same AES key for two
domains, but the rotation is coupled: rotating whichever secret is used makes every stored
Bandsintown key unreadable until each artist key is re-entered. Set the dedicated key to rotate
independently; there is no key ring, so replacing it also invalidates stored keys.

## Security

- Outbound requests target only `https://rest.bandsintown.com`, send `app_id` and
  `date=upcoming`, are limited to 10 seconds and a 2 MiB body, and are made with
  `redirect: "manual"`: a 3xx is refused rather than followed, so the key never travels to
  another origin.
- An artist page or event URL is kept only when it is `https:` on `bandsintown.com`,
  `www.bandsintown.com` or `m.bandsintown.com`; a ticket URL only when it is `http:` or
  `https:`. Anything else (`javascript:`, `data:`, another host, embedded credentials) is stored
  as NULL and rendered without a link.
- A transport failure is mapped to a fixed error code without reading the thrown message,
  which quotes the full request URL including `app_id`. `last_sync_error` is built from a fixed
  map of one sentence per code. Pino additionally redacts `apiKey` and `app_id` fields.
- A stored key is bound to its creator through the AES-GCM AAD: an envelope copied to another
  creator's row does not decrypt.

## Background refresh

`apps/api/src/jobs/handlers/bandsintown-sync.ts` runs every 15 minutes from
`register-workers.ts`, beside the event-reminder and playout-cleanup crons. Each run selects up
to 20 connected, active creators whose last attempt is missing or older than an hour, oldest
first, and syncs them one after another through the same claimed sync as a manual request. A
creator refused by its claim, reconfigured mid-flight or no longer connected is a harmless
skip; any other failure is logged with the creator id and error code only and the batch
continues. A run invoked while another is in flight returns immediately. Failures back off on
the same cooldown: a creator whose key Bandsintown rejects is retried at most once an hour until
the key is fixed.
