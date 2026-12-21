---
id: "w3gap404-minimal-production-launch-mode-and-zero-friction-mailing-list"
title: "Minimal production launch mode and zero-friction mailing list"
created: "2026-12-21T12:00:25Z"
updated: "2026-12-21T15:32:19Z"
tags: ["design-review","security"]
surfaces: ["code","schema","api","ui","e2e","docs"]
stage: "implementing"
release: "0.5.0"
kind: "feature"
domain: ["community","studio","ops"]
---
# Minimal production launch mode and zero-friction mailing list

## Intent

Pare down the Production (`s-nc.org`) public surface to a small, honest launch footprint so the refreshed look and feel, Studio client interest form (`/studio/inquire`), and mailing-list capture can ship while the legal entity and bank account are being finalized — without deleting or breaking any full-platform functionality on Demo (`demo.s-nc.org`) or local development, where founders continue iterating on copy and features.

## Acceptance

- **A1 — Launch-mode configuration (`minimal` vs `full`, fail-closed):** A single build/runtime mode switch (`VITE_LAUNCH_MODE`, defaulting to `full` only when unset or empty, accepting `"full"` or `"minimal"`, and failing fast on any unrecognized value) controls the pared-down public surface. `.forgejo/workflows/deploy-prod.yml` validates and writes `VITE_LAUNCH_MODE` (`vars.PROD_LAUNCH_MODE || 'minimal'`), sources `.env` explicitly before `bun run build`, and verifies the deployed `/about` redirect in minimal mode; `.forgejo/workflows/deploy-demo.yml` sets `VITE_LAUNCH_MODE='full'`. No full-platform routes, APIs, or components are removed.
- **A2 — Minimal-mode routing, metadata, and navigation chrome:** When `VITE_LAUNCH_MODE=minimal`:
  - `/feed`, `/creators` (index listing), `/live`, `/about`, `/merch`, and `/pricing` redirect cleanly to `/`.
  - `/studio` redirects cleanly to `/studio/inquire`.
  - Direct links remain active: `/` (launch landing page), `/studio/inquire`, `/mailing-list/confirm`, `/emissions`, `/privacy`, `/unsubscribe`, `/creators/$handle/press`, and `/join/$handle`, along with internal/authenticated surfaces (`/login`, `/register`, `/forgot-password`, `/studio/inquiries`, `/admin/*`, `/manage/*`, `/settings/*`, and Seafile OIDC).
  - Minimal `/` `head()` description and share image (`/og/launch.png`) carry no premature `"platform cooperative"` claim.
  - Desktop top navigation shows only minimal public links (`Studio Inquiry` → `/studio/inquire`, `Emissions` → `/emissions`, plus `Log in` / user menu without `Sign up`); the mobile bottom tab bar is hidden while keeping minimal links reachable in the header; the footer shows `Emissions · Privacy` (omitting `About`) alongside copyright and license links.
- **A3 — Shared "What we offer" section and temporary launch landing page:**
  - A shared `"What we offer"` component organized into three operator-authored subsections — **For fans**, **For creators**, and **For industry professionals** — renders on both the `minimal`-mode landing page (`/`) and the `full`-mode `/about` page (preserving Demo's current `/about` incorporation copy).
  - In `minimal` mode, `/` renders the operator-authored pre-incorporation About summary, the `"What we offer"` section, a `"Work with S/NC"` CTA to `/studio/inquire`, and the mailing-list signup form, skipping full-platform loader fetches (`creators`, `content`, `plans`, `streaming`, `events`).
- **A4 — Double-opt-in mailing-list schema, consent history, and public API:**
  - New `mailing_list_subscribers` table and append-only `mailing_list_consent_events` table in Drizzle schema with a `drizzle-kit`-generated migration (`pending` → `active` → `unsubscribed` state invariants enforced by DB constraints, normalized unique `lower(email)` index, and versioned consent events referencing `PRIVACY_POLICY_VERSION` bumped to `2026-12-21` and `CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION` in `@snc/shared`).
  - Public `POST /api/mailing-list/subscribe` (rate-limited, strict Zod validation, explicit literal `consent: true`, concurrency-safe, uniform `201 { submitted: true }` with zero enumeration and zero mutation of already-active rows, sending a signed 48-hour double-opt-in confirmation email with resend cooldown and without echoing anonymous `name`) and `POST /api/mailing-list/confirm` (`Cache-Control: no-store`, explicit confirmation via `/mailing-list/confirm`, never mutating on `GET`).
  - Signed one-click unsubscribe (`v: 2` domain-separated token in `unsubscribe-token.ts`) handled by `/api/email/unsubscribe` (RFC 8058 + JSON) and `/unsubscribe` (including `admin@s-nc.org` recovery on expired links), opting out **both** account notification emails and the mailing list matched by normalized email in one transaction so "Unsubscribe from all emails" is true across both stores.
- **A5 — Admin mailing-list management and CSV export:**
  - Admin-only API endpoints (`GET /api/admin/mailing-list`, `GET /api/admin/mailing-list/export`, `POST /api/admin/mailing-list/:id/unsubscribe`, `DELETE /api/admin/mailing-list/:id`) and `/admin/mailing-list` UI view showing status counts (`active`, `pending`, `unsubscribed`), paginated subscribers, admin unsubscribe/erasure actions, and an active-only CSV export (`Cache-Control: no-store`, RFC 4180 + formula-injection safe, including a freshly signed per-row `unsubscribeUrl` for campaign sends).
- **A6 — Launch landing mailing-list UI and Privacy Policy update:**
  - Accessible form on the `minimal`-mode landing page capturing name, email, and required consent checkbox (linking to `/privacy` and using the shared consent text constant), guiding subscribers to check their email to confirm, plus `/mailing-list/confirm` confirmation route.
  - Updated `/privacy` policy copy (operator-approved) covering mailing-list collection, retention, and opt-out/deletion, aligned with bumped `PRIVACY_POLICY_VERSION = "2026-12-21"`.
- **A7 — Verification and documentation:**
  - Passing `@snc/shared`, `@snc/api` (unit + live PostgreSQL integration), `@snc/web` (including `color-leaks`), migration validation, Playwright E2E checks covering double-opt-in subscribe → confirm → admin list/CSV/unsubscribe/delete → unified email unsubscribe and minimal-mode routing/metadata/chrome, plus updated `docs/feature-flags.md` documenting `VITE_LAUNCH_MODE`.

## Boundaries

- **Demo stays full:** `deploy-demo.yml` and local dev continue running the full platform (`VITE_LAUNCH_MODE=full`), including `/about` with its current incorporation wording plus the new shared `"What we offer"` section.
- **Out of scope here:** Multi-channel cadence/SMS preferences, `/join` preference expansion, and Studio inquiry → pre-filled follower account handoff remain in the parked backlog item `dh01frcm` (*Platform updates zine signup and /join follow preference expansion*).
- **No premature legal claims on Prod:** `/about` is intentionally redirected to `/` in `minimal` mode because the Colorado LCA/PBC incorporation details are not yet filed; the temp Prod landing page uses only accurate pre-incorporation copy.
- **Operator copy dependency:** The final wording for the temp Prod **About summary** and the three **"What we offer"** subsections (**For fans**, **For creators**, **For industry professionals**) is being authored by the operator. `designing` and its cross-family `design` review can proceed immediately; the UI copy slice incorporates the operator's approved wording before closing.

## Context

- Operator decision (2026-12-21): pare down `s-nc.org` to a minimal launch footprint (landing page + `/studio/inquire` + zero-friction mailing list + `/emissions` + `/privacy` + direct EPK/join links + `/admin`) so `0.5.0` visual polish and studio intake can ship while legal entity incorporation and banking are finalized, while keeping `demo.s-nc.org` as the full platform for founder copy iteration.
- Related items: `npw6hzvb` (UAT `release/0.5.0` on Demo and ship `v0.5.0` to Production), `dh01frcm` (parked zine/cadence/SMS follow preference expansion).

## Design

### Outcome and constraints

Ship a pared-down Production launch surface (`s-nc.org`) while keeping Demo (`demo.s-nc.org`) and local development as the full platform. No existing full-platform route, API, or component is deleted; opening the full site on Production later requires only changing `PROD_LAUNCH_MODE` to `full`. All operator-authored copy (2026-12-21) is fixed verbatim below and uses no em dashes.

#### Approved operator copy

- **Temp Prod landing (`/` in `minimal` mode):**
  - Heading (`<h1>`): `Signal to Noise Collective`
  - About summary: `Signal to Noise Collective is a cooperatively-run community of workers, artists, and supporters striving to define a more virtuous industry for creative arts. We offer recording, production, and artist support services while we build out an independent, ad-free platform to connect creators directly with fans.`
  - Minimal SEO / OG description (no premature cooperative-entity claim): `A cooperatively-run community of workers, artists, and supporters offering recording, production, and artist support services.`
  - Studio CTA heading: `Work with S/NC` · button: `Start a Studio Inquiry` → `/studio/inquire`
  - Mailing-list heading: `Stay in the loop` · subtext: `Get occasional updates on S/NC releases, studio news, and our platform launch.`
  - Consent text (`mailing-list-v1` in `@snc/shared`): `I agree to receive occasional email updates from Signal to Noise Collective. See our ` + link(`privacy policy` → `/privacy`) + `.`
- **Shared `"What we offer"` section (rendered on both `minimal` `/` and `full` `/about`):**
  - Heading (`<h2>`): `What we offer`
  - `For fans`: `An open and honest platform for following artists, a transparent way to support the creative work that S/NC is involved in, events, and content.`
  - `For creators`: `Studio and artist services including recording, mixing, and mastering, physical release support, independent publishing, and video and audio production.`
  - `For industry professionals`: `Freelance work with a pathway to cooperative membership, collaborators, merch, and events.`
- **Privacy Policy additions (`/privacy`, operator-accepted 2026-12-21, bumps `PRIVACY_POLICY_VERSION` to `"2026-12-21"`):**
  - Under **What we collect**: `Mailing list: Your name, email address, and a timestamped record of your consent and unsubscribe history when you sign up for S/NC updates.`
  - Under **Retention, choices, and deletion**: include `mailing list` alongside `account, follow, and studio inquiry records`.

---

### Architectural alternatives and chosen mechanisms

1. **Launch-mode switch: fail-closed `VITE_LAUNCH_MODE` vs. new per-domain `FEATURE_*` flags**
   - *Rejected:* Adding per-domain `FEATURE_*` flags for shipped domains (`feed`, `creators`, `live`, `about`, `studio`) violates `docs/feature-flags.md`, ripples across API config/fixtures, and risks gating direct-link `/creators/$creatorId/press` and `/join/$handle`.
   - *Chosen:* A single web-only `LaunchMode = "full" | "minimal"` parsed by `parseLaunchMode(raw)` in `@snc/shared`. Absent or empty string defaults to `"full"` (local dev ergonomics); `"full"` and `"minimal"` are accepted; **any other value throws immediately** so a typo such as `Minimal` can never fail open and publish `/about` on Production. `.forgejo/workflows/deploy-prod.yml` validates `LAUNCH_MODE` (`minimal` or `full`) before patching `.env`, explicitly runs `set -a; source .env; set +a` before `bun run build` (matching `deploy-demo.yml`), and runs a post-deploy check verifying `/about` redirects and `/` renders `"Work with S/NC"` without `"Limited Cooperative Association"` when `LAUNCH_MODE=minimal`. `.forgejo/workflows/deploy-demo.yml` writes `VITE_LAUNCH_MODE='full'`.

2. **Double opt-in (operator-selected Option A) vs. single opt-in**
   - *Rejected:* Single opt-in allows third parties or typos to add or reactivate addresses without mailbox ownership.
   - *Chosen:* Double opt-in (`pending` → `active` → `unsubscribed`). Submitting the form creates/reuses a `pending` row (or leaves an `unsubscribed` row `unsubscribed` until confirmed), records an append-only `'requested'` consent event, and sends a signed 48-hour confirmation email (throttled by a 5-minute resend cooldown and omitting the anonymous `name` from the email body/subject so S/NC mail cannot be abused as a phishing relay). Clicking the link opens `/mailing-list/confirm?token=...` (GET never mutates, defeating mail-scanner auto-clicks), where clicking `"Confirm subscription"` calls `POST /api/mailing-list/confirm` to flip the subscriber to `active` and append a `'confirmed'` consent event. Submitting an already-`active` email is a strict no-op (no field overwrite, no email sent, same `201 { submitted: true }` response — zero enumeration).

3. **Unified "Unsubscribe from all emails" (`v: 1` + `v: 2`) and campaign opt-out lifecycle**
   - *Rejected:* Siloed opt-out where `v: 1` only stops account notifications and `v: 2` only stops mailing-list emails would make the existing "Unsubscribe from all emails" promise false for users present in both tables. Also, omitting an opt-out URL from the CSV export leaves external campaign sends without a per-recipient unsubscribe link.
   - *Chosen:* Extend `apps/api/src/lib/unsubscribe-token.ts` with a domain-separated `v: 2` mailing-list token (`{ v: 2, kind: "mailing_list", sid: subscriberId, iat, exp }`, 90-day TTL, opaque UUID only — never email) alongside existing `v: 1` user tokens (`{ kind: "user", userId, expiresAt }`). `POST /api/email/unsubscribe` (RFC 8058 one-click + JSON from `/unsubscribe`) executes a single transaction that opts out **both** stores matched by normalized email (`lower(email)`): disabling `notification_preferences` + appending `consent_log` if a `users` row matches, AND setting `status = 'unsubscribed'` + appending `mailing_list_consent_events` if a `mailing_list_subscribers` row matches.
   - The admin CSV export (`GET /api/admin/mailing-list/export`, `Cache-Control: no-store`, `active` subscribers only) includes a freshly signed `unsubscribeUrl` column per row (`buildUnsubscribePageUrl(signMailingListUnsubscribeToken(row.id, config))`) so campaigns sent from the export carry a working 90-day opt-out link; the admin UI labels the export as sensitive. Admin routes also provide `POST /api/admin/mailing-list/:id/unsubscribe` and `DELETE /api/admin/mailing-list/:id` for manual opt-out/erasure requests, and `/unsubscribe`'s invalid/expired message directs account-less subscribers to `admin@s-nc.org`.

4. **Append-only consent history & concurrency safety**
   - Keep `mailing_list_subscribers` as the current-state projection and record every state transition (`requested`, `confirmed`, `unsubscribed`, `admin_unsubscribed`) in an append-only `mailing_list_consent_events` table. Never overwrite prior consent/withdrawal evidence.
   - Concurrency-safe subscribe invariant (no 500 on simultaneous first-time submits, at most one confirmation email per cooldown window): inside a transaction, execute `INSERT INTO mailing_list_subscribers (...) ON CONFLICT (lower(email)) DO NOTHING RETURNING id`. If a row is returned, this request won first-insert (`shouldSendConfirm = true`, append `'requested'`). If nothing is returned, `SELECT ... FOR UPDATE` on `lower(email)`: if `status === 'active'`, no-op (`shouldSendConfirm = false`); if `status` is `'pending'` or `'unsubscribed'` and cooldown elapsed (`lastConfirmationSentAt` null or older than 5 min), update `lastConfirmationSentAt = now()`, append `'requested'`, set `shouldSendConfirm = true` (never mutating `name` or `status` until confirmation).

5. **Direct-link preservation on `/creators/*` & claim-free minimal share image**
   - Place the minimal-mode `beforeLoad` redirect strictly on `apps/web/src/routes/creators/index.tsx` (not parent `/creators/$creatorId.tsx`), keeping `/creators/$creatorId/press` and `/creators/$creatorId/manage` reachable by direct link.
   - Add a claim-free `launch` card to `scripts/generate-og.mjs` emitting `apps/web/public/og/launch.png` (`S/NC` · `"Signal to Noise Collective"` · `"Recording, production, and artist support services"`, no `"platform cooperative"` text) and serve it as the default OG/Twitter card in `__root.tsx` and `index.tsx` when `isMinimalLaunchMode()`.

---

### Contracts, artifact homes, and invariants

#### 1. Shared package (`@snc/shared`)

- `packages/shared/src/features.ts`:
  - Export `LAUNCH_MODES = ["full", "minimal"] as const`, `type LaunchMode = (typeof LAUNCH_MODES)[number]`, and fail-closed `parseLaunchMode(raw: string | undefined): LaunchMode` (`undefined | ""` → `"full"`, `"full"` → `"full"`, `"minimal"` → `"minimal"`, anything else throws `Error`).
- `packages/shared/src/consent.ts`:
  - Bump `PRIVACY_POLICY_VERSION = "2026-12-21"`.
  - Export `CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION = "mailing-list-v1"` and add its segmented entry to `CONSENT_TEXT_REGISTRY`.
- `packages/shared/src/mailing-list.ts` (re-exported from `packages/shared/src/index.ts`):
  - `MAILING_LIST_STATUSES = ["pending", "active", "unsubscribed"] as const`, `type MailingListStatus`.
  - `MAILING_LIST_CONSENT_EVENT_TYPES = ["requested", "confirmed", "unsubscribed", "admin_unsubscribed"] as const`.
  - `MAILING_LIST_CONSENT_SOURCES = ["web_subscribe", "email_confirm", "one_click_unsubscribe", "web_unsubscribe", "admin"] as const`.
  - `MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS = 48`.
  - `SubscribeMailingListSchema`: `{ name: z.string().trim().min(1).max(200), email: z.string().trim().email().max(254), consent: z.literal(true), policyVersion: z.literal(PRIVACY_POLICY_VERSION), consentTextVersion: z.literal(CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION) }`.
  - `SubscribeMailingListResponseSchema`: `{ submitted: z.literal(true) }`.
  - `ConfirmMailingListSchema`: `{ token: z.string().min(1).max(2048) }`, `ConfirmMailingListResponseSchema`: `{ confirmed: z.literal(true) }`.
  - `ListMailingListQuerySchema`: `{ status: z.enum(["active", "pending", "unsubscribed", "all"]).default("active"), limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().optional() }`.
  - `MailingListSubscriberItemSchema`, `ListMailingListResponseSchema`: `{ items, nextCursor, counts: { active, pending, unsubscribed, total } }`.

#### 2. Database schema & migration (`apps/api/src/db/schema/mailing-list.schema.ts`)

Generated strictly via `bun run --filter @snc/api db:generate` (never hand-written SQL):

- Table `mailing_list_subscribers`:
  - `id` (`text` PK), `email` (`text` notNull), `name` (`text` notNull), `status` (`text` notNull default `'pending'`), `confirmedAt` (`timestamp` tz), `unsubscribedAt` (`timestamp` tz), `lastConfirmationSentAt` (`timestamp` tz), `createdAt` (`timestamp` tz notNull defaultNow), `updatedAt` (`timestamp` tz notNull defaultNow).
  - `uniqueIndex("mailing_list_subscribers_lower_email_uidx").on(sql`lower(${table.email})`)`
  - `index("mailing_list_subscribers_status_created_idx").on(table.status, table.createdAt, table.id)`
  - `check("mailing_list_subscribers_status_check", sql`status IN ('pending', 'active', 'unsubscribed')`)`
  - `check("mailing_list_subscribers_state_timestamps_check", sql`(status = 'pending' AND confirmed_at IS NULL AND unsubscribed_at IS NULL) OR (status = 'active' AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL) OR (status = 'unsubscribed' AND unsubscribed_at IS NOT NULL)`)`
- Table `mailing_list_consent_events`:
  - `id` (`text` PK), `subscriberId` (`text` notNull references `mailing_list_subscribers.id` `onDelete: "cascade"`), `eventType` (`text` notNull), `policyVersion` (`text` notNull), `consentTextVersion` (`text`), `source` (`text` notNull), `createdAt` (`timestamp` tz notNull defaultNow).
  - `index("mailing_list_consent_events_sub_created_idx").on(table.subscriberId, table.createdAt, table.id)`
  - `check` constraints on `event_type` and `source`.

#### 3. API tokens, services, routes, email, and security (`apps/api/`)

- `apps/api/src/lib/unsubscribe-token.ts`:
  - Keep `v: 1` user token signing (`signUnsubscribeToken`) unchanged; add `signMailingListUnsubscribeToken(subscriberId, source, nowMs?)` (`v: 2`, `{ v: 2, kind: "mailing_list", sid, iat, exp }`).
  - `verifyUnsubscribeToken` returns `Result<VerifiedUnsubscribeToken, InvalidUnsubscribeTokenError>` where `VerifiedUnsubscribeToken` is `{ kind: "user", userId, expiresAt } | { kind: "mailing_list", subscriberId, expiresAt }`.
- `apps/api/src/lib/mailing-list-confirm-token.ts`:
  - Domain-separated HKDF (`snc:mailing-list-confirm:salt:v1` / `snc:mailing-list-confirm:v1`), 48-hour TTL, payload `{ v: 1, sid, pv, cv, iat, exp }`, constant-time `timingSafeEqual` verification, uniform `InvalidMailingListConfirmTokenError` (400) with log-only `reason`.
- `apps/api/src/services/mailing-list.ts` (Hono-free, full JSDoc contracts, returns `Result<T, AppError>`):
  - `subscribeToMailingList(input, logger)`: concurrency-safe insert-or-do-nothing + locked read; 5-minute confirmation resend cooldown; best-effort confirmation email outside transaction omitting anonymous `name` (never fails HTTP 201 on SMTP outage; logs `subscriberId` only).
  - `confirmMailingListSubscription(token)`: verifies confirm token, locks subscriber row (`FOR UPDATE`), transitions `pending`/`unsubscribed` → `active` (idempotent if already `active`; 400 if row deleted), appends `'confirmed'` event carrying the token's `pv` and `cv`.
  - `listMailingListSubscribers(query)`: bounded columns, keyset pagination `(createdAt DESC, id DESC)`, concurrent grouped counts query via `Promise.all`.
  - `exportActiveMailingListCsv()`: bounded select of `status = 'active'` rows ordered by `confirmedAt DESC, id DESC`; generates freshly signed `unsubscribeUrl` per row (`buildUnsubscribePageUrl(signMailingListUnsubscribeToken(row.id, config))`); RFC 4180 CSV with formula-injection neutralization (`/^[\s]*[=+\-@\t\r]/` prefixed with `'`) for `name`, `email`, `confirmedAt`, `unsubscribeUrl`.
  - `adminUnsubscribeMailingListSubscriber(id)` and `adminDeleteMailingListSubscriber(id)`: 404 `NotFoundError` when missing; unsubscribe transitions to `unsubscribed` + appends `admin_unsubscribed` event; delete removes subscriber + cascades consent events.
- `apps/api/src/services/email-unsubscribe.ts`:
  - Unified transactional opt-out across both `users`/`notification_preferences`/`consent_log` and `mailing_list_subscribers`/`mailing_list_consent_events` matched by normalized email for both `v: 1` and `v: 2` tokens.
- Separate route modules mounted in `apps/api/src/app.ts` unconditionally:
  - `mailingListPublicRoutes` mounted at `/api/mailing-list` (`apps/api/src/routes/mailing-list.routes.ts`):
    - `POST /subscribe`: `rateLimiter({ windowMs: 60_000, max: getScopedRateLimitMax(config, 5) })`, `validator("json", SubscribeMailingListSchema)`, `201 { submitted: true }`.
    - `POST /confirm`: `noStore`, rate-limited (`getScopedRateLimitMax(config, 20)`), `validator("json", ConfirmMailingListSchema)`, `200 { confirmed: true }`.
  - `mailingListAdminRoutes` mounted at `/api/admin/mailing-list` (`apps/api/src/routes/admin-mailing-list.routes.ts`):
    - Every route chains `requireAuth`, `requireRole("admin")`.
    - `GET /` (paginated list + counts), `GET /export` (`text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="snc-mailing-list.csv"`, `Cache-Control: no-store`), `POST /:id/unsubscribe` (`200 { unsubscribed: true }`), `DELETE /:id` (`200 { deleted: true }`).
- `apps/api/src/routes/test-control.routes.ts` (e2e-only, already gated by `TEST_CONTROL_PROFILE=e2e` + `x-test-control-secret`):
  - Add `POST /mailing-list-tokens` taking `{ email }` and returning `{ subscriberId, confirmToken, unsubscribeToken }` so CI E2E (without SMTP/Mailpit) exercises real signed confirm + `/unsubscribe` + RFC 8058 endpoints end-to-end.
- `apps/api/src/email/templates.ts`:
  - Add `buildMailingListConfirmEmail({ confirmUrl })`: plain text + HTML, NO user-supplied name, clear instruction to confirm or ignore if unintended.
- **PII & logging invariants:** Never log raw email, name, confirm token, or unsubscribe token at `info`/`warn`; log only `subscriberId`, `event`, `source`, `applied`, and `ip`.

#### 4. Web launch mode, landing page, shared "What we offer", chrome, privacy, and admin UI (`apps/web/`)

- **Config & OG card:**
  - `apps/web/src/vite-env.d.ts`: add `readonly VITE_LAUNCH_MODE?: string;`.
  - `apps/web/src/lib/config.ts`: `export const LAUNCH_MODE: LaunchMode = parseLaunchMode(import.meta.env.VITE_LAUNCH_MODE);` and `export const isMinimalLaunchMode = (): boolean => LAUNCH_MODE === "minimal";`.
  - `scripts/generate-og.mjs`: add `launch` card generating `apps/web/public/og/launch.png`.
  - `apps/web/src/routes/__root.tsx`: select `/og/launch.png` as default `og:image`/`twitter:image` in `minimal` mode, hide `<BottomTabBar />` in `minimal` mode.
- **Minimal-mode redirects (`beforeLoad`, SSR + client):**
  - `feed.tsx`, `creators/index.tsx`, `live.tsx`, `about.tsx`, `merch/index.tsx`, `merch/$handle.tsx`, `pricing.tsx` → `if (isMinimalLaunchMode()) throw redirect({ to: "/" });`.
  - `studio.tsx` → `if (isMinimalLaunchMode()) throw redirect({ to: "/studio/inquire" });`.
  - Active direct routes untouched: `/`, `/studio/inquire`, `/mailing-list/confirm`, `/emissions`, `/privacy`, `/unsubscribe`, `/creators/$creatorId/press`, `/join/$handle`, `/login`, `/register`, `/forgot-password`, `/studio/inquiries`, `/admin/*`, `/manage/*`, `/settings/*`.
- **Shared `"What we offer"` (`apps/web/src/components/about/what-we-offer.tsx` + `.module.css`):**
  - Semantic tokens only; `<h2>What we offer</h2>` + three `<h3>` cards (`For fans`, `For creators`, `For industry professionals`). Rendered on `LaunchLanding` (`minimal` `/`) and `apps/web/src/routes/about.tsx` (`full` `/about`).
- **Temp launch landing & double-opt-in forms:**
  - `apps/web/src/routes/index.tsx`: in `minimal` mode, `loader` returns empty `LandingData`, `head()` emits minimal pre-incorporation description + `/og/launch.png`, component renders `<LaunchLanding />`.
  - `apps/web/src/components/landing/launch-landing.tsx` + `.module.css`: editorial layout (`max-width: 720px`) with `<h1>Signal to Noise Collective</h1>`, approved About summary, `<WhatWeOffer />`, `"Work with S/NC"` CTA → `/studio/inquire`, and `<MailingListSignupForm />`.
  - `apps/web/src/components/landing/mailing-list-signup-form.tsx` + `.module.css`: `zod/mini` validation, Name + Email + required Consent checkbox (`CONSENT_TEXT_REGISTRY[CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION]` linking to `/privacy`), posts to `/api/mailing-list/subscribe`, confirms with `"Check your email to confirm your subscription."` (`role="status"`).
  - `apps/web/src/routes/mailing-list/confirm.tsx` + `confirm.module.css`: reads `?token=...`, shows explicit `"Confirm subscription"` button calling `POST /api/mailing-list/confirm`, handles confirmed / invalid-or-expired / network-failure states cleanly (`robots: noindex`).
- **Chrome, Privacy Policy, Unsubscribe, Admin UI:**
  - `apps/web/src/config/navigation.ts` + `nav-bar.tsx` + `nav-bar.module.css`: in `minimal` mode, render `Studio Inquiry` (`/studio/inquire`) and `Emissions` (`/emissions`) and keep them visible on mobile widths since `BottomTabBar` is hidden.
  - `apps/web/src/components/layout/user-menu.tsx`: hide `Sign up` when logged out in `minimal` mode (keep `Log in`).
  - `apps/web/src/components/layout/footer.tsx` + `.module.css`: in `minimal` mode, show `Emissions · Privacy` (omit `About`) and drop mobile bottom-tab-bar padding.
  - `apps/web/src/routes/privacy.tsx`: add operator-approved Mailing list collection bullet + retention mention (displays bumped `PRIVACY_POLICY_VERSION = "2026-12-21"`).
  - `apps/web/src/routes/unsubscribe.tsx`: broaden copy to `"notification and mailing-list emails from S/NC"`, and add `mailto:admin@s-nc.org` recovery instructions on invalid/expired/missing-token states for account-less subscribers.
  - `apps/web/src/config/context-nav.ts` + `apps/web/src/routes/admin/mailing-list.tsx` + `.module.css`: add `"Mailing List"` tab to `ADMIN_NAV`, show status counts (`active`, `pending`, `unsubscribed`), status filter, paginated table, per-row `Unsubscribe` & `Delete` actions with confirmation, and `"Export active CSV"` button (labeled with sensitive-URL notice).
- **Deploy workflows & docs:**
  - `.forgejo/workflows/deploy-prod.yml`: validate `LAUNCH_MODE` (`minimal` or `full`, default `minimal`), write `VITE_LAUNCH_MODE`, explicitly `set -a; source .env; set +a` before `bun run build`, and add post-deploy check asserting `/about` redirects and `/` renders minimal copy when `LAUNCH_MODE=minimal`.
  - `.forgejo/workflows/deploy-demo.yml`: write `VITE_LAUNCH_MODE='full'`.
  - `docs/feature-flags.md`: document `VITE_LAUNCH_MODE` and fail-closed validation.

---

### Decomposition (child stories to carve after `design` review settles)

1. **Child Story 1 — Mailing-list schema, double-opt-in & unified-unsubscribe API, admin export, and test-control helper** (`kind = story`, `surfaces = [code, schema, api]`, `tags = [security]`)
   - Delivers **A1 (shared fail-closed `parseLaunchMode`)**, **A4**, **A5 (API)**, and shared/API unit + live PostgreSQL integration + migration tests.
   - Owns: `packages/shared/src/{features,consent,mailing-list,index}.ts`, `apps/api/src/db/schema/mailing-list.schema.ts` + generated migration, `apps/api/src/lib/{unsubscribe-token,mailing-list-confirm-token}.ts`, `apps/api/src/email/templates.ts`, `apps/api/src/services/{email-unsubscribe,mailing-list}.ts`, `apps/api/src/routes/{email-unsubscribe,mailing-list,admin-mailing-list,test-control}.routes.ts`, `apps/api/src/app.ts`, and their unit + live PostgreSQL integration tests.
2. **Child Story 2 — Minimal launch mode routing/chrome, claim-free OG card, shared What We Offer, launch landing + double-opt-in UI, privacy update, admin UI, deploy workflows, and docs** (`kind = story`, `surfaces = [code, ui, docs]`, `depends_on = Child 1`)
   - Delivers **A1 (web + deploy workflows)**, **A2**, **A3**, **A5 (admin UI)**, **A6**, and **A7 (web unit tests + `color-leaks` + docs)**.
   - Owns: `scripts/generate-og.mjs`, `apps/web/public/og/launch.png`, `apps/web/src/{vite-env.d.ts,lib/config.ts,config/navigation.ts,config/context-nav.ts}`, route `beforeLoad` guards (`feed`, `creators/index`, `live`, `about`, `studio`, `merch/index`, `merch/$handle`, `pricing`), `apps/web/src/components/about/what-we-offer.*`, `apps/web/src/components/landing/{launch-landing,mailing-list-signup-form}.*`, `apps/web/src/routes/{index,about,privacy,unsubscribe,__root,mailing-list/confirm,admin/mailing-list}.*`, `apps/web/src/components/layout/{nav-bar,user-menu,footer}.*`, `.forgejo/workflows/{deploy-prod,deploy-demo}.yml`, `docs/feature-flags.md`, and web unit tests.
3. **Child Story 3 — Playwright E2E coverage for double-opt-in mailing list and minimal launch mode** (`kind = story`, `surfaces = [e2e]`, `depends_on = Child 2`)
   - Delivers **A7 (E2E)**.
   - Owns: `apps/e2e/tests/mailing-list.spec.ts` (runs on full staging: subscribe → confirm via `/mailing-list/confirm` using `test-control` token → `/admin/mailing-list` list, CSV export with signed `unsubscribeUrl`, admin unsubscribe/delete → unified `/unsubscribe` & RFC 8058 round-trip, plus `/about` "What we offer") and `apps/e2e/tests/minimal-launch-mode.spec.ts` wired into its own single-worker Playwright project (`chromium-minimal`, `workers: 1`) in `apps/e2e/playwright.config.ts` spawning one dedicated `VITE_LAUNCH_MODE=minimal` Vite dev server (pointed at the running API via `VITE_API_URL` + `API_INTERNAL_URL`, excluded from `chromium` and `mobile` projects so only one server runs), asserting all redirects (`/feed`, `/creators`, `/live`, `/about`, `/merch`, `/pricing` → `/`; `/studio` → `/studio/inquire`), direct links (`/creators/$handle/press`, `/join/$handle`, `/studio/inquire`, `/mailing-list/confirm`, `/emissions`, `/privacy`, `/unsubscribe`), minimal `head()` description + `/og/launch.png` (no `"platform cooperative"`), minimal nav/footer/hidden bottom tab bar, and live landing-page mailing-list submission.

---

### Verification strategy

- **A1:** Unit tests for `parseLaunchMode` (`undefined`, `""`, `"full"`, `"minimal"`, throwing on `"Minimal"` / `"staging"` / `"true"`) and `apps/web/src/lib/config.ts`; explicit build/deploy validation in `deploy-prod.yml`.
- **A2:** Route unit tests verifying `beforeLoad` redirects in `minimal` mode and pass-through in `full` mode; `NavBar`/`UserMenu`/`Footer`/`BottomTabBar` unit tests in both modes; `chromium-minimal` Playwright spec proving real Chromium SSR + client redirects (including `/merch` and `/pricing`), active direct links, minimal metadata + `/og/launch.png`, and mobile chrome.
- **A3 & A6:** Unit tests for `<WhatWeOffer />`, `<LaunchLanding />`, `<MailingListSignupForm />` (refusal on unchecked consent, invalid email, API error, success confirmation), `/mailing-list/confirm` (confirm click, invalid/expired token, missing token), `/privacy` (version `2026-12-21` + mailing-list disclosure), `/unsubscribe` (broadened copy + `admin@s-nc.org` recovery), `color-leaks.test.ts`, plus desktop/mobile screenshot verification of minimal `/` and full `/about`.
- **A4:** Unit tests for `v: 1`/`v: 2` unsubscribe tokens and 48h confirm tokens (valid, tampered, expired, unsupported version, cross-domain rejection — confirm token rejected by unsubscribe verifier and vice versa); live PostgreSQL integration tests for `POST /api/mailing-list/subscribe` (new `pending`, concurrent duplicate first-time submit yielding zero 500 and at most one confirmation email, resend cooldown enforcement, active-row no-op without mutating `name` or re-sending email, refusal on `consent: false` / stale policyVersion / invalid email, rate limit), `POST /api/mailing-list/confirm` (`pending` → `active` + `'confirmed'` event, idempotent repeat, `unsubscribed` → re-confirmed `'active'`, deleted/invalid/expired 400), unified `POST /api/email/unsubscribe` (RFC 8058 + JSON for both `v: 1` and `v: 2` opting out both account preferences and mailing list in one transaction, append-only consent history preserved), and `bash apps/api/scripts/validate-migrations.sh`.
- **A5:** Live PostgreSQL integration tests for `GET /api/admin/mailing-list`, `GET /api/admin/mailing-list/export`, `POST /api/admin/mailing-list/:id/unsubscribe`, and `DELETE /api/admin/mailing-list/:id` asserting role-refusal matrix (unauthenticated `401`, regular user `403`, non-admin stakeholder `403`, admin `200`), accurate counts (`active`, `pending`, `unsubscribed`), active-only CSV export with working signed `unsubscribeUrl`, `Cache-Control: no-store`, RFC 4180 quoting, and formula-injection neutralization (`=cmd`, `+1`, `-1`, `@SUM`); unit tests for `/admin/mailing-list` UI.
- **A7:** Full NextUp checks (`tests`, `platform-lint`, `migrations`, `doc-links`, `integration`, `e2e`, `stage-isolation`) plus cross-family `design` and `closing` reviews.
