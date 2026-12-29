# S/NC

A worker-cooperative content publishing platform. Creators publish video, audio, and written content behind a subscription gate, sell merchandise via a headless Shopify storefront, embed Bandcamp players, and offer bookable creative services — all governed democratically by cooperative members.

Built as an alternative to extractive platforms.

**Live:** [s-nc.org](https://s-nc.org)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **API** | [Hono](https://hono.dev) on Node.js 24+ with OpenAPI 3.1 docs |
| **Frontend** | [TanStack Start](https://tanstack.com/start) (React 19, SSR, file-based routing) |
| **Database** | [PostgreSQL 16](https://www.postgresql.org/) via [Drizzle ORM](https://orm.drizzle.team) |
| **Job Queue** | [pg-boss](https://github.com/timgit/pg-boss) — queued jobs (media processing, playout) on the existing PostgreSQL, no extra infra (see [docs/job-queues.md](docs/job-queues.md)) |
| **Auth** | [Better Auth](https://www.better-auth.com) (email/password, multi-role) |
| **Payments** | [Stripe](https://stripe.com) (subscriptions, checkout, webhooks) |
| **Merch** | [Shopify Storefront API](https://shopify.dev/docs/api/storefront) (headless) |
| **Streaming** | [SRS](https://ossrs.io) (RTMP ingest, HLS delivery, multi-channel) + [Liquidsoap](https://www.liquidsoap.info) (playout engine, scheduled programming) — see [docs/streaming.md](docs/streaming.md) |
| **Media** | [imgproxy](https://imgproxy.net) (on-the-fly image derivatives) · FFmpeg (transcode, thumbnails via pg-boss jobs) · [Vidstack](https://vidstack.io) (web player) · [Uppy](https://uppy.io) + tus (resumable uploads) |
| **PDF** | Playwright Chromium (server-rendered press PDFs — `browser-pdf` service) |
| **UI Primitives** | [Ark UI](https://ark-ui.com) (headless, accessible) wrapped by ~20 shared primitives in `apps/web/src/components/ui/` (dialog, select, menu, tabs, toast, field, …) |
| **Validation** | [Zod 4](https://zod.dev) (API + shared), [zod/mini](https://zod.dev) (frontend) |
| **Testing** | [Vitest](https://vitest.dev), [Testing Library](https://testing-library.com), [Playwright](https://playwright.dev) (e2e) |
| **Object Storage** | [Garage](https://garagehq.deuxfleurs.fr) (S3-compatible, production) |
| **Email (dev)** | [Mailpit](https://mailpit.axllent.org) — SMTP capture inbox, nothing real is delivered |
| **Logging** | [pino](https://getpino.io) (structured JSON, request-scoped via hono-pino) — see [docs/logging.md](docs/logging.md) |
| **Styling** | CSS Modules + design tokens — one-owner token files composed by `apps/web/src/styles/tokens/index.css` (spine + per-unit voices, light/dark modes) |
| **Package Manager** | [Bun](https://bun.sh) 1.3+ with workspaces |
| **Reverse Proxy** | [Caddy](https://caddyserver.com) (dev + production) |

## Repository Structure

```
snc/
├── apps/
│   ├── api/                  # Hono API server
│   │   ├── src/
│   │   │   ├── app.ts        # Hono instance, middleware, route registration
│   │   │   ├── index.ts      # Server entry point, graceful shutdown
│   │   │   ├── config.ts     # Zod-validated env config (60+ fields)
│   │   │   ├── auth/         # Better Auth instance, role service, OIDC seeding
│   │   │   ├── db/           # Drizzle connection + schema definitions
│   │   │   ├── email/        # SMTP sending, templates, unsubscribe links
│   │   │   ├── lib/          # Shared helpers (cursor, file utils, OpenAPI errors)
│   │   │   ├── logging/      # Structured pino logger
│   │   │   ├── middleware/    # Auth, CORS, error handling, rate limiting, request logging
│   │   │   ├── routes/       # Domain-grouped route handlers
│   │   │   ├── scripts/      # Seed scripts (admin, demo data)
│   │   │   ├── services/     # Business logic by domain (Stripe, Shopify, SRS/Liquidsoap playout,
│   │   │                 #   pg-boss media jobs, browser-pdf press exports, chat moderation,
│   │   │                 #   emissions, creators, editorial, channels; playout/ for queues)
│   │   │   └── storage/      # Pluggable StorageProvider (local or S3)
│   │   ├── tests/            # API tests
│   │   └── drizzle/          # SQL migrations
│   ├── e2e/                  # Playwright end-to-end tests
│   └── web/                  # TanStack Start frontend
│       ├── src/
│       │   ├── routes/       # File-based routes
│       │   ├── components/   # React components by domain
│       │   ├── config/       # Navigation links + route config
│       │   ├── contexts/     # Audio player + upload contexts
│       │   ├── hooks/        # Shared hooks (pagination, auth, media, forms)
│       │   ├── lib/          # API clients, auth, formatting utilities
│       │   └── styles/       # Global CSS + shared CSS modules
│       └── tests/            # Web tests
├── packages/
│   └── shared/               # Zod schemas, types, error classes, Result<T,E>
│       ├── src/
│       └── tests/
├── deploy/                   # Example production configs (Caddy, systemd)
├── docs/                     # Platform documentation
├── docker-compose.yml        # Dev service stack: PostgreSQL, Garage S3, SRS, Liquidsoap, Mailpit, imgproxy, tusd, Caddy
├── ecosystem.config.cjs      # PM2 process config
├── tsconfig.json             # Root TypeScript config
├── Caddyfile.dev             # Dev reverse proxy (localhost ports)
├── .env.example              # Environment template
├── AGENTS.md                 # Agent door: stack, commands, coding conventions, NextUp substrate
└── CHANGELOG.md              # What shipped in each release
```

CI workflows live at `.forgejo/workflows/`. `test-and-build.yml` runs on pushes and pull requests to `main` (and manual dispatch) with no secrets required; deploy workflows (`deploy-prod.yml`, `deploy-demo.yml`) are manual-dispatch and environment-specific, requiring Forgejo secrets to be configured.

## Prerequisites

- **Node.js** >= 24.0.0
- **Bun** >= 1.3.0
- **Docker** (the dev service stack: PostgreSQL, Garage S3, SRS, Liquidsoap, imgproxy, Mailpit, tusd and Caddy)
- **Caddy** needs no host install: it runs as a compose service and is the unified `:3080` entry point (without it, the API is on `:3000` and web on `:3001`)
- **NextUp** (`nextup`) — the project's work-tracking CLI; every commit is preceded by `nextup validate` (see `AGENTS.md`)

Dev services run under **PM2** (`pm2 status` / `pm2 logs api|web`); `bash scripts/dev/start-dev.sh` boots everything idempotently (pre-commit hooks + Caddy + docker stack + Garage init + PM2 servers). Dev email is captured by Mailpit at `http://localhost:8025` — nothing real is delivered.

## Getting Started

**Fastest path: open in the Dev Container** (VS Code → "Reopen in Container"). The
[devcontainer](.devcontainer/devcontainer.json) installs every prerequisite, `nextup` included,
scaffolds `.env` with a fresh auth secret, and boots the full service stack — git hooks included —
via [scripts/dev/start-dev.sh](scripts/dev/start-dev.sh) — when it finishes, `pm2 status` shows
the API and web servers running. (Playwright browsers for the e2e suite install on demand:
`bash scripts/dev/install-e2e-browsers.sh`.) The manual steps below are for setups outside
the container.

### 1. Install dependencies

```bash
bun install
```

### 1b. Install the git hooks

```bash
bash scripts/dev/install-git-hooks.sh
```

Commits run the checks in [.pre-commit-config.yaml](.pre-commit-config.yaml): gitleaks for
secrets, the doc-link check for Markdown, and whitespace and file hygiene. The script installs
`pre-commit` for your user when it is missing and is safe to re-run; `bash scripts/dev/start-dev.sh`
runs it for you. If your Python refuses `pip --user` installs, install pre-commit yourself first
(`pipx install pre-commit`, `brew install pre-commit` or your package manager).

### 1c. Install NextUp

```bash
bash scripts/dev/install-nextup.sh
```

[scripts/dev/install-nextup.sh](scripts/dev/install-nextup.sh) installs the static Linux x86_64 release of
the pinned `nextup` version — checked against the checksum published beside it — into
`/usr/local/bin` (through sudo when needed), or `~/.local/bin` when it cannot. On another platform,
build it from a NextUp source checkout instead. It is safe to re-run: a `nextup` of the pinned
version already on PATH is left alone.

### 2. Start the dev service stack

```bash
docker compose up -d
```

This starts the whole dev stack, not only PostgreSQL: PostgreSQL 16 (`snc-postgres` on port 5432 with user `snc`, password `snc`, database `snc`), Garage S3, SRS, Liquidsoap, Mailpit, imgproxy, tusd and the Caddy reverse proxy.

### 3. Configure environment

```bash
cp .env.example .env
```

`.env.example` is a complete dev configuration — it already carries the Garage S3, imgproxy,
Mailpit and streaming settings the compose stack provides — so the only value left to fill in is
the auth secret. `DATABASE_URL` and `BETTER_AUTH_SECRET` are the only variables you must fill in;
every other key comes from the template or defaults in `apps/api/src/config.ts`. Keep the
template's `SRS_CALLBACK_SECRET` line if you trim the file: the API refuses to start without it
unless `NODE_ENV=development`.

Image derivatives (responsive thumbnails, avatars and banners) are on by default: `IMGPROXY_URL`
points the API at the compose `snc-imgproxy` service on `http://localhost:8081`, which reads the
`snc-storage` bucket directly, so the default expects `STORAGE_TYPE=s3`. The URLs are unsigned
because dev sets no signing pair — `IMGPROXY_KEY` and `IMGPROXY_SALT` stay commented out, and the
API refuses to start in production without them. Remove the `IMGPROXY_URL` line to switch
derivatives off: the API then omits the responsive image objects and the web falls back to the
legacy API image routes.

```bash
# Auth — generate a secret with: openssl rand -base64 32
BETTER_AUTH_SECRET=<your-32+-char-secret>

# Stripe (optional) — get from https://dashboard.stripe.com/apikeys
# Subscription/billing features return 503 when not set. The rest of the app works.
# STRIPE_SECRET_KEY=sk_test_...
# STRIPE_WEBHOOK_SECRET=whsec_...

# Shopify (optional) — get from Shopify Admin → Apps → Headless
# Merch features return 503 when not set. The rest of the app works.
# SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
# SHOPIFY_STOREFRONT_TOKEN=your_storefront_access_token
```

The frontend reads `VITE_API_URL` from `apps/web/.env.local` (defaults to `http://localhost:3000` if not set):

```bash
# apps/web/.env.local (optional)
VITE_API_URL=http://localhost:3000
```

### 3b. Bootstrap Garage

```bash
bash scripts/dev/init-garage.sh
```

Garage needs a one-time bootstrap — cluster layout, the `snc-storage` bucket and the API keys that `.env.example` refers to — before the API can store anything. The script reads the S3 credentials from `.env` and is safe to re-run. `bash scripts/dev/start-dev.sh` runs it for you.

### 4. Run database migrations

```bash
bun run --filter @snc/api db:migrate
```

### 4b. Seed demo data (optional)

To populate the database with demo creators, content, users, and subscription plans:

```bash
bun run --filter @snc/api seed:demo
```

This creates five demo users — `admin@snc.demo` (admin), `maya@snc.demo` (admin and stakeholder), `jordan@snc.demo` and `sam@snc.demo` (stakeholders), and `pat@snc.demo` (a registered user with no platform role) — all with the password `password123`, plus sample creators, content, subscription plans, services, bookings, emissions and notifications. It also seeds three public calendar events dated 5, 12 and 21 days ahead of the run (refreshed on every re-run), so the landing page's "Coming Up" section has content. It is useful for seeing the full app working. Skip this if you prefer to start with an empty database and seed manually (see [Seeding Data](#seeding-data) below).

To verify that the required demo admin roles and creator profiles are present without re-seeding or generating media:

```bash
bun run --filter @snc/api seed:demo --check
```

### 5. Start development servers

Caddy already runs as part of the compose stack (step 2), so only the two dev servers are left:

```bash
# Terminal 1: API server (port 3000)
bun run --filter @snc/api dev

# Terminal 2: Web server (port 3001)
bun run --filter @snc/web dev
```

Or start API + web together with `bun run dev`. `bash scripts/dev/start-dev.sh` is the all-in-one alternative: it installs the git hooks, brings the docker stack up, bootstraps Garage and starts the PM2-managed dev servers. `bun run start` brings the compose stack up, installs dependencies, migrates, and starts the dev servers in one command (it still needs `.env` configured first, and it does not bootstrap Garage — run `bash scripts/dev/init-garage.sh` once afterwards).

The API runs with `--watch` for automatic restarts. The web server uses Vite HMR. Caddy routes `/api/*` and `/health` to the API, `/uploads/*` to tusd (resumable uploads) and `/live/*.m3u8` / `/live/*.ts` to SRS; everything else goes to the web server. The same proxy fronts the PM2 `web-staging` server on `:3082`, the local target of the e2e suite.

### 6. Verify it's working

- **App**: http://localhost:3080 (through Caddy — use this in the browser)
- **API health**: http://localhost:3080/health (or directly at http://localhost:3000/health)
- **API docs**: http://localhost:3000/api/docs (Scalar UI — direct access)
- **OpenAPI spec**: http://localhost:3000/api/openapi.json

## Running Tests

```bash
# All unit tests: workspaces, contained worker, then repository script tests
bun run test:unit

# Only the repository script tests (scripts/tests)
bun run test:scripts

# Only the contained template-render supervisor tests (no Docker required)
bun run test:template-render

# By workspace (the API has no bare `test` script)
bun run --filter @snc/api test:unit
bun run --filter @snc/web test
bun run --filter @snc/shared test

# API integration tests (real PostgreSQL + Garage; dev stack must be running)
bun run --filter @snc/api test:integration

# Watch mode
bun run --filter @snc/api test:unit -- --watch
```

`bun run test:unit` runs the suites one after another and fails if any of them failed; a failing
suite does not stop the ones after it, so one red workspace cannot hide another.

Unit tests mock all external services (Stripe, Shopify, database). No running services are needed.

E2E tests use Playwright against a running dev environment. Install browsers first (one-time):

```bash
bash scripts/dev/install-e2e-browsers.sh
bun run --filter @snc/e2e test
```

## Available Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start API + web dev servers |
| `bun run test:unit` | Run every unit suite (workspaces + worker + script tests); fails if any failed |
| `bun run test:scripts` | Run the repository script tests under `scripts/tests` |
| `bun run test:template-render` | Run the template-render supervisor tests without Docker |
| `bun run build` | Build all workspaces |
| `bun run typecheck` | TypeScript type checking |
| `bun run lint` | Lint all workspaces (via `tsc --noEmit`) |
| `bun run --filter @snc/api db:generate` | Generate new Drizzle migration |
| `bun run --filter @snc/api db:migrate` | Apply pending migrations |
| `bun run --filter @snc/api db:encrypt-simulcast-keys -- [--apply \| --check]` | Report, encrypt, or verify the third-party simulcast stream keys stored in the database (dry run by default; see [docs/streaming.md](docs/streaming.md)) |

## Environment Variables Reference

### Required

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Auth secret, min 32 characters (`openssl rand -base64 32`). Also derives the email unsubscribe-token and mailing-list confirmation-token keys, each under its own HKDF domain: rotating it invalidates unsubscribe and confirmation links already sent (see [docs/email.md](docs/email.md)) |

### Optional (with defaults)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | API server port |
| `LOG_LEVEL` | `info` | pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`) |
| `LAUNCH_MODE` | `full` | API launch surface (`full` or `minimal`). Minimal returns 404 for `/api/uploads/*`, `/api/chat/*` and `/api/tusd/*`; pair it with the web build's `VITE_LAUNCH_MODE` |
| `CORS_ORIGIN` | `http://localhost:3080` | Allowed CORS origin(s), comma-separated. The first is the web address embedded in emails (invite and unsubscribe links). Loopback origins are refused in production |
| `BETTER_AUTH_URL` | `http://localhost:3080` | Auth service base URL; loopback origins are refused in production |
| `STORAGE_TYPE` | `local` | Storage backend (`local` or `s3`) |
| `STORAGE_LOCAL_DIR` | `./uploads` | Upload directory for local storage |
| `S3_ENDPOINT` | — | S3-compatible endpoint URL (required when `STORAGE_TYPE=s3`) |
| `S3_REGION` | `garage` | S3 region |
| `S3_BUCKET` | — | S3 bucket name |
| `S3_ACCESS_KEY_ID` | — | S3 access key |
| `S3_SECRET_ACCESS_KEY` | — | S3 secret key |
| `GARAGE_ADMIN_TOKEN` | — | Garage Admin API token; explicit in dev and required at startup in production |
| `IMGPROXY_URL` | — | imgproxy base URL (imgproxy disabled without it); `.env.example` sets it to the compose service (`http://localhost:8081`), so image derivatives are on in dev |
| `IMGPROXY_KEY` | — | Hex-encoded imgproxy HMAC key; required with `IMGPROXY_SALT` when imgproxy is enabled in production. Unset in dev, where URLs are unsigned |
| `IMGPROXY_SALT` | — | Hex-encoded imgproxy HMAC salt; required with `IMGPROXY_KEY` when imgproxy is enabled in production |
| `IMGPROXY_ALLOWED_SOURCES` | `s3://snc-storage/` in `.env.example` | imgproxy source allowlist; set to `s3://<bucket>/` for the deployment's bucket so the proxy cannot fetch arbitrary sources |
| `STRIPE_SECRET_KEY` | — | Stripe API key (billing returns 503 without it) |
| `STRIPE_WEBHOOK_SECRET` | — | Stripe webhook secret (billing returns 503 without it) |
| `SHOPIFY_STORE_DOMAIN` | — | Shopify `.myshopify.com` domain (merch returns 503 without it) |
| `SHOPIFY_STOREFRONT_TOKEN` | — | Shopify Storefront API token (merch returns 503 without it) |
| `SRS_API_URL` | — | SRS streaming server API URL (e.g., `http://srs-ip:1985`) |
| `SRS_HLS_URL` | — | SRS HLS base URL (e.g., `https://stream.s-nc.tv/live`) |
| `PLAYOUT_STREAM_KEY` | — | Stream key for Liquidsoap playout (validated by `on_publish` callback) |
| `PLAYOUT_CALLBACK_SECRET` | — | Bearer secret for Liquidsoap callbacks and control calls; min 32 characters and required at startup in production |
| `SIMULCAST_ENCRYPTION_KEY` | — | AES-256 key that encrypts third-party simulcast stream keys at rest: exactly 32 bytes as 64 hex characters or canonical base64/base64url (`openssl rand -hex 32`); required at startup in production. Development and test fall back to a key derived from `BETTER_AUTH_SECRET`; any other environment logs a startup warning without it. See [docs/streaming.md](docs/streaming.md) |
| `BANDSINTOWN_APP_ID` | — | Platform fallback Bandsintown API key for creators who have not stored a per-artist key; creators pull their live dates from Bandsintown (see [docs/bandsintown.md](docs/bandsintown.md)) |
| `BANDSINTOWN_ENCRYPTION_KEY` | — | AES-256 key that encrypts stored per-artist Bandsintown keys: exactly 32 bytes as 64 hex characters or canonical base64/base64url (`openssl rand -hex 32`); anything else is refused at startup. Unset, a key is derived from `SIMULCAST_ENCRYPTION_KEY`, or from `BETTER_AUTH_SECRET` outside production, so rotating that secret makes stored Bandsintown keys unreadable until they are re-entered |
| `LIQUIDSOAP_API_URL` | — | Liquidsoap control API URL |
| `LIQUIDSOAP_RTMP_URL` | `rtmp://snc-liquidsoap:1936/live/stream` | Liquidsoap RTMP ingest URL |
| `SRS_CALLBACK_SECRET` | — | Shared secret for SRS HTTP callback authentication; min 32 characters and required at startup unless `NODE_ENV=development` |
| `TUSD_HOOK_SECRET` | — | Shared secret tusd appends to its hook URL; required in production for resumable uploads |
| `MEDIA_TEMP_DIR` | `/tmp/snc-media` | Temp directory for media processing jobs |
| `MEDIA_FFMPEG_CONCURRENCY` | `2` | Max parallel FFmpeg processes for job queue |
| `PHOTO_WORKER_URL` | — | Authenticated LAN photo-worker bridge URL; photo dispatch returns 503 without it |
| `PHOTO_WORKER_SECRET` | — | HMAC secret for the photo-worker bridge; min 32 characters and required when the URL is set |
| `PHOTO_WORKER_WALL_SECONDS` | `120` | Maximum supervised worker-attempt duration (10–600 seconds) |
| `PHOTO_WORKER_LOCK_TIMEOUT_S` | `30` | Bounded worker lock wait; must be less than the wall deadline |
| `PHOTO_WORKER_ALLOW_INSECURE_HTTP` | `false` | Production-only opt-in for HTTP over an encrypted private LAN; HTTPS is otherwise required |
| `FEDERATION_DOMAIN` | `s-nc.org` | ActivityPub federation domain |
| `SEAFILE_OIDC_CLIENT_ID` | — | Seafile OIDC client ID (OIDC provider inactive without it) |
| `SEAFILE_OIDC_CLIENT_SECRET` | — | Seafile OIDC client secret |
| `SMTP_HOST` | — | SMTP server (email features degrade gracefully without it) |
| `SMTP_PORT` | `587` | SMTP port |
| `SMTP_USER` | — | SMTP username |
| `SMTP_PASS` | — | SMTP password |
| `EMAIL_FROM` | `S/NC <noreply@s-nc.org>` | Sender address for outbound email |
| `STUDIO_INQUIRY_EMAIL` | — | Email address for studio client inquiries |
| `STUDIO_FREE_DEMO_ENABLED` | `true` | Toggle the free-demo promotional question on the studio intake form |
| `FOUNDER_SUBSCRIPTION_ENABLED` | `true` | Runtime switch for new Founder Supporter checkouts; `GET /api/subscriptions/founder/config` reports it and existing Founders keep their badge and preference editor either way |
| `FEATURE_SUBSCRIPTION`, `FEATURE_MERCH`, `FEATURE_BOOKING`, `FEATURE_EMISSIONS` | `true` | Feature flags for unshipped domains; the web reads the matching `VITE_FEATURE_*` variables — see [Feature Flags](docs/feature-flags.md) |
| `FEATURE_FEDERATION` | `false` | ActivityPub federation flag, off until configured |
| `VITE_API_URL` | `http://localhost:3000` | API URL for the frontend (in `apps/web/.env.local`) |

## API Endpoints

Outside production the API serves an OpenAPI 3.1 document at `/api/openapi.json` and renders it with Scalar at `/api/docs`. Key endpoint groups:

| Group | Base Path | Auth | Description |
|-------|-----------|------|-------------|
| Health | `GET /health`, `GET /api/health` | Public | Health check |
| Auth | `/api/auth/*` | Public | Sign up, sign in, sign out (Better Auth) |
| Me | `GET /api/me`, `/api/me/founder` | Authenticated | Current user + session + roles + patron/Founder status; the caller's Founder preference and contribution history |
| Admin | `/api/admin/*` | Admin | User management, role assignment |
| Mailing list | `/api/mailing-list/*` | Public | Double-opt-in signup and confirmation (the signed link is the credential) |
| Admin mailing list | `/api/admin/mailing-list/*` | Admin | Subscriber list and counts, active-only CSV export, unsubscribe, erasure |
| Admin founders | `/api/admin/founders` | Admin | Founder Supporter list with preference counts and contribution totals |
| Content | `/api/content/*` | Mixed | CRUD, upload, feed, media streaming |
| Creators | `/api/creators/*` | Mixed | Profiles, avatar/banner, team members, events |
| Projects | `/api/projects/*` | Mixed | Creator project/series management |
| Calendar | `/api/calendar/*` | Stakeholder | Cooperative calendar, event types, iCal feed |
| Subscriptions | `/api/subscriptions/*` | Mixed | Plans, checkout, cancel; the pay-what-you-want Founder checkout; the always-mounted `/founder/config` |
| Webhooks | `POST /api/webhooks/stripe` | Stripe signature | Payment event processing: dedupe and every handler write commit in one transaction, so a failed handler leaves the event for Stripe to retry |
| Merch | `/api/merch/*` | Public | Product listing, detail, checkout |
| Bookings | `/api/bookings/*` | Mixed | Services, booking requests, review |
| Dashboard | `/api/dashboard/*` | Stakeholder | Revenue, subscribers, bookings KPIs |
| Studio | `/api/studio/*` | Mixed | Public studio intake config & client inquiry form (rate-limited), plus stakeholder/admin triage inbox |
| Emissions | `/api/emissions/*` | Stakeholder | Carbon tracking and reporting |
| Streaming | `/api/streaming/*` | Mixed | Stream status, SRS callbacks, stream keys, simulcast targets |
| Playout | `/api/playout/*` | Admin | Scheduled programming: channels, queues, editorial control (channel callbacks use a shared secret; creator routes live under `/api/creator/playout/*`) |
| Chat | `/api/chat/*` | Mixed | WebSocket live chat for streams |
| Federation | `/` (`/ap/*`, `/.well-known/*`) | Public | ActivityPub federation endpoints |
| Upload | `/api/uploads/*` | Authenticated | Presigned and multipart upload handling |

Subscriptions and webhooks, merch, bookings (and the `/studio` marketing placeholder), emissions and federation are feature-flagged: their routes are mounted only while the flag is on and return 404 otherwise. Studio intake (`/api/studio/*`, `/studio/inquire`, and `/studio/inquiries`) always mounts. See [Feature Flags](docs/feature-flags.md).

## User Roles

Platform roles are assigned via the `user_roles` join table. Users without a role are registered users; paying users with an active subscription are patrons. "Creator" is an entity type, not a role — users participate in creator teams (see [Creators](docs/creators.md)).

| Role | Capabilities |
|------|-------------|
| `stakeholder` | Cooperative member — access dashboard, calendar, revenue, booking management |
| `admin` | User management, role assignment, platform administration |

## Seeding Data

After migrations, the database is empty. To test the full flow:

### Subscription plans

Create Products and Prices in the [Stripe Dashboard](https://dashboard.stripe.com), then insert them:

```sql
INSERT INTO subscription_plans (id, name, type, interval, price_cents, currency, stripe_price_id, active)
VALUES
  (gen_random_uuid(), 'All Access Monthly', 'platform', 'month', 999, 'usd', 'price_xxx', true),
  (gen_random_uuid(), 'All Access Yearly', 'platform', 'year', 9999, 'usd', 'price_yyy', true);
```

### Services

```sql
INSERT INTO services (id, name, description, pricing_info, active, sort_order)
VALUES
  (gen_random_uuid(), 'Recording Session', 'Professional studio recording.', '$50/hour', true, 1),
  (gen_random_uuid(), 'Mixing & Mastering', 'Full mix and master.', '$200/track', true, 2),
  (gen_random_uuid(), 'Label Services', 'Distribution and licensing.', 'Contact for pricing', true, 3);
```

## Stripe Webhook Testing

To test webhooks locally, install the [Stripe CLI](https://stripe.com/docs/stripe-cli) and forward events:

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

The webhook handler processes these events:
- `checkout.session.completed` and `checkout.session.async_payment_succeeded` (fixed-plan subscriptions and Founder contributions)
- `checkout.session.async_payment_failed` (logged)
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid` (renewals; month-2+ Founder renewals are added to the contribution ledger)
- `invoice.payment_failed`

A monthly Founder checkout reads the live subscription from Stripe before the database transaction opens; if that read fails the webhook answers 502 without recording the event, so Stripe's retry records the subscription's true state rather than an assumed one.

## Shopify Merch Setup

Merch is optional. To enable it:

1. Set `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_STOREFRONT_TOKEN` in `.env`
2. In Shopify Admin, tag products with `snc-creator:<userId>` to associate them with creators
3. Set the `vendor` field to the creator's display name

Without Shopify credentials, the merch endpoints return 503 "MERCH_NOT_CONFIGURED" — the rest of the app works normally.

## Project Conventions

- **Named exports only** — no default exports
- **Strict TypeScript** — `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`
- **File naming** — `kebab-case.ts` (e.g., `booking-form.tsx`, `content.routes.ts`)
- **Error handling** — Typed `AppError` subclasses, `Result<T, E>` for service functions
- **CSS** — CSS Modules with the one-owner design-token system (`apps/web/src/styles/tokens/`, composed via `tokens/index.css`; spine + per-unit voice tokens, light/dark modes)
- **Validation** — Zod schemas on every route handler via `validator` (`apps/api/src/lib/validator.ts`, which wraps hono-openapi's validator so failures raise a typed `ValidationError`); `zod/mini` on the frontend
- **Testing** — Vitest with fixture factories (`makeMock*` pattern), mocked external services

See [AGENTS.md](./AGENTS.md) for the full coding conventions reference.

## Architecture Notes

- **Monorepo** — Bun workspaces, no Turborepo/Nx. Root scripts run across all packages.
- **Shared package** — `@snc/shared` contains all Zod schemas, TypeScript types, error classes, and the `Result<T, E>` type. Both API and web import from it for end-to-end type safety.
- **Storage abstraction** — The `StorageProvider` interface supports local filesystem (dev) and S3-compatible storage (production) without changing route handlers.
- **Content gating** — `checkContentAccess()` middleware enforces 5 priority rules (public, unauth, owner bypass, active subscription, reject) for subscription-based access control.
- **Cursor pagination** — Keyset pagination via base64-encoded cursors, with a reusable `useCursorPagination<T>` hook on the frontend.
- **No external charting library** — The dashboard revenue chart is pure CSS.

## Platform Documentation

Domain-specific documentation lives in `docs/`:

| Document | Description |
|----------|-------------|
| [Architecture](docs/architecture.md) | System trust boundaries, service topology, and PII data flows; pair with the external surface map before every release |
| [External Routing and Attack-Surface Map](docs/external-surface-map.md) | Complete configured Caddy and mounted API routing, caller trust tiers, rate limits, feature gates, private control planes, and pre-release inspection checklist |
| [Admin](docs/admin.md) | User management and role assignment |
| [Auth](docs/auth.md) | Authentication, sessions, OIDC provider, roles |
| [Calendar](docs/calendar.md) | Cooperative calendar, iCal feed |
| [Content](docs/content.md) | Publishing lifecycle, storage backends, access gating |
| [Creators](docs/creators.md) | Creator profiles, team membership |
| [Direction](docs/direction.md) | What the platform is for, who uses it, and the Now / Next / Later horizons |
| [Email](docs/email.md) | Sending, marketing vs transactional classification, one-click unsubscribe, the double-opt-in mailing list |
| [Feature Flags](docs/feature-flags.md) | Domain-level feature flag system |
| [Job Queues](docs/job-queues.md) | pg-boss background jobs (media processing, playout) |
| [Logging](docs/logging.md) | Structured logging conventions |
| [Backup and Recovery](docs/ops/backup-and-recovery.md) | Operations runbook: backup schedule, RPO/RTO targets, restore procedures, post-restore erasure replay, restore-test log |
| [Incident Response](docs/ops/incident-response.md) | Operations runbook: roles, severity, playbooks, forensic preservation, breach notification decision tree |
| [Access and Vendor Register](docs/ops/access-and-vendor-register.md) | Operations runbook: privileged access inventory, quarterly review, offboarding, third-party register |
| [Data and Log Inventory](docs/ops/data-and-log-inventory.md) | Operations runbook: records of processing, log and key inventories, remediation SLA, risk register, privacy-request log |
| [Compliance Control Register](docs/ops/compliance-control-register.md) | Living Phase 2 register: status, evidence, and pickup/reopen triggers for all 154 controls |
| [PCI SAQ A Compliance](docs/ops/pci-saq-a-compliance.md) | Operations runbook: Stripe Checkout scope, payment-page CSP/script inventory, quarterly ASV scans, annual SAQ A and AOC evidence |
| [DPIAs and Data Protection Risk Assessments](docs/ops/dpia-and-risk-assessments.md) | Operations runbook: GDPR/Colorado triggers, assessment template, review and retention, supervised-minors launch gate |
| [Host Hardening and Log Shipping](docs/ops/host-hardening-and-log-shipping.md) | Operations runbook: Proxmox/LXC CIS baseline, separate Loki/rsyslog sink, tamper alerts, shared/edge rate-limiter migration |
| [Streaming](docs/streaming.md) | SRS + Liquidsoap streaming/playout architecture |
| [Mark Usage](docs/mark-usage.md) | S/NC logo mark: provisional usage rules (clear-space, variants, min-size) |
| [UX Decisions](docs/ux-decisions.md) | How UX tradeoffs get surfaced and decided |
| [Changelog](CHANGELOG.md) | What shipped in each release |

## License

Code and scripts are licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-or-later).

Documentation (README, AGENTS.md, and other written materials) is licensed under [Creative Commons Attribution-ShareAlike 4.0 International](LICENSE-DOCS) (CC BY-SA 4.0).
