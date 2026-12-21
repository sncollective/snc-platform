# Changelog

All notable changes to the S/NC platform are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/), and this project adheres to
[Semantic Versioning](https://semver.org/) (pre-1.0; 1.0 is reserved for the cooperative launch).

Releases are **scoping units, not deployment units**: all development happens on `main`, and a
deployment ships everything that has been reviewed. Prod-only verification (OAuth, SMTP, real
followers, RTMP ingest) is walked by the operator at the station after deploy; those checks are
tracked as operator tasks in `.work/`, not here.

## Unreleased

### Deploy notes

- Set `TUSD_HOOK_SECRET` (min 32 chars) in the API environment and append it to tusd's hook URL
  (`-hooks-http=…/api/tusd/hooks?secret=…`, see `deploy/snc-tusd.service.example`). In production
  the API refuses every tusd hook while the secret is unset, so resumable uploads stop completing
  until both sides carry it.
- `SRS_CALLBACK_SECRET` (min 32 chars) is now required at API startup unless `NODE_ENV=development`.
  Confirm it is set in the API environment and matches the SRS callback URLs before deploying: the
  deploy workflows write it from the repository secret of the same name and skip it when that
  secret is empty, and the API then refuses to start. Development may leave it out, which logs a
  warning; an empty or shorter value is rejected in every environment.
- Set `SIMULCAST_ENCRYPTION_KEY` (exactly 32 bytes, written as 64 hexadecimal characters or
  canonical base64/base64url, for example from `openssl rand -hex 32`) in the Forgejo repository
  secret and the target environment before deploying to production or demo: the API refuses to
  start there without it. After the new code is deployed, run
  `bun run --filter @snc/api db:encrypt-simulcast-keys -- --apply` and then
  `bun run --filter @snc/api db:encrypt-simulcast-keys -- --check` (zero exit) with the same key
  as the running API. An older binary cannot decrypt `enc:v1:` rows: it reads an envelope as if
  it were the stream key, so do not run old and new workers side by side once encryption begins,
  and a rollback to the old binary is not enough on its own. See [docs/streaming.md](docs/streaming.md).
- Creators can now pull their live dates from Bandsintown. Both new settings are optional:
  `BANDSINTOWN_APP_ID` is the platform fallback API key for creators without a stored per-artist
  key, and `BANDSINTOWN_ENCRYPTION_KEY` (exactly 32 bytes, 64 hex characters or canonical
  base64/base64url) is the key for the stored per-artist keys. With the encryption key unset,
  the API derives one from `SIMULCAST_ENCRYPTION_KEY`, so rotating that secret makes stored
  Bandsintown keys unreadable until each is re-entered. Set both as Forgejo repository secrets
  to pass them through the deploy workflows. See [docs/bandsintown.md](docs/bandsintown.md).
- Marketing email now points its one-click unsubscribe at the first `CORS_ORIGIN` origin, so that
  origin must route `/api/*` to the API (Caddy does) and be HTTPS in production for Gmail and
  Yahoo to honor the one-click request. Rotating `BETTER_AUTH_SECRET` invalidates every
  unsubscribe link already sent: those recipients then see the expired-link message and are pointed
  at their notification preferences. See [docs/email.md](docs/email.md).
- Better Auth upgraded to 1.7 with `@better-auth/oauth-provider` (additive migration
  `0040_jazzy_zarek.sql`). Seafile OAuth users will need to re-authenticate once after deploy.
- Optional `STUDIO_INQUIRY_EMAIL` configures the stakeholder recipient for `/studio/inquire`
  notifications (defaults to `EMAIL_FROM` when unset).
- Opt-in `S/NC TV` broadcast carry (migration `0041_dapper_vulture.sql`) defaults to `null`, so
  creators stream to their own channel and simulcasts only unless selected in `/admin/playout`.
  Creators now receive deterministic per-creator OBS stream names (`creator-<id>?key=...`); legacy
  inactive `livestream` channel rows are reclaimed automatically on publish. See
  [docs/streaming.md](docs/streaming.md).

### Added

- A double-opt-in mailing list. A public `POST /api/mailing-list/subscribe` records a signup as
  `pending`, appends a `requested` consent event and mails a confirmation link valid for 48 hours;
  the address becomes a subscriber only once `POST /api/mailing-list/confirm` verifies that signed
  link, which moves a `pending` or `unsubscribed` row to `active` and appends a `confirmed` event
  carrying the privacy-policy and consent-text versions the person agreed to. Every accepted
  submission answers the same `201 { "submitted": true }`, so the endpoint cannot be used to learn
  whether an address is on the list; a pending resubmission takes the submitted name, an active
  subscriber is never touched, a confirmation email is resent at most once per five minutes, and
  simultaneous first-time submissions yield exactly one row, one event and one email. The
  confirmation email repeats nothing the submitter typed and is sent without awaiting the relay.
  Two tables hold the list (`mailing_list_subscribers`, unique on `lower(email)`, and the
  append-only `mailing_list_consent_events`), with status, event type and source `CHECK`
  constraints written from the shared registry. `PRIVACY_POLICY_VERSION` is bumped to
  `2026-12-21` and the `mailing-list-v1` consent copy joins `CONSENT_TEXT_REGISTRY`.
- "Unsubscribe from all emails" is now true across both stores. `POST /api/email/unsubscribe`
  accepts a second token kind (`v: 2`) that names a mailing-list subscriber, and for either kind
  one transaction opts the address out of account notification preferences (with a `consent_log`
  withdrawal row) and of the mailing list (with an `unsubscribed` consent event) together, matched
  on `lower(email)`.
- Administrators manage the list at `/api/admin/mailing-list`: a paginated list with active,
  pending, unsubscribed and total counts, an active-only RFC 4180 CSV export that neutralizes
  spreadsheet formulas and carries a freshly signed unsubscribe link per row, an unsubscribe
  action that appends `admin_unsubscribed`, and erasure that removes the subscriber with their
  consent history.
- Under the e2e test-control profile, `POST /api/test-control/mailing-list-tokens` mints a
  confirmation and an unsubscribe token for a reserved `e2e-mailing-list-*@example.com` address so
  Playwright can exercise the confirm and unsubscribe endpoints without an inbox. The Playwright
  suite now drives the whole double-opt-in journey end to end (`apps/e2e/tests/mailing-list.spec.ts`):
  signup, a confirmation page that subscribes nobody until pressed, the admin list and its CSV
  export, the exported unsubscribe link, and the admin erasure. The minimal launch surface has
  its own Playwright coverage too (`apps/e2e/tests/minimal-launch-mode.spec.ts`): the suite starts
  one Vite server built with `VITE_LAUNCH_MODE=minimal` for its `chromium-minimal` project and
  proves the redirects, the direct links, the share card and description, the header, footer and
  absent bottom tab bar, and the landing page's signup form. See
  [apps/e2e/README.md](apps/e2e/README.md).
- `@snc/shared` gains a fail-closed `parseLaunchMode()` (`VITE_LAUNCH_MODE`: unset or empty is
  `full`, `minimal` is accepted, anything else throws) for the minimal launch surface.
- Marketing email can be opted out of in one click. The three notification emails (creator
  go-live, channel go-live and new content) carry the RFC 8058 `List-Unsubscribe` and
  `List-Unsubscribe-Post` headers and end with a plain "Unsubscribe from all emails" link;
  transactional email (sign-in and password-reset codes, invitations, studio inquiry mail) carries
  neither. A public `POST /api/email/unsubscribe` that needs no session accepts both the one-click
  form post and a JSON `{ token }`, switches off every email notification preference for the user in
  one transaction and appends a `consent_log` withdrawal row; it answers `200 { "unsubscribed": true }`
  again for a repeat request or a user who no longer exists. `GET /api/email/unsubscribe` only
  redirects to the new `/unsubscribe` confirmation page, which needs no sign-in. The token is
  HMAC-signed under a key derived from `BETTER_AUTH_SECRET` and lives 90 days.
  See [docs/email.md](docs/email.md).
- Bandsintown is the source of truth for a creator's upcoming shows. A creator manager connects
  an artist under the creator's Calendar page (artist URL, `id_<number>` or name, plus an
  optional per-artist API key stored AES-256-GCM encrypted), and the API validates the artist,
  caches the shows in `bandsintown_events`, and keeps them fresh with a manual sync (60-second
  cooldown) and a background refresh every 15 minutes. Saves, syncs and disconnects are lined up
  in PostgreSQL with an atomic claim and a config version, so a sync that is overtaken by a
  reconfiguration or a disconnect writes nothing. Public surfaces read the cache only: the press
  page's Live Dates, a new "Upcoming Shows" section on the creator profile, and the landing
  "Coming Up" list, where a Bandsintown show links to its tickets instead of offering a reminder.
  Dates are venue-local and never shift with the browser timezone.
- S/NC Studio client interest intake (`/studio/inquire`) and stakeholder/admin triage inbox
  (`/studio/inquiries`), linked from the main navigation and `/studio`, with abuse-hardened
  submission, Postgres persistence (`studio_inquiries`), and optional stakeholder + submitter
  confirmation emails.
- Creator Photo Studio (`/creators/:handle/manage/photos`) with deterministic printmaking and
  dithering recipes, an interactive cutout subject picker, composable raster/SVG exports, and
  explicit Press Kit attach handoff into `PressImagePicker`.
- Opt-in `S/NC TV` live broadcast carry: `/admin/playout` selects which creator (or none) may
  take over the `S/NC TV` broadcast channel, backed by transactional live-carry locking,
  fail-closed force-clear (SRS kick before unlock), and SRS stale-carry reconciliation. Public
  creator profiles (`/creators/:handle`) now show an accessible `"Live Now"` banner when the
  creator's channel is streaming and a `"Press Kit"` link when their Press Kit is enabled;
  returning signed-in followers on `/join/:handle` see an already-following state with
  notification-preference and profile links.
- Account display-name editing on `/settings` (read-only email plus display name persisted via
  Better Auth `updateUser`), case-insensitive user search (`q` query parameter with escaped SQL
  wildcards) on `GET /api/admin/users` and `/admin`, and `S/NC TV` fallback playout display plus
  core fallback-channel deletion protection (`409 Conflict` in API and disabled delete control in
  `/admin/playout`).

### Fixed

- A press template render measures page images again and goes on to inspect its PDF. The image
  measurement sent to the browser named a local helper, which tsx (the API's dev, start and
  production command) compiles into a call to a name-preserving function that exists only in the
  API's own module scope. The browser refused the measurement (`__name is not defined`), so every
  render report failed after layout and fit, before image measurement. The measurement is
  self-contained again, and its unit test compiles the adapter through tsx and runs the
  browser-side callbacks as the browser does; Vitest does not preserve function names, so the
  existing suites could not see the failure.
- A simulcast destination can no longer be pointed at an internal address through an
  alternate spelling of it (`rtmp://127.1`, `rtmp://0177.0.0.1`, `rtmp://[::ffff:7f00:1]`)
  or through a hostname that resolves to one, such as a `nip.io` name. A destination's
  host must now be a canonical public address, or a name that resolves only to public
  addresses when the destination is saved. A patch that changes only the RTMP URL, or
  only the platform, is checked against the stored value it leaves alone, so a Twitch or
  YouTube destination cannot be moved off its ingest domain one field at a time. SRS is
  no longer handed a stored destination that fails the check.
- Slug generation reserves space for numeric suffixes at the length limit and throws a typed
  conflict after 100 candidates instead of looping forever when the base slug is taken.
- A creator team's last owner can no longer be demoted. `PATCH /api/creators/:creatorId/members/:memberId`
  refuses it with a 400 `VALIDATION_ERROR`, the refusal removal already used, and the API reference
  and creator docs describe both refusals as 400.
- When a creator's stream ends, viewers in every open chat room for the channel are told. The
  notice was addressed with a channel id and reached nobody.
- `@snc/shared` no longer re-exports `textToStream` / `streamToText` from its production entry.
  Those helpers belong to the `@snc/shared/testing` entry, whose module imports `vitest`; the API
  loads the package un-bundled, so the production entry put the test runner on the startup path.
- Uploading playout media when object storage is not configured fails visibly instead of doing
  nothing and reporting success. The web client recognises "S3 not configured" from the API's
  error code, and API errors raised by the shared fetch helper carry their status and code.
- A failed transcode is retried by the job queue instead of being marked failed for good, and the
  content reads as processing while a retry runs. A notification email that was sent is no longer
  sent again when only the status update after it failed.
- On a platform channel the content pool plays never-played items first, and never chooses a
  playout item or content that is not ready or not video.
- The Manage button on a creator's public page appears for that creator's team members and for
  admins. It no longer appears for stakeholders who are not on the team.
- A repeated track-started event from Liquidsoap no longer advances the playout queue twice, and
  the start event that follows a skip is recognised as already applied.
- The admin playout screens clear their timers on unmount and on channel switch, never show
  another channel's pool, and keep checking an upload's ingest until it finishes (for at most ten
  minutes) instead of giving up after six seconds.
- Background work that was started and never awaited (chat socket tasks, notification pushes,
  go-live dispatch, transcode progress) now logs its failures instead of leaving an unhandled
  rejection. Route modules that fail to load stop start-up rather than leaving the server running
  without them.
- `bun run test:unit` runs every unit suite even when one fails and names the failed suites; it
  also runs the repository script tests. The dev bootstrap installs the pre-commit hooks, and the
  `platform-lint` JSDoc rule covers exported arrow functions.
- Playout and SRS stability: hardened SRS callbacks against API rate-limit wedging, stopped the
  `pool/next` callback hot-loop, serialized playout queue advancement while preserving
  already-pushed soft-deleted entries, scoped platform simulcast forwarding, escaped Liquidsoap
  annotation commas, stabilized 24/7 `/live` playback without reload flashes, surfaced honest
  3-state airing status (`live`, `scheduled`, `offline`), and hid the unused `Programming` tab
  from Creator Manage navigation.
- Full-application QA sweep fixes across live, playout, creator console, calendar, and admin:
  - Fixed playout Content Pool HTTP `500` on played rows (`last_played_at` raw-SQL timestamp
    serialization), aligned `poolSize` counts with soft-delete and creator ownership filters, and
    surfaced fetch error alerts in `EditorialSurface` / `PoolItemPicker`.
  - Unknown `/content/*` URLs and invalid signed-in `/invite/:token` routes now return clean `404`
    states instead of HTTP `500`, and unknown `/live?channel=` deep-links fall back cleanly to the
    default channel with synchronized URL.
  - Creator Manage fixes: Written Post draft creation no longer fails HTTP `400` without body text
    (non-empty body is enforced on publish), renaming a draft replaces the URL slug so reloads stay
    `200`, Creator Project detail routes resolve slugs cleanly, and non-stakeholder creator members
    can complete creator project tasks without `403`.
  - Responsive, accessibility, and polish fixes: mobile card layout for Creator Manage content list
    and `/admin/creators`, mobile-first `/governance/calendar` layout + tap-to-view agenda + WCAG AA
    active toggle hover contrast, `/live` desktop layout (collapsed unused chat rail, unclipped
    footer, state-tracked `playerChrome` theater portal, `sr-only` `<h1>`, hidden Vidstack `LIVE`
    badge during scheduled playout), creator streaming ellipsis/OAuth `503` alert/SSRF field errors,
    `/admin/playout` 1-based queue indices + Escape/focus + `S/NC TV` Now Playing sync, hydration-safe
    `/manage/join`, feature-flag-gated locked-content checkout CTA, Press Editor tab wrapping and
    unpublished controls, single desktop sidebar `aria-current="page"`, `/forgot-password` UX, and
    `/settings/notifications` `Off` pill contrast.
- Soft-launch QA, accessibility, and security fixes: cleared all 24 critical/high dependency
  advisories (`bun audit --audit-level=high` exits 0), aligned logged-in `/join` and notify consent
  copy with `consent_text_version`, preserved SSR 403/404 status and RPC error serialization,
  removed unauthenticated 401/503 creator-profile requests, added email-verification resend on
  `/join/:handle`, formatted notification labels/toggles, cleared initial-viewport mobile footer
  overlap, resolved public screen audit contrast/layout findings, and mapped malformed JSON bodies
  and 4xx `HTTPException`s to structured `400 VALIDATION_ERROR` responses instead of `500`.
- A request that fails schema validation returns the documented error envelope, with each failing
  field's path and a message under `details`, instead of the validator library's default body that
  echoed the submitted input. Route files validate through `apps/api/src/lib/validator.ts`, and
  `platform-lint` refuses a route that imports the library's validator directly.
- After a Twitch or YouTube connect, a simulcast destination that is not auto-created is no longer
  ignored. The failure is logged with the user, creator and platform and without the stream key,
  the creator's streaming page says the destination was not created, and the connect still
  succeeds.
- The channel-less admin playout routes `GET /api/playout/status`, `POST /api/playout/skip` and
  `POST /api/playout/queue/:id` are removed. Each picked whichever active playout channel the
  database returned first, so with two channels a skip or a queued item could land on either. The
  queue controls are `/api/playout/channels/:channelId/queue`, `/skip` and `/queue/items`, which act
  only on the channel in their path.
- The log-in, sign-up, password-reset, checkout and invite pages carry a description and
  Open Graph tags to go with their page titles. So do the admin pages and the creator manage
  overview, calendar and projects pages, which name the creator in the page title, and a
  governance project page takes its title and description from the project. The creators page
  also carries `ItemList` structured data that lists its creators.

### Security

- The tusd hook endpoint authenticates tusd with a shared secret, and `post-finish` authorizes
  the uploading user against the target resource and validates the storage key before it copies
  or deletes anything in storage.
- Third-party simulcast stream keys are encrypted at rest with AES-256-GCM, the short key
  prefix shown for a key of 8 characters or fewer no longer discloses the complete key, and the
  creator streaming page no longer embeds the creator's stream key in the RTMP URL it displays:
  the key is masked behind an explicit reveal/copy control while the URL keeps its `?key=` form
  for OBS and SRS.
- The API refuses to start without `SRS_CALLBACK_SECRET` outside development. An unset secret
  used to disable SRS callback authentication with only a warning, and only `NODE_ENV=production`
  refused the callbacks when they arrived, so a staging or undeclared environment accepted
  unauthenticated `on_publish` and `on_unpublish` calls.
- Internal error text no longer reaches users. The local storage provider and the email transport
  return fixed-copy errors and log the cause server-side, a Mastodon login failure no longer
  echoes the caller-supplied instance domain, and the web error boundaries render fixed copy
  instead of the exception message.
- A press page's release photos are ownership-checked when the page is saved, like its other
  images. The creator one-sheet, release one-sheet and release EPK PDF exports refuse an image
  the creator may not use, such as a library image that was deleted or whose grant was revoked
  after the page was saved, with a 400 `VALIDATION_ERROR` instead of embedding it. A platform
  admin who is signed in can still export those PDFs.
- The generated Liquidsoap config treats channel rows as data. A channel name containing
  a line break used to continue outside its header comment as Liquidsoap code, which the
  engine ran when it loaded the config. Names now stay on one comment line, values rendered
  into string literals have `#{` and control characters escaped, a channel id that is not a
  plain token is refused when the topology is built, and the track-event and input-switch
  payloads are built with `json.stringify` instead of by interpolating metadata into a JSON
  template.
- Written-content bodies are limited to 50,000 characters on create and update, and both
  editors cap their textarea to match. Every playout-channel route validates its path
  parameters (`:channelId`, and `:entryId` where present) and bounds the content-pool
  search term to 200 characters, refusing a malformed value with a 400 `VALIDATION_ERROR`
  before any service call. The search escapes `%`, `_` and `\`, so a term matches literally
  instead of acting as a wildcard. The login page forwards only the OIDC
  authorization-request parameters, one bounded value each, to the authorize endpoint.

### Substrate

- Work tracking moved from the agile-workflow plugin to **NextUp** (`.work/`: `backlog/`, `open/`,
  `closed/`, `records/`, `briefs/`, `conventions/config.toml`, `coordinator.md`, `operator.md`).
  Release membership is the optional `release` field on an item.
- Library references, project patterns and the print-design reference moved from
  `.claude/skills/` to `.agents/skills/`; the `scan-*` rule libraries, `.claude/rules/`,
  `.claude/output-styles/`, `.agents/rules/` and `scripts/scan-memory.py` were retired.
- New deterministic checks: `scripts/check-platform-invariants.ts` (mechanical conventions with a
  shrink-only baseline), `scripts/check-api-integration.sh` and `scripts/check-e2e.sh`
  (reachability gates that report `unavailable` instead of a false failure).
- Dead weight removed: `react` and `@types/react` from `@snc/api`, `@uppy/dashboard` and
  `@uppy/react` from `@snc/web`, and `postgres`, `drizzle-orm` and `better-auth` from
  `@snc/e2e`; two stale pnpm lockfiles; the sandbox-era test forwarders and a one-time migration
  baseline script; two tests for retired research lints. Job handlers take `JOB_QUEUES` from
  `jobs/queue-names.ts`, which removes the API's one import cycle. The devcontainer installs the
  pinned `nextup` release through `scripts/dev/install-nextup.sh` and no longer recommends
  Prettier or ESLint editor extensions, tools the repository carries no configuration for.

## 0.4.0 — Post-0.3.0 Platform Sweep (2026-08-06)

The surface since 0.3.0 (2026-04-24): four epics (unified channel model, machine-verifiable
testing, live-experience redesign, playout admin redesign), the email-capture-at-shows commerce
capability, the creator press / EPK page, and a broad refactor, accessibility, testing and
developer-experience sweep.

### Streaming + playout

- **Unified channel model.** Every channel is now a single continuous program source with an
  editorial control plane, and S/NC TV runs on that engine: per-channel editorial config (source
  tiers live / queue+pool / channel-as-source, manual or auto mode, arm/take), an operator queue
  that auto-fills from a content pool with readiness fallback, and per-channel harbor control
  endpoints (queue, skip, now-playing, arm).
- **Machine-verifiable testing.** The verification ladder is machine-verifiable by default: the
  e2e harness stands up a creator-channel playout engine in the test stack, with a profile-aware
  SRS callback limiter, clock seeding, isolation proof and an auth-limiter gate. The full
  track-event → `nowPlaying` → HLS segment growth → browser decode → `currentTime` proof passes
  end to end with nobody watching pixels.
- **Playout admin redesign:** responsive structure, honest actions (queue honesty, channel
  lifecycle, toggle feedback) and live data.
- **Refactor spikes landed:** channel topology rendered as data rather than string conventions,
  and an event spine (content, input-switch and queue events with wire proofs and an SSE endpoint).
- **Liquidsoap 2.4.2 → 2.4.5**, staging-verified (clock detach while running, sub-clock CPU growth,
  harbor/skip crash fixes), with a portable config directory and a playlist path from env.
- **Streaming UX and fixes:** viewer/creator/admin/protocol audits, live-page player controls, a
  first-class forward-session classifier (creator RTMP → external Twitch/YouTube simulcast), and
  the live-experience redesign (page states, layout ergonomics, live-state spine store, notify-me
  dispatch and offline UI).
- **Hardening.** Liquidsoap harbor mutating endpoints are secret-gated
  (`PLAYOUT_CALLBACK_SECRET`, fail-closed); RTMP callback payloads are allowlisted so stream keys
  never reach stored event or session rows; the playout orchestrator was split into focused
  modules and the streaming route into a callbacks service.

### Community + commerce

- **Email capture at shows.** Capture audience emails at live shows (QR → one-click signup) and
  register them as followers of the band, funnelling into subscribe and donate. Native capture
  surface, `consent_log` and `creator_join_configs` schema, creator QR settings, and OTP sign-in
  (`sendOtpEmail`; OTP auto-creates the account). Consent provenance carries a client-attested
  policy version; joining requires a verified email.

### Creators, admin and identity

- Creator enablement (API gate, channel resolve, extract surface, mount) and a creator streaming
  surface (stream-key copy, mobile form wrap, simulcast URL validation with an SSRF guard,
  key-revoke confirmation, stream-key management).
- Accessibility sweeps across the creator streaming surface, the admin playout console, the
  viewer chat input focus ring, chart tooltips and the new-channel input.

### Creator press / EPK

- Public, unauthenticated creator EPK at `/creators/<handle>/press` with a per-release one-sheet
  at `/press/releases/<slug>`, both with Open Graph and Twitter card meta. A DB-backed per-creator
  press config (JSONB content including a `releases[]` array) is edited through a manage form, and
  the server generates one-click PDFs (one-pager and one-sheet). First release: Animal Future,
  "The Illusionist" (SNCR-001).

### Refactor + quality

- Concurrent awaits, route-file-size splits, component splitting, JSDoc on exported constants, a
  pattern-compliance sweep, streaming-lifecycle extraction, playout stream-name dedup, a
  pagination factory, a `usePolling` hook and typed JSON-LD interfaces.
- Shared confirm dialog (adopted by revoke and simulcast), responsive table/card dual render,
  duration-format dedup and a picker dismiss hook.
- Fixes: calendar task checkbox, calendar event visibility clobber, HDR video tone mapping, a
  fatal Garage key probe, and stale `cache-control` on content media streams.
- The patterns catalog grew to 43 documented recipes, including the editorial-engine,
  e2e-determinism and SSE-registry patterns.

### Developer experience + infra

- A standalone devcontainer (root delegates to it); Playwright browsers install on demand rather
  than in the devcontainer lifecycle.
- Research-band tooling: the ARD kernel vendored in-tree, vendored-reference lint citations, a
  data-source-catalogs lint, and SSRF hardening on lint-citation URLs.
- Docker image pins: tusd v2.9.2, imgproxy v3.31, SRS 6.0.184, so dev matches the prod deploy
  surface.

### Deploy notes

- Apply migrations through `0033` (editorial engine, then `creator_press_configs`). The press
  seed must be run against the real Animal Future creator in the target environment; the dev seed
  is dev-only.
- Liquidsoap 2.4.5 is a ship-and-watch change; the revert is to re-pin v2.4.2 and rebuild. Expect
  a 10–30 s per-channel output gap on regenerate-restart while SRS releases the prior session.
- The test-control surface is e2e-only and secret-gated (`x-test-control-secret`); it must not be
  enabled in production.
- Resumable (tus) uploads on prod depend on the tusd prod deploy.

## 0.3.0 — Animal Future 2026-04-24 Readiness (2026-04-24)

The first public-event release: everything needed for the Animal Future live show on 2026-04-24,
bundling the post-streaming consolidation (admin polish, playout channel architecture, identity,
access model, community and moderation groundwork, streaming account connect, notifications, the
email harness) with the event-enabling scope (landing-page redesign, mobile navigation and
responsive overhaul, design-system foundation and adoption, chat presence and reactions,
notification inbox, live-page polish, uploads hardening, patron badges).

### Streaming + playout

- Playout channel architecture phases 1–3 (ingest, queue, orchestrator, Liquidsoap integration),
  playout retry with metadata autofill, admin review fixes and the admin playout page.
- Dynamic Liquidsoap config generation and a 256k audio playout bump.
- Streaming account connect (Twitch and YouTube OAuth start/callback with auto-created simulcast
  destinations).
- Live-page controls on hover, theater mode with Escape exit, mini-player channel preservation and
  tab-bar hide in theater.

### Content + uploads

- Resumable uploads via tus: a tusd sidecar with `@uppy/tus` v5, dual-Uppy-instance routing,
  canonical-path rename on post-finish and an orphan-cleanup job. Upload editing overhauled
  (media clear, thumbnail replace, publish flow).
- `s3-storage.upload` streams through `@aws-sdk/lib-storage` instead of buffering whole files.
- Content detail with audio, video and written viewers under the new design system.

### Creators + access

- Creator lifecycle status and admin CRUD, an admin creators data table, the access model and the
  invite flow; team-member roles with manage-area gating for non-admin members.
- Invite email URLs use `getFrontendBaseUrl()` (they previously carried the API hostname in prod),
  whose fallback port moved from `:3001` to `:3080`.

### Identity + auth

- Social login identity: Google, Apple, Twitch and Mastodon, with per-instance dynamic Mastodon
  app registration and an SSRF guard on `instanceDomain` (rejects IPs, localhost and internal
  TLDs); the "set up S/NC login" prompt flow.

### Community + chat

- Chat moderation (ban, timeout, slow mode, word filters), chat presence, message reactions, the
  chat user card, patron badges, notifications with an inbox and preferences UI.
- Chat moderation REST endpoints now require the moderator role (the WebSocket path already did);
  notification `actionUrl` is restricted to relative paths to close an open-redirect surface.

### Design system + UX

- Design-system foundation (Ark UI primitives, Lucide icons, shared component conventions, token
  restructuring) and its adoption across content, creators, admin, live and landing.
- Mobile navigation redesign, responsive overhaul with responsive images, and the landing-page
  redesign with the "Coming Up" event row.

### Security hardening shipped with the release

- Emissions endpoints require authentication and the stakeholder role (they were public).
- Email templates escape user-controlled creator names and content titles.
- The creator profile child route's `head()` no longer clobbers the parent's dynamic title.
- The event form no longer forces `visibility` to `public` for existing show-type events on edit.

### Deploy notes

- Set `CORS_ORIGIN` to the web origin and `BETTER_AUTH_URL` to the API hostname; configure a real
  SMTP relay (Mailpit is dev-only); provision Garage and tusd credentials and the tusd container;
  and supply the OAuth credentials in use (Twitch, YouTube, Google, Apple, Mastodon).
- Known gaps at release, tracked for design work: network authentication for the tusd hooks,
  timing-safe and prod-required verification of the playout track-event callback, and ownership
  re-checks on S3 multipart sign-part / list-parts / abort.

## 0.2.0 — Streaming Goes Live (March 2026)

The platform's streaming-capable state, shipped on SRS + Liquidsoap + FFmpeg + pg-boss. Per-phase
implementation detail lives in Git history; this is the epoch-level record.

### Shipped

- Live page (phase 2) and the swap to SRS as the streaming server (phase 3): RTMP ingest, HLS
  delivery and multi-channel support.
- SRS HTTP callbacks and stream sessions (phase 4), with callback authentication.
- The playout pipeline (phase 5): Liquidsoap as the always-on playout engine, dynamic
  configuration, presigned-URL playout, on-demand playlist reload and a TV-model broadcast channel;
  a VOD recording spike.
- Channels (phase 5a) and the chat MVP (phase 6).
- Simulcast destination management for creators (forwarding to external platforms).
- The global player (Vidstack) and media streaming; content-management redesign, content-route
  separation, upload integration and a simplified MKV ingest.
- The pipeline foundation: PostgreSQL job queue, object storage and media processing.

### Decisions promoted from this epoch

- SRS as the streaming server (not MediaMTX or Owncast), pg-boss as the job queue (no new
  infrastructure), Vidstack as the web player (Video.js v10 as migration watch target), the
  TV-model playout architecture, and Liquidsoap as the playout engine. Each is recorded with its
  rejected alternatives in `.research/analysis/positions/`.

## 0.1.0 — Platform Foundation (March 2026)

The initial shipped foundation before the streaming overhaul. Per-phase implementation detail
lives in Git history; this is the epoch-level record.

### Shipped

- Authentication and sessions, role assignment, the creator entity with team membership and
  lifecycle, content publishing (audio, video, written) with draft and publish, inline editing and
  the upload manager.
- Calendar and events with projects: event categorization, project timeline and tasks, the
  creator events manage tab, date and time pickers, patron badges and the creators listing.
- Garage S3 object storage with presigned uploads (replacing direct server uploads).
- Navigation architecture, the structured logging foundation (Pino) and the first deploy.

### Decisions promoted from this epoch

- Garage as S3-compatible object storage alongside Seafile, and the context-shell navigation
  pattern for internal areas (admin, creator manage, governance).
