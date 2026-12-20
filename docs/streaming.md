# Streaming

S/NC TV is an always-on broadcast channel. It plays scheduled playout 24/7 and carries a creator only when an admin explicitly selects that creator for the broadcast. When the carried stream ends, the channel falls back to scheduled playout. Every creator also has an independent live channel at `/live?channel=<id>`, with a Live Now link on their public profile. S/NC TV and creators can simulcast to their own external destinations such as Twitch and YouTube.

## How It Works

Three layers, each with one job:

```
┌─────────────────────┐     ┌──────────────┐     ┌─────────────────────────┐
│   What plays         │     │  Streaming   │     │  Where it goes          │
│                      │     │   server     │     │                         │
│   Liquidsoap         │────▶│   SRS        │────▶│  /live (HLS)            │
│   playout engine     │     │              │     │  Twitch (RTMP)          │
│                      │     │              │     │  YouTube (RTMP)         │
└─────────────────────┘     └──────────────┘     └─────────────────────────┘
```

**Liquidsoap** decides what plays. Each channel's airing priority is its **editorial config** — an ordered set of source tiers the engine renders into a readiness fallback. S/NC TV's config is: live creator (highest priority) → its own queue → a carried playout channel (S/NC Classics) → silence. The highest-priority *ready* source wins, so a live creator preempts automatically and falls back when they stop. Its output is a single continuous RTMP stream that it pushes to SRS.

**SRS** (Simple Realtime Server) is the streaming server. It receives Liquidsoap's output, serves HLS to viewers on `/live`, and forwards streams to configured simulcast destinations (Twitch, YouTube, etc.). It also receives every creator's incoming stream on a deterministic per-creator name; only the explicitly selected S/NC TV carry target is routed to Liquidsoap's live input.

**The platform API** connects them. SRS calls back to the API when a stream starts, ends, or needs forwarding. The API validates stream keys, tracks sessions, manages channels, and tells SRS where to send things.

Liquidsoap doesn't know about Twitch. SRS doesn't know about channel queues or content pools. The API doesn't re-encode video.

## Channels

Three types of channels:

**S/NC TV** is the main broadcast channel. It's always on. Whatever Liquidsoap outputs — classics rotation, a live creator, a queued item — is what S/NC TV shows. This is the channel that gets simulcast to external platforms. S/NC TV is an ordinary editorial-config channel (role `broadcast`): its live takeover is the priority-0 tier of its config, not a Liquidsoap special case. Its config carries the S/NC Classics channel as a `channel-as-source` fallback tier.

**Playout channels** (like S/NC Classics) are content sources. Each has its own content pool and operator queue. S/NC TV carries the Classics channel as a fallback tier in its editorial config. Future themed channels (Horror, Retro, etc.) will be additional playout channels that an admin can switch between or carry.

**Creator channels** are persistent. Each creator has one durable `ownership='creator'` / `role='live-ingest'` channel, lazy-provisioned by `ensureCreatorChannel` on first stream-key creation and surviving publish/unpublish cycles. OBS uses `creator-<creatorId>?key=<key>`, so creators can publish simultaneously without sharing an SRS stream name. Going live activates the creator's own HLS channel and its own simulcasts, and places a Live Now banner with a channel-specific Watch live link on `/creators/:handle`; ending the stream deactivates it and restores its deterministic stream name. S/NC TV carry is off by default: only the creator selected in `/admin/playout` is also forwarded to Liquidsoap on their next connection. The provisioned creator editorial route remains available directly at `/manage/programming` for future creator-channel scheduling, but Creator Manage exposes Streaming rather than a Programming nav item (see [creators.md](creators.md)).

## Stream Flow

### Always-on playout

Liquidsoap runs continuously in a Docker container from a generated `playout.liq` file. The generated channel blocks fetch media from S3 (Garage) through per-channel queues and content-pool callbacks, then re-encode to FLV/RTMP. The S/NC TV broadcast channel pushes its output to SRS under the `snc-tv` stream name.

SRS serves this as HLS at `/live`. Viewers connect, see whatever's playing. No interaction needed from anyone — it just runs.

### Creator goes live

1. A creator fills in two OBS fields: **Server** `rtmp://<server>/live` and **Stream Key** `creator-<creatorId>?key=<stream-key>`. OBS joins them and publishes to the creator's deterministic SRS stream name.
2. SRS receives the stream and fires `on_publish` → the API validates the stream key (SHA256 hash lookup), opens a session, and activates the creator's persistent channel and chat room.
3. SRS fires `on_forward` → the API always returns the creator's active simulcast destinations. It adds Liquidsoap's RTMP input only when the active broadcast's `featured_live_creator_id` matches this creator and no other open carry exists.
4. An opted-in creator is forwarded to Liquidsoap and the open session records `carried_on_broadcast=true`. Liquidsoap detects the live input and switches from the current fallback source to that creator's feed.
5. S/NC TV carries the opted-in creator until the stream ends; an unselected creator remains available only on their own channel and own simulcasts.

### Creator ends stream

1. SRS fires `on_unpublish` → the API closes the session and deactivates the live channel
2. Liquidsoap detects the live input has stopped and falls back to the S/NC TV queue or its carried playout channel
3. S/NC TV returns to the classics rotation

### Simulcast

SRS can forward any stream to additional RTMP destinations. For the S/NC TV playout stream, the `on_forward` callback returns active platform destinations. For a creator publish it returns that creator's active destinations, plus the Liquidsoap input only for the opted-in carry target. SRS pushes to each returned URL. Thus creators control their own simulcasts whether or not S/NC TV carries them, while the broadcast's platform destinations follow whatever S/NC TV is airing.

Destinations are managed by admins at `/admin/simulcast`. Adding or removing a destination while the stream is live triggers an SRS config reload so changes take effect immediately without restarting the stream.

**Where a destination may point.** Every destination is an `rtmp://` or `rtmps://` URL on port 1935 or 443, and it is refused unless its host is safe for SRS to connect to:

- An address literal must be a canonical public address. Loopback, private, link-local, shared (`100.64.0.0/10`), multicast and reserved blocks are refused however they are spelled: `127.1`, `0x7f.1` and `0177.0.0.1` reach the same place as `127.0.0.1` once resolved. IPv6 forms of those blocks are refused too, including IPv4-mapped ones such as `[::ffff:7f00:1]`.
- A hostname is resolved when the destination is saved, and refused unless every address it resolves to is public. A name that does not resolve is refused as well.
- A Twitch or YouTube destination stays on its platform's ingest domain whichever field a patch changes: a patch that moves only the URL is checked against the stored platform, and one that moves only the platform against the stored URL.

The check runs again when SRS asks for forward URLs, so a destination stored before these rules existed is skipped rather than forwarded to. The name check has a limit in time: SRS resolves the hostname again when it connects, so a name whose answer changes between the two lookups is not caught by the API.

**Stream keys at rest.** A destination's stream key is a credential for someone else's channel, so the platform treats it as write-only. The `stream_key` column never holds plaintext: every create, update, and Twitch or YouTube OAuth auto-create stores an authenticated envelope, `enc:v1:<iv>:<tag>:<ciphertext>` (base64url, 12-byte random IV, 16-byte tag), sealed with AES-256-GCM and bound to the destination's row id, so an envelope copied to another row does not authenticate.

- **What management shows.** At most a prefix of the key: nothing at all for a key of eight characters or less, otherwise its first eight characters. There is no endpoint, reveal, or copy interface that returns a complete third-party key. The management page's edit form stays write-only: it starts blank and sends a key only when one is typed.
- **Where plaintext is used.** In memory, in two places only: deriving that prefix for a management response, and composing the RTMP targets that the authenticated `on_forward` callback returns to SRS. Neither is logged; the `on_forward` log line carries ids and a count.
- **An unreadable row degrades on its own.** A row whose stored value cannot be read — a tampered or malformed envelope, an unsupported version, or one sealed with a key that is no longer configured — never fails a whole operation. Each such event is logged as `simulcast_key_unreadable` with the destination id, creator id, operation, and a fixed reason; never a key, ciphertext, or URL.

| Operation | Stored key unreadable |
|---|---|
| Admin or creator list | The list succeeds; that row shows an empty prefix and the rest keep theirs |
| `PATCH` without a new key | Applied as requested; the response shows an empty prefix |
| `PATCH` with a new key | Overwrites the stored value; this is the recovery path — re-enter the credential |
| `DELETE` | Available, no key needed |
| SRS `on_forward` | That destination is skipped; valid siblings are still returned, with the Liquidsoap target included only when this creator is the opted-in carry target |

- **Key management.** `SIMULCAST_ENCRYPTION_KEY` is the encryption key: exactly 32 bytes, written as 64 hexadecimal characters or canonical base64/base64url, generated with `openssl rand -hex 32`. Any other value is refused at startup in every environment. Production refuses to start without it. Development and test derive a key from `BETTER_AUTH_SECRET` (HKDF-SHA256) and stay quiet; any other environment that runs on that derived fallback — including one with `NODE_ENV` unset, the default under node and bun — logs one `simulcast_key_fallback` warning at startup. Set the dedicated key on every deployed environment: it is not coupled to the auth secret, so the two can be rotated independently.
- **Rotation and loss.** The format has one key and no key ring. Replacing `SIMULCAST_ENCRYPTION_KEY` makes every stored destination unreadable until a deliberate decrypt-with-old, re-encrypt-with-new procedure has run; changing the variable is not rotation. Back the key up with the same care as the database: without it, each destination must have its credential re-entered by hand, and until then it shows an empty prefix and is not forwarded.
- **Legacy plaintext and the backfill.** Rows written before encryption existed hold legacy plaintext. They are still read for their prefix and still forwarded, so nothing stops at deployment, and reads never rewrite them. A key-changing update replaces one with an envelope. To convert the rest, run the maintenance command:

```sh
bun run --filter @snc/api db:encrypt-simulcast-keys            # dry run: counts only, writes nothing
bun run --filter @snc/api db:encrypt-simulcast-keys -- --apply # encrypt each legacy row in place
bun run --filter @snc/api db:encrypt-simulcast-keys -- --check # exit 1 while any legacy or unreadable row remains
```

It takes no other arguments. Each legacy row is encrypted under its own id in bounded batches, with a predicate on the value that was read, so a credential edited while the command runs is re-read rather than overwritten, up to three retries before the row is reported as a conflict. Valid envelopes are authenticated and left alone, so `--apply` is idempotent. Output is counts and ids, never stored values; the command exits non-zero when any row is unreadable or in conflict, and `--check` also fails while a legacy row remains. Run it with the same `SIMULCAST_ENCRYPTION_KEY` as the running API.

Roll out in this order: store the key in the Forgejo repository secret and the target environment; deploy the code that reads legacy rows and writes envelopes; run `--apply`; run `--check` and require a zero exit. Old and new application workers must not run side by side once encrypted writes begin — the previous release reads an envelope as if it were the key — and rolling back to it after that point means restoring compatibility first, not just restarting the old binary.

## Playout Administration

Admins manage playout content and S/NC TV's opt-in carry at `/admin/playout`. The S/NC TV status card displays its configured fallback playout channel, and any playout channel referenced as an active broadcast channel's fallback is protected from deletion in both the UI and `DELETE /api/playout/channels/:channelId` (`409 Conflict`). The Featured live creator selector defaults to None (own channel only). A selection applies on that creator's next connection; selecting an already-live but unfeatured creator does not mark it as carried and leaves the selector editable. An open `carried_on_broadcast` session locks the selector and identifies the carried creator even if the selection has since been cleared by deactivation or archiving. Mature stale sessions are reconciled against SRS publisher presence, with a 15-second startup grace window. Force clear carry first requires SRS to confirm each conflicting publisher disconnected (`code` 0 or 2049, or HTTP 404); any other code, malformed response, timeout, or unavailable configuration leaves both the selection and carry markers unchanged for retry. Only confirmed disconnection clears the markers and selection.

Two playout concepts:

**The content pool** is the background rotation for a channel — a curated set of playable items. Liquidsoap's generated pool source asks the API for the next item with `GET /api/playout/channels/:channelId/pool/next` and an `Authorization: Bearer …` header; the API selects from `channel_content` in least-recently-played order, updates play stats, and returns the S3 URI to play. There is no M3U playlist reload path.

**The queue** is for live control — "play this next." Queue entries are stored in `playout_queue`, prefetched into Liquidsoap's per-channel `request.queue`, and can be armed so the queued program participates in the readiness fallback. When the queue source has nothing ready, the channel falls back to its pool or carried source.

For S/NC TV, the generated Liquidsoap source order is:

```
live creator > snc-tv queue > S/NC Classics (carried channel) > silence
```

For a playout channel like S/NC Classics, the queue tier is an operator queue plus pool auto-fill:

```
channel queue > channel content pool > silence
```

Admins can also skip the current track, which advances the active generated source.

### Creator editorial surface

The queue + content-pool + control surface admins use at `/admin/playout` is the **same surface** available at the direct creator route `/creators/:handle/manage/programming`. Creator Manage intentionally links to Streaming, not Programming, while creator-channel scheduling remains future-facing. There is one editorial surface (`<EditorialSurface>`), mounted at two points, and one backend logic path behind two gates:

- **Admin mount** keeps the full surface: all-channel tabs, channel create/delete, broadcast banner, engine-restart. Gated by `requireRole("admin")` on the `/api/playout/*` routes.
- **Creator mount** is the surface minus those admin-only capabilities — queue, content pool (auto-scoped to the creator's own content), and manual/auto control for the creator's single persistent channel. Gated by `requireCreatorChannelPermission("manageStreaming")` on the `/api/creator/playout/*` routes, which loads the channel, asserts it is the creator's own `live-ingest` channel, and delegates to the per-creator permission check (owner-only; see [creators.md](creators.md)).

Cross-tenant isolation lives in the orchestrator: the content scope is derived from the channel's ownership row, never from caller input, so a creator can only search, assign, or queue their own non-deleted content. Creator editorial changes ride the `content` SSE topic scoped to the owning creator (admin changes ride the `playout` topic, unchanged).

Creator channels do **not** carry other channels (no `channel-as-source` tier) — cross-creator "hosting" is a viewer-layer presentation re-point, not media-layer carry, and is deferred to the live-experience work.

### Liquidsoap configuration

The playout engine runs from `liquidsoap/playout.liq` inside a Docker container. The `.liq` is **generated from the database** — every active channel (playout + the S/NC TV broadcast) emits a channel block from its editorial config; there is no hand-maintained per-channel section. S/NC TV and S/NC Classics are two of those generated channels.

**S/NC Classics** (the content source):

```
classics queue (+ pool auto-fill) > silence
```

The queue is a `request.queue` that accepts items pushed via Harbor HTTP; when empty it auto-fills from the channel's content pool (least-recently-played rotation).

**S/NC TV** (the broadcast channel):

```
live creator > snc-tv queue > S/NC Classics (carried) > silence
```

This is S/NC TV's editorial config rendered as a fallback chain. Live creator input comes via RTMP on port 1936 (the broadcast live tier) — when the opted-in creator's forwarded stream arrives it becomes the highest-priority ready source. The S/NC TV queue lets admins push items directly to the broadcast channel. When nothing is live or queued, it carries whatever S/NC Classics is playing (a `channel-as-source` tier). A small telemetry hook posts each source switch to the API so the live-state view stays current.

Both channels encode to H.264/AAC (2500k video, 256k audio, ultrafast preset) and push RTMP to SRS. The 50-frame GOP at Liquidsoap's 25 fps frame clock aligns keyframes with SRS's two-second HLS fragments; a 30-second HLS window keeps enough segments available for the player's live-edge buffer. The playout stream key (`PLAYOUT_STREAM_KEY` env var) authenticates the connection. RTMP outputs use a five-second reconnect delay so an SRS or API interruption does not produce a publish retry storm.

**Metadata propagation.** Operator queue pushes and pool-next requests use Liquidsoap's `annotate:` prefix to carry both `s3_uri` and the resolved database `title` through the pipeline. Annotation delimiters and control characters are escaped. Whole-source metadata callbacks follow queue, pool, live, and carried tracks, while operator track-event callbacks remain attached only to the request queue. Generated now-playing endpoints report the current URI/title refs, elapsed/remaining time, and the deterministic selected source ID.

**Viewer airing state.** `GET /api/streaming/status` combines SRS publish presence with every playout/broadcast channel's Harbor selected source, coalescing probes for two seconds and retaining recent known state for 30 seconds across transient failures. Live sources produce `live-creator`, queue/pool/carried media with an active SRS publish produce `scheduled-playout`, and blank or unpublished sources produce `offline`. `/live` keeps one live player mounted across scheduled/creator transitions; only `live-creator` opens chat and shows the player's `LIVE` badge, scheduled playout collapses the chat rail and shows its waiting-chat panel instead, and `offline` alone shows OFF AIR. Offline responses always omit now-playing metadata. A `/live?channel=<id>` deep-link selects that channel only while it is listed. An unknown or stale id falls back to the default channel and the `channel` param is dropped from the URL, so the selector and the player always describe the same channel after a deep-link.

### Harbor HTTP API

Liquidsoap exposes an HTTP control API on port 8888. The generated `playout.liq` registers one set of Harbor paths per generated channel.

| Method | Path | What it does |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/admin/shutdown` | Shut down Liquidsoap so the container restarts with the latest generated config |
| POST | `/channels/{channelId}/queue` | Push the request-body URI into that channel's `request.queue` |
| POST | `/channels/{channelId}/skip` | Skip the current source for that channel |
| GET | `/channels/{channelId}/now-playing` | Return current URI/title refs, elapsed/remaining time, and selected source label |
| POST | `/channels/{channelId}/arm` | Arm or disarm a non-broadcast playout channel's queue tier |

The API wrapper (`services/liquidsoap-client.ts`) builds those paths through `harborChannelPaths(channelId)`, sends `PLAYOUT_CALLBACK_SECRET` as a bearer token on mutating Harbor calls (`queue`, `skip`, and playout-channel `arm`), adds a 3-second timeout to Liquidsoap calls, and returns `null` for now-playing when Liquidsoap is unreachable or unconfigured. Mutating Harbor endpoints require the bearer secret; the client fails fast when it is not configured. Liquidsoap uses the same bearer header for track-event, input-switch, and pool-next API callbacks, keeping the secret out of URLs and request logs. The API compares it in constant time, refuses callbacks when it is unset, and production startup requires `PLAYOUT_CALLBACK_SECRET` (minimum 32 characters).

### Configuration regeneration and pool rotation

Liquidsoap configuration is generated from database state. The API writes `playout.liq` to the configured Liquidsoap directory, and structural changes signal `POST /admin/shutdown` with bearer authentication so Liquidsoap restarts and reads the new file. There is no `/reload-playlist` endpoint and no `playlist.m3u` regeneration path.

**The cycle:**

1. A structural channel/editorial change occurs: channel create/deactivate, editorial mode change, manual tier pin, or tier enable/reorder/add/delete.
2. `generateLiquidsoapConfig()` queries active playout/broadcast channels and editorial configs.
3. `buildPlayoutTopology()` resolves per-channel Harbor paths, queue ids, pool scopes, live tiers, and `channel-as-source` carry tiers.
4. `renderPlayoutLiq()` emits channel blocks with per-channel `request.queue` sources, `request.dynamic` pool callbacks, fallback/switch expressions, RTMP outputs, and Harbor handlers.
5. `regenerateAndRestart()` writes `playout.liq` and signals `/admin/shutdown`; the container restart loads the new structure.

**Rendering channel rows as data.** A channel row reaches `playout.liq` only as data. A channel id that is not a plain token (`[A-Za-z0-9_-]`) is refused when the topology is built, because ids are rendered verbatim into Liquidsoap identifiers, where nothing can be escaped. Channel names are kept to a single comment line; values rendered into string literals have `#{` interpolation openers and control characters escaped; and the runtime webhook payloads (track events, input switches) are built with `json.stringify` instead of by interpolating metadata into a JSON template.

**Pool selection.** The generated pool source calls `GET /api/playout/channels/:channelId/pool/next` with bearer authentication and a three-second timeout. It accepts only a non-empty `200` response, catches transport failures, and waits five seconds before retrying an empty, failed, or unresolvable request. The API selects the next least-recently-played pool item, applies the channel's ownership scope, excludes soft-deleted content for both platform and creator channels, resolves a playable S3 URI and title, updates `lastPlayedAt`/`playCount`, and returns the annotated URI as plain text. For platform playout items, URI preference is 1080p → 720p → 480p → source; for creator content, the transcoded media key is preferred over the original media key.

Prefetch applies the same deletion guard to unpushed queue rows. It retires unplayable queued rows and backfills the prefetch window before promoting the next row; an unplayable row already marked `playing` is skipped rather than removed. URI resolution for track-event identity remains deletion-agnostic so media already buffered by Liquidsoap can finish and its events can still be matched.

**Live vs structural control.** Queue push, skip, now-playing, and arm are live Harbor calls; queue push, skip, and arm are secret-guarded mutating calls and now-playing is read-only. Mode changes, manual pins, and tier topology changes are structural: they persist to the database and take effect through `regenerateAndRestart()`.

### Skip and queue operations

Skip and queue go through the platform API, which proxies to Liquidsoap's Harbor endpoints. Every route names its channel in the path: `/api/playout/channels/:channelId/…` for admins and `/api/creator/playout/channels/:channelId/…` for creators. No operation resolves a channel on its own — with several active playout channels there is no "default" one to fall back on — so a request that omits the channel matches no route.

**Skip** (`POST …/channels/:channelId/skip`) delegates to the shared playout orchestrator. The orchestrator marks that channel's playing queue row as played, calls Liquidsoap's bearer-authenticated `/channels/{channelId}/skip`, auto-fills if the queue depth is low, pushes the prefetch buffer while retiring unplayable queued rows, and then promotes the channel's next queued row.

**Queue** (`POST …/channels/:channelId/queue/items`) inserts a playout item or a piece of creator content into that channel's durable queue through the shared playout orchestrator. The orchestrator validates the source, writes a `playout_queue` row, and prefetches queued items to Liquidsoap's bearer-authenticated `/channels/{channelId}/queue` endpoint.

**Status polling** (`GET …/channels/:channelId/queue`) returns the orchestrator's channel queue status for the named channel: its id and name, the now-playing and upcoming entries, and the pool size.

### Playout ingest

Uploaded media goes through an ingest pipeline before it can play:

1. Admin uploads media at `/admin/playout` — file goes to S3 under `playout/{id}/source/`
2. Upload route queues a `playout/ingest` background job (pg-boss)
3. Job downloads the source from S3 to a temp file
4. Remux with FFmpeg (codec copy) to strip non-AV streams — timecodes, chapter markers, and camera telemetry that can hang Liquidsoap's decoder
5. Upload the clean file back to S3, probe for duration/resolution
6. Mark the item as "ready" so it can be assigned to channel content pools and resolved by queue/pool playback

If any step fails, the item is marked "failed" with the error message. The admin can re-upload to try again.

## Infrastructure

### Services

| Service | Role | Port(s) |
|---------|------|---------|
| **SRS** | RTMP ingest, HLS output, stream forwarding | 1935 (RTMP), 8080 (HTTP/HLS), 1985 (API) |
| **Liquidsoap** | Playout engine, fallback chain, re-encoding | 1936 (RTMP input), 8888 (Harbor HTTP) |
| **Platform API** | Stream key validation, session tracking, callbacks, admin endpoints | 3000 |

### SRS Callbacks

SRS calls back to the platform API on three events:

| Callback | Trigger | What the API does |
|----------|---------|-------------------|
| `on_publish` | Stream starts | Validates stream key, opens session, creates live channel |
| `on_unpublish` | Stream ends | Closes session, deactivates live channel |
| `on_forward` | Stream needs forwarding | Returns creator destinations for every creator stream, adding Liquidsoap only for the opted-in carry target when no other carry is open; returns platform destinations for the broadcast channel |

Each callback URL in `srs.conf` carries `?secret=<SRS_CALLBACK_SECRET>`. The API compares the value in constant time before rate limiting and answers 403 when it is missing or wrong. Valid authenticated SRS callbacks bypass the per-IP limiter, preventing publisher retries from keeping their own limiter bucket saturated; unauthenticated and bad-secret requests remain limited. The secret is optional only in development, where startup logs a warning and callbacks pass through the limiter without authentication. Under any other `NODE_ENV`, including an unset one, the API refuses to start unless `SRS_CALLBACK_SECRET` is set to at least 32 characters.

Changing platform simulcast destinations restarts forwarding only for the active broadcast publisher. Background playout and creator live-ingest publishers receive no platform destinations and are not kicked. Successful pool-next, track-event, and broadcast input-switch callbacks log at debug; other responses retain their normal request log levels.

### Stream Keys

Creators generate stream keys from their manage page. The raw key is shown once at creation and never stored. The database keeps a SHA256 hash and a short prefix for identification. When a stream connects, `on_publish` hashes the incoming key and looks up the match.

The one-time banner after creation never puts the key inside a URL. It shows the OBS **Server** value, `rtmp://stream.s-nc.tv/live`, on its own, and the OBS **Stream Key** field as a fixed mask with three buttons:

- **Copy Server URL** copies exactly `rtmp://stream.s-nc.tv/live`.
- **Copy OBS Stream Key** copies `creator-<creatorId>?key=<key>` — the creator-specific value OBS needs in its Stream Key field. A bare key there does not work: SRS passes the query string to the API, whose `on_publish` reads the key from `?key=`. Existing `livestream?key=<key>` configurations remain valid for one publisher at a time; deactivation restores the deterministic name and activation reclaims an inactive legacy holder.
- **Copy raw key** copies only the key, for other software.

A **Reveal** / **Hide** toggle shows the OBS stream key on request; copying never reveals anything, and a failed clipboard copy leaves the mask in place. A screenshot or screen share right after creating a key therefore shows no credential. The active and revoked key lists show only each key's stored prefix.

Playout uses a separate dedicated key (`PLAYOUT_STREAM_KEY` env var) that Liquidsoap includes when pushing to SRS.

### Availability

Streaming has no feature flag: it is a shipped domain, so `/api/streaming/*` mounts unconditionally and `/live` is always reachable. Its availability depends on configuration instead — when `SRS_API_URL` is absent, streaming calls fail with `STREAMING_NOT_CONFIGURED` (503) rather than the routes being absent.
