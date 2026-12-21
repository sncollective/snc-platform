---
id: "w3gap404-minimal-production-launch-mode-and-zero-friction-mailing-list"
title: "Minimal production launch mode and zero-friction mailing list"
created: "2026-12-21T12:00:25Z"
updated: "2026-12-21T12:15:00Z"
tags: ["design-review","security"]
surfaces: ["code","schema","api","ui","e2e","docs"]
stage: "designing"
release: "0.5.0"
kind: "feature"
domain: ["community","studio","ops"]
---
# Minimal production launch mode and zero-friction mailing list

## Intent

Pare down the Production (`s-nc.org`) public surface to a small, honest launch footprint so the refreshed look and feel, Studio client interest form (`/studio/inquire`), and mailing-list capture can ship while the legal entity and bank account are being finalized — without deleting or breaking any full-platform functionality on Demo (`demo.s-nc.org`) or local development, where founders continue iterating on copy and features.

## Acceptance

- **A1 — Launch-mode configuration (`minimal` vs `full`):** A single build/runtime mode switch (`VITE_LAUNCH_MODE`, defaulting to `full` when unset so local dev and Demo remain the full platform; set to `minimal` in `.forgejo/workflows/deploy-prod.yml`) controls the pared-down public surface. No full-platform routes, APIs, or components are removed.
- **A2 — Minimal-mode routing and navigation chrome:** When `VITE_LAUNCH_MODE=minimal`:
  - `/feed`, `/creators` (index listing), `/live`, `/about`, `/merch`, and `/pricing` redirect cleanly to `/`.
  - `/studio` redirects cleanly to `/studio/inquire`.
  - Direct links remain active: `/` (launch landing page), `/studio/inquire`, `/emissions`, `/privacy`, `/unsubscribe`, `/creators/$handle/press`, and `/join/$handle`, along with internal/authenticated surfaces (`/login`, `/register`, `/forgot-password`, `/studio/inquiries`, `/admin/*`, `/manage/*`, `/settings/*`, and Seafile OIDC).
  - Desktop top navigation shows only minimal public links (`Studio Inquiry` → `/studio/inquire`, `Emissions` → `/emissions`, plus auth/account controls); the mobile bottom tab bar is hidden so dead tabs are not exposed; the footer shows `Emissions · Privacy` (omitting `About`) alongside copyright and license links.
- **A3 — Shared "What we offer" section and temporary launch landing page:**
  - A shared `"What we offer"` component organized into three operator-authored subsections — **For fans**, **For creators**, and **For industry professionals** — renders on both the `minimal`-mode landing page (`/`) and the `full`-mode `/about` page (preserving Demo's current `/about` incorporation copy).
  - In `minimal` mode, `/` renders the operator-authored pre-incorporation About summary, the `"What we offer"` section, a direct CTA to `/studio/inquire`, and the mailing-list signup form, skipping unnecessary full-platform loader fetches (`creators`, `content`, `plans`, `streaming`, `events`).
- **A4 — Zero-friction mailing-list schema and public API:**
  - New `mailing_list_subscribers` table in Drizzle schema with a `drizzle-kit`-generated migration storing normalized email, name, versioned consent metadata (`PRIVACY_POLICY_VERSION` and a new `CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION` in `@snc/shared`), subscription status, and timestamps.
  - Public `POST /api/mailing-list/subscribe` endpoint (rate-limited, strict Zod input validation, explicit literal `consent: true` required, idempotent/re-subscribable without leaking whether an email was previously registered).
  - Authenticated/signed one-click unsubscribe path (RFC 8058 + `/unsubscribe` web confirmation) so subscribers can opt out cleanly without signing in and without unauthenticated email-guessing deletion.
- **A5 — Admin mailing-list view and CSV export:**
  - Admin-only API endpoint(s) and `/admin` UI view listing subscriber counts/entries and providing a CSV export (RFC 4180 compliant and CSV-formula-injection safe).
- **A6 — Launch landing mailing-list signup UI:**
  - Accessible form on the `minimal`-mode landing page capturing name, email, and required consent checkbox (linking to `/privacy` and using the shared consent text constant), with validation, pending state, clear confirmation state, and error handling.
- **A7 — Verification and documentation:**
  - Passing `@snc/shared`, `@snc/api` (unit + live PostgreSQL integration), `@snc/web` (including `color-leaks`), migration validation, Playwright E2E checks covering minimal-mode redirects + mailing-list signup, and updated `docs/feature-flags.md` documenting `VITE_LAUNCH_MODE`.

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

Ship a pared-down Production launch surface (`s-nc.org`) while keeping Demo (`demo.s-nc.org`) and local development as the full platform. No existing full-platform route, API, or component is deleted; switching Production to the full site later requires only setting a repository variable. All copy authored by the operator (2026-12-21) is fixed verbatim below and uses no em dashes.

#### Approved operator copy

- **Temp Prod landing (`/` in `minimal` mode):**
  - Heading (`<h1>`): `Signal to Noise Collective`
  - About summary: `Signal to Noise Collective is a cooperatively-run community of workers, artists, and supporters striving to define a more virtuous industry for creative arts. We offer recording, production, and artist support services while we build out an independent, ad-free platform to connect creators directly with fans.`
  - Studio CTA heading: `Work with S/NC` · button: `Start a Studio Inquiry` → `/studio/inquire`
  - Mailing-list heading: `Stay in the loop` · subtext: `Get occasional updates on S/NC releases, studio news, and our platform launch.`
  - Consent text (`mailing-list-v1` in `@snc/shared`): `I agree to receive occasional email updates from Signal to Noise Collective. See our ` + link(`privacy policy` → `/privacy`) + `.`
- **Shared `"What we offer"` section (rendered on both `minimal` `/` and `full` `/about`):**
  - Heading (`<h2>`): `What we offer`
  - `For fans`: `An open and honest platform for following artists, a transparent way to support the creative work that S/NC is involved in, events, and content.`
  - `For creators`: `Studio and artist services including recording, mixing, and mastering, physical release support, independent publishing, and video and audio production.`
  - `For industry professionals`: `Freelance work with a pathway to cooperative membership, collaborators, merch, and events.`

---

### Architectural alternatives and chosen mechanisms

1. **Launch-mode switch: single `VITE_LAUNCH_MODE` vs. new per-domain `FEATURE_*` flags**
   - *Rejected:* Adding five new `FEATURE_*` flags (`feed`, `creators`, `live`, `about`, `studio_marketing`) would violate `docs/feature-flags.md`'s rule that shipped domains carry no flags, pollute API config and every test fixture, and risk breaking direct-link `/creators/$creatorId/press` and `/join/$handle` routes.
   - *Chosen:* A single web-only `LaunchMode = "full" | "minimal"` parsed from `import.meta.env.VITE_LAUNCH_MODE` (absent/empty/unrecognized → `"full"`). Local dev and Demo stay `"full"`; `.forgejo/workflows/deploy-prod.yml` writes `VITE_LAUNCH_MODE` from `${{ vars.PROD_LAUNCH_MODE || 'minimal' }}` and `.forgejo/workflows/deploy-demo.yml` writes `VITE_LAUNCH_MODE='full'`. API routes remain mounted as configured by existing `FEATURE_*` flags so direct-link `/creators/$creatorId/press`, `/join/$handle`, `/studio/inquire`, `/studio/inquiries`, `/admin/*`, and Seafile OIDC keep working unchanged.

2. **Mailing-list unsubscribe: extending `unsubscribe-token.ts` (`v: 2`) vs. raw DB token + separate route**
   - *Rejected:* Storing a raw random unsubscribe token in `mailing_list_subscribers` and adding `/api/mailing-list/unsubscribe` would duplicate RFC 8058 form parsing, `Cache-Control: no-store`, rate limiting, and frontend confirmation state.
   - *Chosen:* Extend `apps/api/src/lib/unsubscribe-token.ts` with a versioned, domain-separated `v: 2` claim shape (`{ v: 2, kind: "mailing_list", sid: string, iat: number, exp: number }`, derived from the same HKDF key source, carrying only the opaque subscriber UUID and never an email address). Existing `v: 1` user tokens continue verifying identically. `verifyUnsubscribeToken` returns a discriminated union (`{ kind: "user", userId, expiresAt } | { kind: "mailing_list", subscriberId, expiresAt }`), and `apps/api/src/services/email-unsubscribe.ts` dispatches exhaustively via `switch` on `kind` to either the existing user-preference transaction or `unsubscribeMailingListSubscriber(subscriberId, source)`. Both RFC 8058 one-click `POST /api/email/unsubscribe` and the `/unsubscribe` confirmation page work for account emails and mailing-list subscribers with zero duplicated security surface.

3. **Duplicate subscribe & enumeration protection**
   - `POST /api/mailing-list/subscribe` normalizes email (`trim().toLowerCase()`) and upserts against the unique `lower(email)` index inside a transaction:
     - New address → insert `status = 'active'`, return `201 { subscribed: true }`, fire-and-forget best-effort confirmation email (with RFC 8058 `List-Unsubscribe` + `List-Unsubscribe-Post` headers and `/unsubscribe?token=...` link).
     - Previously `unsubscribed` address → update `status = 'active'`, refresh `name`, `consentTextVersion`, `policyVersion`, `subscribedAt = now()`, clear `unsubscribedAt` and `unsubscribeSource`, increment `resubscribedAt`/`updatedAt`, return `201 { subscribed: true }`, send confirmation email.
     - Already `active` address → update `name` / consent versions if changed, keep `status = 'active'`, return `201 { subscribed: true }` **without** re-sending the welcome email (prevents email-bombing an already-subscribed address while never revealing to callers whether the email already existed).

4. **Direct-link preservation on `/creators/*`**
   - `/creators/$creatorId.tsx` is the layout parent for `/creators/$creatorId/press` and `/creators/$creatorId/manage`. Putting the minimal-mode `beforeLoad` redirect strictly on `apps/web/src/routes/creators/index.tsx` (`/creators`) redirects the directory listing to `/` while preserving direct links to `/creators/$creatorId/press`, `/creators/$creatorId/manage`, and `/join/$handle`.

---

### Contracts, artifact homes, and invariants

#### 1. Shared package (`@snc/shared`)

- `packages/shared/src/features.ts`:
  - Export `LAUNCH_MODES = ["full", "minimal"] as const`, `type LaunchMode = (typeof LAUNCH_MODES)[number]`, and `parseLaunchMode(raw: string | undefined): LaunchMode` (`raw === "minimal" ? "minimal" : "full"`).
- `packages/shared/src/consent.ts`:
  - Export `CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION = "mailing-list-v1"` and add its segmented entry to `CONSENT_TEXT_REGISTRY` (`beforePrivacyPolicyLink: "I agree to receive occasional email updates from Signal to Noise Collective. See our "`, `privacyPolicyLinkText: "privacy policy"`, `afterPrivacyPolicyLink: "."`).
- `packages/shared/src/mailing-list.ts` (re-exported from `packages/shared/src/index.ts`):
  - `MAILING_LIST_STATUSES = ["active", "unsubscribed"] as const`, `type MailingListStatus`.
  - `MAILING_LIST_UNSUBSCRIBE_SOURCES = ["one_click_unsubscribe", "web_unsubscribe"] as const`, `type MailingListUnsubscribeSource`.
  - `SubscribeMailingListSchema`: `{ name: z.string().trim().min(1).max(200), email: z.string().trim().email().max(254), consent: z.literal(true), policyVersion: z.literal(PRIVACY_POLICY_VERSION), consentTextVersion: z.literal(CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION) }`.
  - `SubscribeMailingListResponseSchema`: `{ subscribed: z.literal(true) }`.
  - `ListMailingListQuerySchema`: `{ status: z.enum(["active", "unsubscribed", "all"]).default("active"), limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().optional() }`.
  - `MailingListSubscriberItemSchema` & `ListMailingListResponseSchema`: `{ items: MailingListSubscriberItem[], nextCursor: string | null, counts: { active: number, unsubscribed: number, total: number } }`.

#### 2. Database schema & migration (`apps/api/src/db/schema/mailing-list.schema.ts`)

Generated strictly via `bun run --filter @snc/api db:generate` (never hand-written SQL):

- Table `mailing_list_subscribers`:
  - `id`: `text("id").primaryKey()` (UUID via `randomUUID()`)
  - `email`: `text("email").notNull()` (stored trimmed + lowercased)
  - `name`: `text("name").notNull()`
  - `status`: `text("status").$type<MailingListStatus>().notNull().default("active")`
  - `consentTextVersion`: `text("consent_text_version").notNull()`
  - `policyVersion`: `text("policy_version").notNull()`
  - `subscribedAt`: `timestamp("subscribed_at", { withTimezone: true }).notNull().defaultNow()`
  - `unsubscribedAt`: `timestamp("unsubscribed_at", { withTimezone: true })`
  - `unsubscribeSource`: `text("unsubscribe_source").$type<MailingListUnsubscribeSource>()`
  - `createdAt`: `timestamp("created_at", { withTimezone: true }).notNull().defaultNow()`
  - `updatedAt`: `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()`
- Indexes & constraints:
  - `uniqueIndex("mailing_list_subscribers_lower_email_uidx").on(sql`lower(${table.email})`)`
  - `index("mailing_list_subscribers_status_created_idx").on(table.status, table.createdAt, table.id)`
  - `check("mailing_list_subscribers_status_check", sql`status IN ('active', 'unsubscribed')`)`
  - `check("mailing_list_subscribers_unsubscribed_state_check", sql`(status = 'active' AND unsubscribed_at IS NULL AND unsubscribe_source IS NULL) OR (status = 'unsubscribed' AND unsubscribed_at IS NOT NULL)`)`
  - `check("mailing_list_subscribers_unsubscribe_source_check", sql`unsubscribe_source IS NULL OR unsubscribe_source IN ('one_click_unsubscribe', 'web_unsubscribe')`)`

#### 3. API services, routes, email, and security (`apps/api/`)

- `apps/api/src/lib/unsubscribe-token.ts`:
  - Keep `signUnsubscribeToken(userId, source, nowMs?)` unchanged (`v: 1`).
  - Add `signMailingListUnsubscribeToken(subscriberId, source, nowMs?)` emitting `{ v: 2, kind: "mailing_list", sid: subscriberId, iat, exp }`.
  - Update `verifyUnsubscribeToken` to validate `v: 1` (`{ kind: "user", userId, expiresAt }`) and `v: 2` (`{ kind: "mailing_list", subscriberId, expiresAt }`). Reject unknown versions or mismatched shapes with `InvalidUnsubscribeTokenError("unsupported_version" | "malformed")`.
- `apps/api/src/services/mailing-list.ts` (imports nothing from Hono, full JSDoc contracts, returns `Result<T, AppError>`):
  - `subscribeToMailingList(input, logger)`: transactional upsert on `lower(email)` using `onConflictDoUpdate` (or `SELECT ... FOR UPDATE` inside transaction so concurrent identical submits never race a unique violation). Returns `{ subscriberId, sendWelcome }`. When `sendWelcome` is true, triggers best-effort confirmation email via `apps/api/src/email/send.ts` with RFC 8058 `List-Unsubscribe` + `List-Unsubscribe-Post` headers; email failure logs a warning with `subscriberId` only (never raw email/name) and never fails the HTTP 201.
  - `unsubscribeMailingListSubscriber(subscriberId, source)`: idempotent update setting `status = 'unsubscribed'`, `unsubscribedAt = now()`, `unsubscribeSource = source`, `updatedAt = now()` where `id = subscriberId AND status = 'active'`. Returns `{ subscriberId, applied: boolean }`.
  - `listMailingListSubscribers(query)`: bounded columns, keyset pagination `(createdAt DESC, id DESC)`, plus aggregated status counts via one grouped query (`Promise.all` with the page query).
  - `exportActiveMailingListCsv()`: selects active subscribers ordered by `subscribedAt DESC, id DESC` (explicit bounded columns `name, email, subscribedAt, policyVersion, consentTextVersion`), formats RFC 4180 CSV with formula-injection neutralization (prefix values matching `/^[\s]*[=+\-@\t\r]/` with `'`, then quote fields containing `"`, `,`, `\n`, `\r`).
- `apps/api/src/routes/mailing-list.routes.ts` (mounted at `/api/mailing-list` and `/api/admin/mailing-list` in `apps/api/src/app.ts` unconditionally — available in both `full` and `minimal` modes):
  - `POST /api/mailing-list/subscribe`: rate-limited (`windowMs: 60_000`, `max: getScopedRateLimitMax(config, 5)` so e2e profile works deterministically while prod stays strict), `validator("json", SubscribeMailingListSchema)`, `describeRoute`, returns `201 { subscribed: true }`.
  - `GET /api/admin/mailing-list`: `requireAuth`, `requireRole("admin")`, `validator("query", ListMailingListQuerySchema)`, returns `200 ListMailingListResponseSchema`.
  - `GET /api/admin/mailing-list/export`: `requireAuth`, `requireRole("admin")`, sets `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="snc-mailing-list.csv"`, `Cache-Control: no-store`.
- `apps/api/src/email/templates.ts`:
  - Add `buildMailingListWelcomeEmail({ name, unsubscribePageUrl, oneClickUnsubscribeUrl })` with plain-text + HTML body and RFC 8058 headers.
- **PII & logging invariants:**
  - Never log subscriber email, name, or signed unsubscribe token at `info` or `warn`; structured logs carry only `subscriberId`, `event`, `source`, `applied`, and `ip` where needed.
  - Unsubscribe endpoint keeps `Cache-Control: no-store` and uniform 400 error message on invalid/expired tokens.

#### 4. Web launch mode, landing page, shared "What we offer", chrome, and admin UI (`apps/web/`)

- **Config:**
  - `apps/web/src/vite-env.d.ts`: add `readonly VITE_LAUNCH_MODE?: string;`.
  - `apps/web/src/lib/config.ts`: export `LAUNCH_MODE: LaunchMode = parseLaunchMode(import.meta.env.VITE_LAUNCH_MODE)` and `isMinimalLaunchMode = (): boolean => LAUNCH_MODE === "minimal"`.
- **Minimal-mode redirects (`beforeLoad`, SSR + client):**
  - `apps/web/src/routes/feed.tsx`, `apps/web/src/routes/creators/index.tsx`, `apps/web/src/routes/live.tsx`, `apps/web/src/routes/about.tsx`, `apps/web/src/routes/merch/index.tsx`, `apps/web/src/routes/merch/$handle.tsx`, `apps/web/src/routes/pricing.tsx` → `if (isMinimalLaunchMode()) throw redirect({ to: "/" });`.
  - `apps/web/src/routes/studio.tsx` → `if (isMinimalLaunchMode()) throw redirect({ to: "/studio/inquire" });`.
  - Direct routes left untouched: `/studio/inquire`, `/emissions`, `/privacy`, `/unsubscribe`, `/creators/$creatorId/press`, `/join/$handle`, `/login`, `/register`, `/forgot-password`, `/studio/inquiries`, `/admin/*`, `/manage/*`, `/settings/*`.
- **Shared `"What we offer"` component (`apps/web/src/components/about/what-we-offer.tsx` + `.module.css`):**
  - Renders `<section>` with `<h2>What we offer</h2>` and a responsive 3-card/stack layout (`<h3>For fans</h3>`, `<h3>For creators</h3>`, `<h3>For industry professionals</h3>`) using semantic tokens only (`--color-bg-elevated`, `--color-border`, `--color-text`, `--color-text-muted`, `--font-display-showcase`).
  - Rendered on `apps/web/src/components/landing/launch-landing.tsx` (`minimal` `/`) and `apps/web/src/routes/about.tsx` (`full` `/about`, positioned between Philosophy and Cooperative Structure or right after Philosophy).
- **Temp launch landing page & mailing-list form:**
  - `apps/web/src/routes/index.tsx`: when `isMinimalLaunchMode()`, `loader` returns empty `LandingData` (zero API fetches) and component renders `<LaunchLanding />`.
  - `apps/web/src/components/landing/launch-landing.tsx` + `.module.css`: editorial single-column layout (`max-width: 720px`, matching `/about`, `/emissions`, `/privacy`) with `<header>` (`<h1>Signal to Noise Collective</h1>` + approved About summary), `<WhatWeOffer />`, `"Work with S/NC"` CTA card linking to `/studio/inquire`, and `<MailingListSignupForm />`.
  - `apps/web/src/components/landing/mailing-list-signup-form.tsx` + `.module.css`: `zod/mini` client validation, explicit `<label htmlFor>` on Name/Email/Consent, consent checkbox built from `CONSENT_TEXT_REGISTRY[CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION]` with `<Link to="/privacy">`, `POST /api/mailing-list/subscribe` via `apiMutate`, accessible `role="status"` confirmation + `role="alert"` error feedback.
- **Navigation chrome & footer in `minimal` mode:**
  - `apps/web/src/config/navigation.ts`: export `MINIMAL_NAV_LINKS` (`Studio Inquiry` → `/studio/inquire`, `Emissions` → `/emissions`) and select minimal vs. full in `NAV_LINKS` / `getNavLinks()`.
  - `apps/web/src/components/layout/nav-bar.tsx` + `.module.css`: in `minimal` mode, keep the two short nav links visible at mobile widths (since `BottomTabBar` is hidden).
  - `apps/web/src/components/layout/user-menu.tsx`: when logged out in `minimal` mode, show `Log in` only (hide `Sign up` so the mailing-list form stays the clear visitor CTA while `/register` remains directly reachable).
  - `apps/web/src/routes/__root.tsx`: render `<BottomTabBar />` only when `!isMinimalLaunchMode()`.
  - `apps/web/src/components/layout/footer.tsx` + `.module.css`: in `minimal` mode, render `Emissions · Privacy` (omit `About`) and drop the mobile bottom-tab-bar clearance padding.
- **Unsubscribe page copy (`apps/web/src/routes/unsubscribe.tsx`):**
  - Generalize confirmation copy from "go-live and new-content notification emails" to "notification and mailing-list emails from S/NC" so both account notification opt-outs and mailing-list opt-outs read accurately.
- **Admin Mailing List UI:**
  - Add `{ to: "/mailing-list", label: "Mailing List" }` to `ADMIN_NAV` in `apps/web/src/config/context-nav.ts`.
  - Create `apps/web/src/routes/admin/mailing-list.tsx` + `mailing-list.module.css`: displays active/unsubscribed/total counts, status filter (`active` / `unsubscribed` / `all`), cursor-paginated subscriber table (Name, Email, Status, Subscribed date, Policy version), and `"Export active CSV"` anchor/download button hitting `/api/admin/mailing-list/export`.
- **Deploy workflows & docs:**
  - `.forgejo/workflows/deploy-prod.yml`: add `LAUNCH_MODE: ${{ vars.PROD_LAUNCH_MODE || 'minimal' }}` and `set_env_line VITE_LAUNCH_MODE "$LAUNCH_MODE"`.
  - `.forgejo/workflows/deploy-demo.yml`: add `set_env_line VITE_LAUNCH_MODE "full"`.
  - `docs/feature-flags.md`: document `VITE_LAUNCH_MODE` (`full` vs `minimal`) alongside the feature flag registry.

---

### Decomposition (child stories to carve after `design` review settles)

1. **Child Story 1 — Mailing-list schema, shared contracts, subscribe/unsubscribe API, and admin export** (`kind = story`, `surfaces = [code, schema, api]`, `tags = [security]`)
   - Delivers **A1 (shared `LaunchMode`)**, **A4**, **A5 (API)**, and shared/API unit + live PostgreSQL integration + migration tests.
   - Owns: `packages/shared/src/{features,consent,mailing-list,index}.ts`, `apps/api/src/db/schema/mailing-list.schema.ts` + generated migration, `apps/api/src/lib/unsubscribe-token.ts`, `apps/api/src/email/templates.ts`, `apps/api/src/services/{email-unsubscribe,mailing-list}.ts`, `apps/api/src/routes/{email-unsubscribe,mailing-list}.routes.ts`, `apps/api/src/app.ts`, and their unit/integration tests.
2. **Child Story 2 — Minimal launch mode routing/chrome, shared What We Offer, launch landing + signup form, admin UI, deploy workflows, and docs** (`kind = story`, `surfaces = [code, ui, docs]`, `depends_on = Child 1`)
   - Delivers **A1 (web + deploy workflows)**, **A2**, **A3**, **A5 (admin UI)**, **A6**, and **A7 (web unit tests + `color-leaks` + docs)**.
   - Owns: `apps/web/src/{vite-env.d.ts,lib/config.ts,config/navigation.ts,config/context-nav.ts}`, route `beforeLoad` guards (`feed`, `creators/index`, `live`, `about`, `studio`, `merch/index`, `merch/$handle`, `pricing`), `apps/web/src/components/about/what-we-offer.*`, `apps/web/src/components/landing/{launch-landing,mailing-list-signup-form}.*`, `apps/web/src/routes/{index,about,unsubscribe,__root,admin/mailing-list}.*`, `apps/web/src/components/layout/{nav-bar,user-menu,footer}.*`, `.forgejo/workflows/{deploy-prod,deploy-demo}.yml`, `docs/feature-flags.md`, and web unit tests.
3. **Child Story 3 — Playwright E2E coverage for mailing list and minimal launch mode** (`kind = story`, `surfaces = [e2e]`, `depends_on = Child 2`)
   - Delivers **A7 (E2E)**.
   - Owns: `apps/e2e/tests/mailing-list.spec.ts` (live API subscribe, `/admin/mailing-list` table + CSV export, signed `/unsubscribe` round-trip, `/about` "What we offer" on full staging) and `apps/e2e/tests/minimal-launch-mode.spec.ts` (spawns an isolated `VITE_LAUNCH_MODE=minimal` Vite dev server wired via `VITE_API_URL` + `API_INTERNAL_URL` to the running API on an unused port in `beforeAll`/`afterAll` to verify Chromium SSR + redirects, direct links, minimal nav/footer/no-bottom-tab-bar, and live landing-page mailing-list signup without perturbing full-mode staging on `:3082`).

---

### Verification strategy

- **A1:** Unit tests for `parseLaunchMode` (`undefined`, `""`, `"full"`, `"minimal"`, unknown string) and `apps/web/src/lib/config.ts`; workflow YAML inspection on `deploy-prod.yml` and `deploy-demo.yml`.
- **A2:** Route unit tests verifying `beforeLoad` redirects in `minimal` mode (and pass-through in `full` mode), `NavBar`/`UserMenu`/`Footer`/`BottomTabBar` unit tests in both modes, plus real Chromium redirect & direct-link checks in `minimal-launch-mode.spec.ts` (confirming `/creators/$handle/press`, `/join/$handle`, `/studio/inquire`, `/emissions`, `/privacy` stay 200 while `/feed`, `/creators`, `/live`, `/about` → `/` and `/studio` → `/studio/inquire`).
- **A3 & A6:** Unit tests for `<WhatWeOffer />`, `<LaunchLanding />`, `<MailingListSignupForm />` (including refusal when consent is unchecked, invalid email, API error state, and success confirmation) + `color-leaks.test.ts` + desktop/mobile visual screenshot inspection of minimal `/` and full `/about`.
- **A4:** Unit tests for `v: 1` + `v: 2` unsubscribe tokens (valid, tampered, expired, unsupported version, cross-version isolation); live PostgreSQL integration tests for `POST /api/mailing-list/subscribe` (new insert, idempotent duplicate without re-email, re-subscribe after unsubscribe, concurrent duplicate submit, refusal on `consent: false` / wrong version / invalid email, rate-limit refusal), `POST /api/email/unsubscribe` (RFC 8058 form + JSON body for `v: 2`, idempotent repeat, tampered/expired 400), and `bash apps/api/scripts/validate-migrations.sh`.
- **A5:** Live PostgreSQL integration tests for `GET /api/admin/mailing-list` and `GET /api/admin/mailing-list/export` asserting role-refusal matrix (unauthenticated `401`, regular user `403`, non-admin stakeholder `403`, admin `200`), pagination + counts accuracy, RFC 4180 CSV escaping, and CSV formula-injection neutralization (`=cmd`, `+1`, `-1`, `@SUM`); unit tests for `/admin/mailing-list` UI.
- **A7:** Full NextUp checks (`tests`, `platform-lint`, `migrations`, `doc-links`, `integration`, `e2e`, `stage-isolation`) plus cross-family `design` and `closing` reviews.
