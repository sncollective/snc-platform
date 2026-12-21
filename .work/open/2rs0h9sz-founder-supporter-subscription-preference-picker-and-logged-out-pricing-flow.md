---
id: "2rs0h9sz-founder-supporter-subscription-preference-picker-and-logged-out-pricing-flow"
title: "Founder supporter subscription, preference picker, and logged-out pricing flow"
created: "2026-12-21T22:49:59Z"
updated: "2026-12-21T23:13:17Z"
tags: ["design-review","security","integration"]
surfaces: ["schema","api","ui","e2e","docs"]
stage: "implementing"
release: "0.5.0"
kind: "feature"
domain: ["community","identity"]
---
## Intent

Replace the jarring logged-out `Subscribe -> /login` dead-end with a clear Support/Subscribe page (`/pricing`), and add a runtime-toggleable startup-phase **Founder Supporter** flow supporting pay-what-you-want monthly and one-time contributions (`>= $1.00`, with suggested presets and free-form input), permanent Founder status and badge across account header, settings, and live chat, and an editable content/services preference picker (`radio` + `"Other"` free text) so early supporters can help steer what S/NC builds next.

## Acceptance

- **A1 — Runtime Founder mode toggle (`FOUNDER_SUBSCRIPTION_ENABLED`):** Server env flag `FOUNDER_SUBSCRIPTION_ENABLED` (default `true`, matching `STUDIO_FREE_DEMO_ENABLED`, wired in `.env.example`, `deploy-demo.yml`, and `deploy-prod.yml`) controls whether startup-phase Founder Supporter checkout is active, exposed via always-on `GET /api/subscriptions/founder/config` (`enabled = features.subscription && config.FOUNDER_SUBSCRIPTION_ENABLED`, plus `minAmountCents`, `maxAmountCents`, `monthlyPresetsCents`, `oneTimePresetsCents`, `preferenceOptions`). Turning `FOUNDER_SUBSCRIPTION_ENABLED=false` disables new Founder checkouts (`403 FOUNDER_SUBSCRIPTION_DISABLED`) and reverts `/pricing` and Home pricing to standard fixed plans without requiring a Vite rebuild, while existing Founders retain their permanent badge, status, and settings preference editor (even when `VITE_FEATURE_SUBSCRIPTION=false`).
- **A2 — Logged-out Subscribe flow (`Flow 1`) & `/register` `returnTo`:** All logged-out Subscribe CTAs (`HeroSection`, `LandingPricing`, `SubscribeCta`) navigate to `/pricing` instead of `/login`. `/register` supports hardened validated `returnTo` search params (rejecting `//`, `://`, backslashes, and ASCII control characters in `getValidReturnTo` for both `/login` and `/register`), preserves `returnTo` across `/login` ↔ `/register` links and email/Google/Apple/Twitch OAuth `callbackURL`, and redirects authenticated signups to `getValidReturnTo(returnTo)`. On `/pricing`, clicking Continue while logged out persists the visitor's pending Founder choice (`cadence`, `amountCents`, `preference`, `savedAt` with 30-minute TTL, cleared on logout) in `sessionStorage`, routes to `/register?returnTo=/pricing`, and restores and validates the selection inside `useEffect` upon return. Below the support card on `/pricing`, a secondary block renders `MailingListSignupForm` for visitors not ready to subscribe.
- **A3 — Pay-what-you-want Founder Checkout (monthly + one-time) & Stripe webhooks:** Authenticated `POST /api/subscriptions/founder/checkout` validates `cadence` (`"monthly" | "one_time"`), `amountCents` (integer, `100 <= amountCents <= 10_000_000`, i.e. `$1.00` to `$100,000.00`), and optional `preference` (`option` from configured keys, plus non-empty trimmed `otherText <= 280` chars when `option === "other"`), refuses duplicate monthly platform subscriptions (`409 ALREADY_SUBSCRIBED` across `active`/`past_due`/`incomplete` via a shared guard used on both fixed and Founder platform checkout), and creates a Stripe Checkout session via dynamic `price_data` (`payment_method_types: ["card"]`, `mode: "subscription"` with `recurring: { interval: "month" }` for monthly; `mode: "payment"` for one-time) carrying verified `userId`, `checkoutKind: "founder"`, `cadence`, `amountCents`, and flat preference metadata, with `success_url` carrying `session_id={CHECKOUT_SESSION_ID}`. `POST /api/webhooks/stripe` runs `payment_events` dedupe + event processing atomically inside `db.transaction` (`onConflictDoNothing().returning()`), handling both `checkout.session.completed` and `checkout.session.async_payment_succeeded` idempotently:
  - Validates `payment_status === "paid"`, `currency === "usd"`, and `userId`; for monthly, retrieves the authoritative Stripe subscription status + `currentPeriodEnd` outside the DB transaction so out-of-order delivery never creates a ghost `"active"` row.
  - Inserts a `founder_contributions` row (unique on `stripe_checkout_session_id`), and records month-2+ renewals on `invoice.paid` (`billing_reason === "subscription_cycle"`) keyed on unique `stripe_invoice_id` so contribution totals stay accurate across billing cycles.
  - Upserts `founder_supporters` (preserving original `founder_since` permanently, and applying checkout preference only when new or `preference_updated_at` is null / older than `session.created`).
  - For `cadence === "monthly"`, inserts `user_subscriptions` against the migration-seeded canonical inactive plan `plan_founder_monthly` with `custom_price_cents = amountCents` so content access, `isPatron`, `/settings/subscriptions`, cancellation, and recurring webhooks work automatically, while `join.ts` filters `active = true` so `plan_founder_monthly` never leaks to public `/join/$handle`. One-time contributions grant permanent Founder status + badge + preference voice without creating a recurring `user_subscriptions` row.
- **A4 — Operator Founder copy & PWYW picker on `/pricing` and Home:** When Founder mode is enabled, `/pricing` hides fixed platform `PlanCard`s and displays the operator's verbatim startup-phase copy (*"We're growing a catalogue of interesting content such as interviews, behind-the-scenes footage, and fan interactions as well as offering subscribers early access to events, releases, products and promotions. However, in our startup phase we're instead offering a pay-what-you-want founder subscription if you're eager to support our mission. We don't know yet the full range of benefits this will include, but it will provide you the opportunity to help decide what content and services we focus on next."*), a brief note that Founder support includes a Founder badge on profile and in live chat, a Monthly / One-time cadence toggle, suggested presets (`$5 / $10 / $25` monthly; `$10 / $25 / $50` one-time) + free-form custom dollar input (`>= $1`), and the config-driven radio + `"Other"` preference picker (prefilled from `/api/me/founder` for returning Founders) explicitly noting *"You can change this at any time in your settings."* Home's `LandingPricing` shows the Founder offer with a CTA straight to `/pricing`, and `HeroSection` / `SubscribeCta` route non-subscribed platform clicks to `/pricing`.
- **A5 — Editable Founder preference in Settings & `/checkout/success`:** Shared config (`packages/shared/src/founder.ts`) defines the preference options (placeholder labels clearly marked for 1-file operator copy swap + `"other"`). Always-on authenticated endpoints `GET /api/me/founder` (supporting optional `?sessionId=...` scoped strictly to `userId`) and `PATCH /api/me/founder/preference` (`403 NOT_A_FOUNDER` for non-founders) return/update Founder status, contribution history, and preference, handling unknown/legacy stored keys gracefully on read. `/settings/subscriptions` stays accessible to Founders even if `VITE_FEATURE_SUBSCRIPTION=false`, displays a **Founder Supporter** section (Founder badge + join date, editable radio + `"Other"` preference form stating *"Change at any time"*, and contribution history alongside active recurring subscriptions), `/settings/` surfaces the Founder badge + link to edit preference, and `/checkout/success` correlates `session_id` via `GET /api/me/founder?sessionId=...` so both first-time and repeat monthly/one-time Founder completions confirm the exact contribution.
- **A6 — Founder badge/icon across all 3 surfaces:** `GET /api/me` returns `isFounder: boolean` and `founderSince: string | null` (threaded through `fetchAuthStateServer()` and `useAuthExtras()`). A shared `<FounderBadge />` component renders the Founder icon/pill across all 3 requested surfaces:
  1. Account/profile header (`UserMenu` avatar badge + dropdown header)
  2. Settings (`/settings/` profile card + `/settings/subscriptions` Founder Supporter card)
  3. Live chat (`BadgeType` extended to `"platform" | "creator" | "founder"`, resolved in `apps/api/src/services/chat.ts` inside `resolveUserBadges`'s `Promise.all` and rendered in `ChatPanel` + `ChatUserCard`).
- **A7 — Admin visibility & minimal launch mode isolation:** Admin-only `GET /api/admin/founders` (mounted ahead of `/api/admin`) returns aggregated preference counts (including `"unset"` and `"unlisted"` for legacy keys) and cursor-paginated Founder supporters ordered by `(founder_since DESC, user_id DESC)` with contribution totals and `hasActiveMonthly`, surfaced on `/admin/founders` (added to `ADMIN_NAV`). Minimal launch mode (`VITE_LAUNCH_MODE=minimal`) continues redirecting `/pricing` to `/` unchanged.
- **A8 — Verification & docs:** Drizzle schema + `--custom` seed migration generated via `drizzle-kit`; API unit + real PostgreSQL integration tests (including webhook transaction/ordering regressions, `join.ts` active-plan leak regression, preference race, and `config.test.ts` / `test-constants.ts`); web unit tests + `color-leaks`; Playwright E2E — with a dedicated `chromium-founder` project + paired API/Web `webServer` (`FEATURE_SUBSCRIPTION=true`, `FOUNDER_SUBSCRIPTION_ENABLED=true`, `VITE_FEATURE_SUBSCRIPTION=true`, and e2e-only `E2E_DISABLE_WORKERS=true` skipping background workers and playout startup on the auxiliary Founder API) in `apps/e2e/playwright.config.ts` so `feature-gates.spec.ts`, playout specs, and the flag-off CI servers stay untouched, plus e2e-only `POST`/`DELETE /api/test-control/founder-supporter` scoped strictly to `FOUNDER_E2E_EMAIL_PATTERN` exported from `services/founder-supporter.ts` — covering Flow 1, Founder badges across UserMenu/Settings/Chat, preference editing in Settings, `/admin/founders`, and minimal-mode `/pricing` redirect; standing docs updated (`docs/feature-flags.md`, `apps/e2e/README.md`, `.env.example`).

## Boundaries

- Do not alter Better Auth's core `users` table schema; store Founder supporter state in dedicated `founder_supporters` and `founder_contributions` tables (plus nullable `custom_price_cents` on `user_subscriptions`).
- Do not change minimal-mode Prod redirects (`/pricing` stays redirected to `/` until banking/Stripe go live).
- Do not fabricate final operator copy for the content/services preference options; place clearly labeled, easily swappable placeholder options in `packages/shared/src/founder.ts` so the operator can substitute exact labels after delivery without a DB migration.
- Refunds and chargeback disputes (`charge.refunded`, `charge.dispute.*`) are out of scope for `0.5.0` and will be tracked separately before live Prod billing activates.
- **Ratified operator policy choices:** (1) Public Founder badge appears across account header, settings, and live chat without a per-user opt-out in `0.5.0`, paired with transparent disclosure copy on `/pricing` before checkout. (2) A `$1.00/mo` minimum monthly Founder subscription intentionally grants full platform content access during the startup phase (confirmed by operator).

## Design

### 1. Problem, Constraints & Chosen Alternatives

Today, all unauthenticated `Subscribe` CTAs (`HeroSection`, `LandingPricing`, `SubscribeCta`, `/pricing`) redirect straight to `/login` without context or return URL, and `/pricing` only supports fixed pre-created Stripe Prices. For the `0.5.0` startup phase, S/NC needs:
1. A calm, transparent Subscribe/Support entry at `/pricing` with Flow 1 account handoff (`/pricing` -> `/register?returnTo=/pricing` -> restored selection -> Stripe Checkout) plus a free mailing-list fallback.
2. A runtime-toggleable **Founder Supporter** mode supporting pay-what-you-want (PWYW) **monthly** and **one-time** contributions (`>= $1.00`), permanent Founder identity/badge across account header, settings, and live chat, and an editable content/services preference picker (`radio` + `"Other"` free text).

**Key alternatives compared:**

- **Account handoff (chosen: Flow 1 `/pricing` -> `/register?returnTo=/pricing`):**
  - *Rejected:* Guest Stripe Checkout before account creation (unclaimed-payment / account-merge spoofing risks, email-claim tokens, and monthly cancellation without an account) and embedded inline auth forms on `/pricing` (OAuth still leaves the page and returns via `callbackURL`, duplicating the auth surface without eliminating `returnTo` + `sessionStorage`).
  - *Chosen:* Route logged-out Subscribe CTAs to `/pricing`, persist pending choice (`cadence`, `amountCents`, `preference`, `savedAt` with 30-minute TTL) in `sessionStorage`, add hardened validated `returnTo` to `/register` (shared with `/login` via `getValidReturnTo`), preserve `returnTo` across `/login` ↔ `/register` links and email/Google/Apple/Twitch OAuth `callbackURL`, and restore the draft inside `useEffect` on `/pricing` with a clear one-click Checkout action (never hijacking navigation). *Known gap:* Mastodon OAuth (`/api/auth/mastodon/start`) and external Seafile OIDC `navigateExternal` do not carry `returnTo` and continue landing on `/feed` / OIDC target.
- **Founder state & PWYW persistence (chosen: `founder_supporters` + `founder_contributions` + nullable `user_subscriptions.custom_price_cents` + migration-seeded `plan_founder_monthly`):**
  - *Rejected:* Altering Better Auth's core `users` table, creating dynamic `subscription_plans` rows per checkout, or upserting `plan_founder_monthly` inside webhook handlers.
  - *Chosen:* Store permanent Founder identity + editable preference in `founder_supporters` (`user_id` PK) and every settled Founder payment (initial checkout + month-2+ recurring invoices) in `founder_contributions`. Seed one canonical inactive platform plan (`id = "plan_founder_monthly"`, `type = "platform"`, `active = false`, `price = 0`, `interval = "month"`, `stripe_price_id = "price_founder_pwyw"`) via a `--custom` migration. Monthly Founder subscriptions insert a `user_subscriptions` row pointing to `plan_founder_monthly` with `custom_price_cents = amountCents`, giving full platform content access (`content-access.ts`, `creator-list.ts`, `isPatron`, `/settings/subscriptions`, cancellation, recurring webhook sync) automatically. `apps/api/src/services/join.ts` is fixed to filter `subscriptionPlans.active = true` so `plan_founder_monthly` never leaks to `/join/$handle`. One-time contributions record in `founder_contributions` + `founder_supporters` only (permanent Founder status + badge + preference voice, without an indefinite recurring subscription).
- **Founder mode toggle (chosen: runtime server env `FOUNDER_SUBSCRIPTION_ENABLED` served via always-on config endpoint):**
  - *Rejected:* Build-time `VITE_*` only (requires web rebuild) or gating the config endpoint behind `features.subscription` (causes `404` during SSR when `FEATURE_SUBSCRIPTION=false`).
  - *Chosen:* Always-on `GET /api/subscriptions/founder/config` returns `enabled = features.subscription && config.FOUNDER_SUBSCRIPTION_ENABLED` (note: does not require `STRIPE_SECRET_KEY`, so Dev/Demo/E2E render the Founder UI without live Stripe credentials; submitting checkout without Stripe returns `503 BILLING_NOT_CONFIGURED` cleanly). Flipping `FOUNDER_SUBSCRIPTION_ENABLED=false` disables new Founder checkouts (`403 FOUNDER_SUBSCRIPTION_DISABLED`) and reverts `/pricing` + Home to standard fixed plans immediately without a web rebuild, while existing Founders retain their badge and Settings preference editor under both runtime and build-time flags.
- **Stripe PWYW mechanics (chosen: dynamic `price_data` with `payment_method_types: ["card"]`):**
  - Stripe's hosted `custom_unit_amount` does not support `mode: "subscription"`. Using server-validated `amountCents` (`100 <= amountCents <= 10_000_000`) with `price_data` works identically across `mode: "subscription"` (with `recurring: { interval: "month" }`) and `mode: "payment"`. Pinning `payment_method_types: ["card"]` ensures immediate settlement, while also wiring `checkout.session.async_payment_succeeded` as defense-in-depth.

---

### 2. Shared Contracts (`@snc/shared`)

- **New module `packages/shared/src/founder.ts`** (re-exported from `packages/shared/src/index.ts`):
  - Constants:
    - `FOUNDER_MIN_AMOUNT_CENTS = 100` (`$1.00`; standard US Stripe card fee is `2.9% + $0.30`, so presets nudge well above the fixed fee while honoring the operator's `$1.00` floor)
    - `FOUNDER_MAX_AMOUNT_CENTS = 10_000_000` (`$100,000.00`)
    - `FOUNDER_MONTHLY_PRESETS_CENTS = [500, 1000, 2500] as const`
    - `FOUNDER_ONE_TIME_PRESETS_CENTS = [1000, 2500, 5000] as const`
    - `FOUNDER_CADENCES = ["monthly", "one_time"] as const`
    - `FOUNDER_CONTRIBUTION_STATUSES = ["completed", "active", "past_due", "canceled"] as const`
    - `FOUNDER_PREFERENCE_OTHER_MAX_LENGTH = 280`
    - `FOUNDER_PLAN_ID = "plan_founder_monthly"`
    - `FOUNDER_PREFERENCE_OPTIONS`: typed `readonly` array of `{ readonly key: string; readonly label: string; readonly description: string }` — clearly commented placeholder options ready for 1-file copy swap (with no DB migration required when keys or labels change):
      - `interviews_bts` ("Interviews and behind-the-scenes content")
      - `live_sessions` ("Live sessions and studio performances")
      - `artist_services` ("Artist recording, release, and production services")
      - `community_events` ("Community events, early access, and merch")
      - `other` ("Other")
    - `FOUNDER_PREFERENCE_KEYS`: tuple derived from `FOUNDER_PREFERENCE_OPTIONS`.
  - Zod schemas + inferred types:
    - `FounderCadenceSchema`, `FounderContributionStatusSchema`, `FounderPreferenceKeySchema`
    - `FounderPreferenceWriteSchema` (write-time validation + normalization): validates `option` against `FOUNDER_PREFERENCE_KEYS`, trims `otherText`, requires non-empty trimmed `otherText` (`1..280` chars) when `option === "other"`, and uses `.transform(...)` to normalize `otherText` to `null` whenever `option !== "other"`.
    - `FounderPreferenceReadSchema` (read-time tolerance for swapped/legacy keys): `{ option: z.string(), otherText: z.string().nullable(), isListed: z.boolean() }` so a previously stored key that the operator later renamed or removed never breaks `GET /api/me/founder` or `GET /api/admin/founders`.
    - `FounderConfigResponseSchema`: `{ enabled, minAmountCents, maxAmountCents, monthlyPresetsCents, oneTimePresetsCents, preferenceOptions }`.
    - `FounderCheckoutRequestSchema`: `{ cadence, amountCents: z.number().int().min(FOUNDER_MIN_AMOUNT_CENTS).max(FOUNDER_MAX_AMOUNT_CENTS), preference?: FounderPreferenceWriteSchema | null }`.
    - `FounderContributionSchema`: `{ id, cadence, amountCents, currency, status, stripeCheckoutSessionId, createdAt }`.
    - `FounderMeResponseSchema`: `{ isFounder, founderSince, preference: FounderPreferenceReadSchema | null, contributions: FounderContributionSchema[], matchedContribution?: FounderContributionSchema | null }`.
    - `UpdateFounderPreferenceRequestSchema` (`FounderPreferenceWriteSchema`).
    - `AdminFoundersResponseSchema`: `{ totalFounders, preferenceCounts: Array<{ key: string; label: string; count: number }>, otherWriteIns: Array<{ userId: string | null; name: string | null; otherText: string; updatedAt: string }>, items: AdminFounderItem[], nextCursor: string | null }`.
- **Existing `packages/shared/src/chat.ts`:**
  - Extend `BADGE_TYPES` to `["platform", "creator", "founder"] as const` so `BadgeType` and `BadgeTypeSchema` include `"founder"`.
- **Error codes (`packages/shared/src/errors.ts`):**
  - `ForbiddenError` and `ConflictError` hardcode `"FORBIDDEN"` and `"CONFLICT"` and accept only `(message)`. All Founder-specific machine codes MUST be constructed with `new AppError(code, message, statusCode)`:
    - `new AppError("FOUNDER_SUBSCRIPTION_DISABLED", "Founder supporter checkout is not currently enabled", 403)`
    - `new AppError("NOT_A_FOUNDER", "Only Founder supporters can update this preference", 403)`
    - `new AppError("ALREADY_SUBSCRIBED", "You already have an active or pending platform subscription", 409)`

---

### 3. Database Schema & Migrations (`apps/api/src/db/schema/subscription.schema.ts`)

Extend `subscription.schema.ts` (one domain, one file) and generate two Drizzle migrations via `drizzle-kit`:
1. Schema migration (`bun run --filter @snc/api db:generate`).
2. Seed migration (`bun run --filter @snc/api db:generate --custom`) inserting canonical `plan_founder_monthly` (`INSERT INTO subscription_plans (id, name, type, creator_id, stripe_price_id, price, interval, active) VALUES ('plan_founder_monthly', 'Founder Supporter', 'platform', NULL, 'price_founder_pwyw', 0, 'month', false) ON CONFLICT (id) DO NOTHING`).

**Tables & columns:**
1. **`user_subscriptions` (alter, additive/nullable):**
   - Add `customPriceCents: integer("custom_price_cents")` (nullable; `CHECK (custom_price_cents IS NULL OR custom_price_cents >= 100)`).
   - When non-null, `toSubscriptionWithPlanResponse` returns `plan: { ...plan, price: sub.customPriceCents }`.
2. **`founder_supporters` (new table):**
   - `userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" })`
   - `stripeCustomerId: text("stripe_customer_id")` (nullable; stored on completed Founder checkout so repeat one-time Founders also hit local customer lookup before Stripe Search)
   - `founderSince: timestamp("founder_since", { withTimezone: true }).notNull().defaultNow()`
   - `preferenceOption: text("preference_option")` (no SQL key-enum CHECK, so swapping option keys in `packages/shared/src/founder.ts` never requires a migration)
   - `preferenceOther: text("preference_other")`
   - `preferenceUpdatedAt: timestamp("preference_updated_at", { withTimezone: true })`
   - `createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()`
   - `updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()`
   - Structural `CHECK` constraint only: `preference_other IS NULL OR preference_option = 'other'`.
   - Index: `founder_supporters_since_user_idx (founder_since, user_id)` for stable cursor pagination.
3. **`founder_contributions` (new table — payment ledger):**
   - `id: text("id").primaryKey()` (`fnd_<uuid>`)
   - `userId: text("user_id").references(() => users.id, { onDelete: "set null" })` (nullable on user deletion so the financial payment ledger survives account deletion)
   - `stripeCheckoutSessionId: text("stripe_checkout_session_id").unique()` (nullable; set on initial checkout row for both monthly month-1 and one-time)
   - `stripeInvoiceId: text("stripe_invoice_id").unique()` (nullable; set on month-2+ recurring renewal rows from `invoice.paid` where `billing_reason === "subscription_cycle"`)
   - `stripePaymentIntentId: text("stripe_payment_intent_id")`
   - `stripeSubscriptionId: text("stripe_subscription_id")`
   - `cadence: text("cadence").notNull()` (`CHECK (cadence IN ('monthly', 'one_time'))`)
   - `amountCents: integer("amount_cents").notNull()` (`CHECK (amount_cents >= 100)`)
   - `currency: text("currency").notNull().default("usd")`
   - `status: text("status").notNull()` (`CHECK (status IN ('completed', 'active', 'past_due', 'canceled'))`)
   - `createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()`
   - `updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()`
   - Structural `CHECK` constraint: `stripe_checkout_session_id IS NOT NULL OR stripe_invoice_id IS NOT NULL`.
   - Indexes: `founder_contributions_user_created_idx (user_id, created_at)`, `founder_contributions_stripe_sub_idx (stripe_subscription_id)`.

---

### 4. Backend Architecture, Routes, Trust Boundaries & Failure Modes

- **Config (`apps/api/src/config.ts`):**
  - Add `FOUNDER_SUBSCRIPTION_ENABLED: booleanFlag` (default `true`, matching `STUDIO_FREE_DEMO_ENABLED`). Update `apps/api/tests/config.test.ts`, `apps/api/tests/helpers/test-constants.ts`, `.env.example`, `.forgejo/workflows/deploy-demo.yml`, and `.forgejo/workflows/deploy-prod.yml`.
- **Stripe service extensions (`apps/api/src/services/stripe.ts`):**
  - `getOrCreateCustomer(userId, email)`: check local `user_subscriptions` AND `founder_supporters` for an existing `stripeCustomerId` for `userId` BEFORE falling back to Stripe Customer Search (eliminating Stripe Search eventual-consistency duplicates for both monthly and repeat one-time Founders).
  - `createFounderCheckoutSession(params)`:
    - `payment_method_types: ["card"]`
    - `mode: params.cadence === "monthly" ? "subscription" : "payment"`
    - `expires_at`: for `cadence === "monthly"`, set `Math.floor(Date.now() / 1000) + 2100` (35 minutes — clears Stripe's strict 30-minute minimum expiry with a 5-minute clock/network safety margin) to narrow the multi-tab concurrent-checkout window.
    - `line_items`: `[{ quantity: 1, price_data: { currency: "usd", unit_amount: params.amountCents, product_data: { name: ... }, ...(params.cadence === "monthly" ? { recurring: { interval: "month" } } : {}) } }]`
    - `metadata`: flat keys `{ checkoutKind: "founder", userId, cadence, amountCents: String(params.amountCents), ...(preference ? { preferenceOption: preference.option, ...(preference.otherText ? { preferenceOther: preference.otherText } : {}) } : {}) }` (all well under Stripe's 500-char metadata value cap).
    - Monthly also sets `subscription_data: { metadata: { checkoutKind: "founder", userId, cadence: "monthly", amountCents: String(params.amountCents) } }`.
    - `success_url`: `${baseUrl}/checkout/success?kind=founder&cadence=${params.cadence}&session_id={CHECKOUT_SESSION_ID}`, `cancel_url`: `${baseUrl}/checkout/cancel`.
  - `retrieveSubscription(stripeSubscriptionId)`: fetches live `{ status, currentPeriodEnd, unitAmountCents, currency }` from `getStripe()` so out-of-order `checkout.session.completed` webhooks record true Stripe subscription state without holding a DB transaction open (100% hermetic in tests via mocked/injected Stripe client). **Failure contract:** for monthly Founder webhooks (`mode === "subscription"`), `liveSub` is **required** — if `retrieveSubscription` returns `err(...)`, the webhook handler MUST throw `502` / `500` BEFORE opening the DB transaction (so `payment_events` is never written and Stripe retries cleanly); it MUST NEVER fall back to a hardcoded `"active"` status.
- **Stripe status mapping (`apps/api/src/services/founder-supporter.ts`):**
  - Explicit `mapStripeSubscriptionStatus(raw: Stripe.Subscription.Status): SubscriptionStatus`:
    - `"active" | "trialing"` -> `"active"`
    - `"past_due" | "unpaid"` -> `"past_due"`
    - `"incomplete"` -> `"incomplete"`
    - `"canceled" | "incomplete_expired" | "paused"` -> `"canceled"`
  - Explicit `mapSubscriptionStatusToContributionStatus(status: SubscriptionStatus): FounderContributionStatus`:
    - `"active"` -> `"active"`, `"past_due" | "incomplete"` -> `"past_due"`, `"canceled"` -> `"canceled"`.
- **Shared platform-subscription guard (`hasBlockingPlatformSubscription(userId)`):**
  - Checks `user_subscriptions` joined with `subscription_plans` where `type = 'platform'` and `status IN ('active', 'past_due', 'incomplete')`.
  - Enforced in BOTH `POST /api/subscriptions/checkout` (when `plan.type === "platform"`) AND `POST /api/subscriptions/founder/checkout` (when `cadence === "monthly"`), returning `new AppError("ALREADY_SUBSCRIBED", ..., 409)`. Repeat `one_time` Founder contributions remain allowed.
- **Founder service (`apps/api/src/services/founder-supporter.ts` — zero Hono imports, `Result<T, AppError>`, JSDoc contracts):**
  - `getFounderConfig()`: returns `enabled: features.subscription && config.FOUNDER_SUBSCRIPTION_ENABLED` plus constants/options.
  - `createFounderCheckout(userId, email, input)`: checks `FOUNDER_SUBSCRIPTION_ENABLED` (`403 FOUNDER_SUBSCRIPTION_DISABLED`), checks `hasBlockingPlatformSubscription` for monthly (`409 ALREADY_SUBSCRIBED`), calls `getOrCreateCustomer` and `createFounderCheckoutSession`.
  - `recordFounderCheckoutCompleted(tx, session, liveSub)`:
    - Guards: `session.metadata?.checkoutKind === "founder"`, `session.payment_status === "paid"`, `session.currency?.toLowerCase() === "usd"`, non-empty `userId`. If `payment_status !== "paid"`, logs and returns early without writing (an async payment would later arrive on `checkout.session.async_payment_succeeded`).
    - Derives `cadence` from `session.mode` (`"subscription" -> "monthly"`, `"payment" -> "one_time"`). When `cadence === "monthly"`, `liveSub` is required (returning `err(new AppError("STRIPE_ERROR", ..., 502))` if missing, never defaulting to `"active"`).
    - Authoritative amounts: parses validated server-set `metadata.amountCents` (cross-checked against `liveSub.unitAmountCents` for monthly) as recurring `customPriceCents`; uses `session.amount_total` (if `>= 100`, else validated `metadata.amountCents`) as ledger `amountCents`.
    - Validates optional `preferenceOption` / `preferenceOther` via `FounderPreferenceWriteSchema.safeParse(...)`; malformed metadata is logged and ignored safely.
    - Inside caller's `tx`:
      1. Inserts `founder_contributions` (`stripeCheckoutSessionId: session.id`, `status: cadence === "monthly" ? mapSubscriptionStatusToContributionStatus(initialSubStatus) : "completed"`) with `onConflictDoNothing({ target: founderContributions.stripeCheckoutSessionId })`.
      2. Upserts `founder_supporters`: sets `founderSince: now`, `stripeCustomerId` (from session when present), and on insert sets `preferenceUpdatedAt = sessionCreatedAt` (when preference present). On conflict keeps original `founderSince` untouched, fills/refreshes `stripeCustomerId` when present, and updates `preferenceOption` / `preferenceOther` / `preferenceUpdatedAt = sessionCreatedAt` **only** when a valid preference was supplied AND `(founder_supporters.preference_updated_at IS NULL OR founder_supporters.preference_updated_at < sessionCreatedAt)` (where `sessionCreatedAt = new Date(session.created * 1000)`; `PATCH /api/me/founder/preference` writes `preferenceUpdatedAt = now`, so newest user intent always wins regardless of webhook arrival order).
      3. For `cadence === "monthly"`: checks if `userId` already has a different blocking platform `user_subscriptions` row (`status IN ('active', 'past_due', 'incomplete')` and `stripeSubscriptionId !== newSubId`); if so, still records the paid subscription row cleanly (never dropping paid money) and emits a structured `rootLogger.warn({ event: "duplicate_platform_subscription_detected", userId, existingSubscriptionId, newStripeSubscriptionId })` for admin remediation. Inserts `user_subscriptions` (`planId: FOUNDER_PLAN_ID`, `customPriceCents`, `status: initialSubStatus`, `currentPeriodEnd: initialPeriodEnd`) with `onConflictDoNothing({ target: userSubscriptions.stripeSubscriptionId })`.
  - `recordFounderRenewalInvoicePaid(tx, invoice)`: on `invoice.paid` where `invoice.billing_reason === "subscription_cycle"` and `invoice.amount_paid >= 100` for a `user_subscriptions` row whose `planId === FOUNDER_PLAN_ID`, inserts a renewal row in `founder_contributions` (`stripeInvoiceId: invoice.id`, `stripeCheckoutSessionId: null`, `cadence: "monthly"`, `amountCents: invoice.amount_paid`, `status: "completed"`) with `onConflictDoNothing({ target: founderContributions.stripeInvoiceId })`.
  - `syncFounderContributionSubscriptionStatus(tx, stripeSubscriptionId, mappedStatus)`: updates the initial monthly row (`WHERE stripe_subscription_id = ? AND stripe_checkout_session_id IS NOT NULL`) status via `mapSubscriptionStatusToContributionStatus(mappedStatus)`. Never modifies `founder_supporters.founderSince`.
  - `getMyFounderStatus(userId, sessionId?)`: fetches `founder_supporters` row + bounded contribution history (`limit 50`, newest first) + optional `matchedContribution` (`WHERE stripe_checkout_session_id = sessionId AND user_id = userId`, scoping strictly to caller so no cross-user probing is possible). Maps stored `preferenceOption` through `FOUNDER_PREFERENCE_KEYS` to set `isListed`.
  - `updateMyFounderPreference(userId, preference)`: updates `founder_supporters` (`WHERE user_id = userId`), returning `403 new AppError("NOT_A_FOUNDER", ..., 403)` if no row exists.
  - `listAdminFounders({ cursor, limit })`: cursor-paginated over `founder_supporters` ordered by `(founder_since DESC, user_id DESC)` with composite base64url cursor; computes `totalFounders`, SQL-grouped `preferenceCounts` (bucketing unknown/legacy keys as `"unlisted"` and nulls as `"unset"`), recent `"other"` write-ins (bounded limit 50), and per-user `totalContributedCents`, `contributionCount`, and `hasActiveMonthly` via single batched SQL queries (zero N+1).
- **Webhook transaction refactor (`apps/api/src/routes/webhook.routes.ts`):**
  - Raw-body signature verification (`verifyWebhookSignature`) stays first.
  - For Founder monthly `checkout.session.completed` / `checkout.session.async_payment_succeeded`, call `retrieveSubscription` BEFORE opening the DB transaction so no external HTTP call runs inside a DB tx.
  - Open `db.transaction(async (tx) => { ... })`:
    1. Dedupe via `const inserted = await tx.insert(paymentEvents).values({ id: event.id, type: event.type }).onConflictDoNothing().returning({ id: paymentEvents.id }); if (inserted.length === 0) return;` (never throws `23505` inside a Postgres tx, and rolls back `payment_events` automatically if any downstream handler throws so Stripe retries succeed).
    2. Thread `tx` through ALL handlers (existing fixed-plan `handleCheckoutCompleted`, `handleInvoicePaid`, `handlePaymentFailed`, `handleSubscriptionUpdated`, `handleSubscriptionDeleted`, plus Founder `recordFounderCheckoutCompleted`, `recordFounderRenewalInvoicePaid`, `syncFounderContributionSubscriptionStatus`), mapping Stripe statuses via `mapStripeSubscriptionStatus`.
    3. Handle both `checkout.session.completed` and `checkout.session.async_payment_succeeded` (and log `checkout.session.async_payment_failed`).
- **Join-page leak fix (`apps/api/src/services/join.ts`):**
  - Add `eq(subscriptionPlans.active, true)` to both `creatorPlanRows` and `sncPlanRows` queries so inactive plans (including `plan_founder_monthly`) never appear on `/join/$handle`.
- **Route mounting (`apps/api/src/app.ts`):**
  - Always-on:
    - `GET /api/subscriptions/founder/config` mounted via a small always-on `founderConfigRoutes` at `/api/subscriptions` (BEFORE or independent of `features.subscription`, returning `{ enabled: false, ... }` when `FEATURE_SUBSCRIPTION=false` or `FOUNDER_SUBSCRIPTION_ENABLED=false`).
    - `GET /api/me` adds `isFounder: boolean` and `founderSince: string | null` inside its existing `Promise.all`.
    - `/api/me/founder` (`GET /`, `PATCH /preference`) mounted alongside `/api/me/creators` and `/api/me/notifications`.
    - `/api/admin/founders` mounted **before** `/api/admin` (alongside `/api/admin/creators` and `/api/admin/mailing-list`), guarded by `requireAuth`, `requireRole("admin")`.
  - Under `if (features.subscription)`: `POST /api/subscriptions/founder/checkout` inside `subscriptionRoutes`, plus `webhookRoutes`.
  - Chat (`apps/api/src/services/chat.ts`): `resolveUserBadges(userId, room)` fetches `founder_supporters` inside `Promise.all` with `userSubscriptions` (zero extra serial round trip) and pushes `"founder"` when present.
  - E2E worker isolation (`apps/api/src/index.ts`): honor an e2e-only `E2E_DISABLE_WORKERS=true` guard strictly gated on `config.TEST_CONTROL_PROFILE === "e2e" && process.env.NODE_ENV !== "production"` (fails closed in production and outside e2e profile) to skip `pg-boss` / `registerWorkers` / Liquidsoap playout initialization when booting the auxiliary `chromium-founder` API instance, guaranteeing zero shared playout/queue side effects or 30s Liquidsoap boot waits alongside the primary API.
  - E2E test-control (`apps/api/src/routes/test-control.routes.ts`): export `FOUNDER_E2E_EMAIL_PATTERN = /^e2e-founder-[a-z0-9-]+@example\.com$/` from `apps/api/src/services/founder-supporter.ts` (matching `MAILING_LIST_E2E_EMAIL_PATTERN` in `services/mailing-list.ts`). `POST /api/test-control/founder-supporter` creates a synthetic paid Stripe session with unique per-call IDs (`cs_e2e_${randomUUID()}`, `sub_e2e_${randomUUID()}`, `pi_e2e_${randomUUID()}`) and synthetic `liveSub` (for monthly) and invokes the real `recordFounderCheckoutCompleted` service; `DELETE /api/test-control/founder-supporter` deletes `founder_contributions`, `founder_supporters`, `user_subscriptions`, and the throwaway reserved `e2e-founder-*@example.com` user row itself (never touching shared `plan_founder_monthly` or any non-reserved user).

---

### 5. Frontend Architecture & UX Surfaces (`apps/web`)

1. **Auth, `returnTo` hardening & `sessionStorage` draft safety:**
   - `apps/web/src/lib/return-to.ts`: harden `getValidReturnTo` to reject `\\` (backslash) and ASCII control characters (`/[\x00-\x1f\x7f]/`) in addition to `//` and `://`. Add a small helper `parseReturnToTarget(returnTo)` that parses a validated relative path into `{ to: pathname, search?: Record<string, string> }` (via `new URL(valid, "http://placeholder.local")`), consumed by `login.tsx`, `login-form.tsx`, `register-form.tsx`, and `useGuestRedirect` when calling TanStack Router's `navigate(...)` so query params such as `/checkout/success?kind=founder&session_id=...` are preserved across auth redirects (OAuth `callbackURL` continues receiving the validated string directly).
   - `apps/web/src/hooks/use-guest-redirect.ts`: accept optional `returnTo?: string` defaulting to `"/feed"` via `parseReturnToTarget(returnTo)` so `forgot-password` remains backward-compatible.
   - `apps/web/src/routes/register.tsx` & `register-form.tsx`: add `validateSearch: z.object({ returnTo: z.optional(z.string()) })`, pass `returnTo` to `useGuestRedirect(returnTo)` and `RegisterForm({ returnTo })` (using `getValidReturnTo(returnTo)` for both email signup redirect and `SocialLoginButtons callbackURL`), and preserve `returnTo` on `/login` ↔ `/register` cross-links.
   - `apps/web/src/lib/auth.ts` & `apps/web/src/lib/api-server.ts`: extend `AuthState`, `GUEST_AUTH_STATE`, and `AuthExtras` with `isFounder: boolean` and `founderSince: string | null`.
   - Pending draft helper (`apps/web/src/lib/founder-draft.ts`): stores `{ cadence, amountCents, preference, savedAt }` in `sessionStorage` (`snc:pending-founder-checkout`), enforces 30-minute TTL, validates with `zod/mini` against live `founderConfig` bounds and option keys on read, restores strictly inside `useEffect` (never during SSR/render), and clears on `UserMenu` logout (`handleLogout`).
2. **Logged-out & Founder-mode Subscribe CTAs:**
   - `apps/web/src/routes/index.tsx`: extend `LandingData` and `EMPTY_LANDING_DATA` with `founderConfig: FounderConfigResponse` (fetched via `Promise.all` with `try/catch` fallback to `DISABLED_FOUNDER_CONFIG`), passed to `HeroSection` and `LandingPricing`.
   - `HeroSection`: logged-out primary CTA navigates to `/pricing` (never `/login`); logged-in non-subscriber navigates to `/pricing` when `founderConfig.enabled` or `plans.length === 0`.
   - `LandingPricing`: when `founderConfig.enabled`, hides fixed `PlanCard`s and renders the operator's startup-phase copy with `"Support the Collective"` `<Link to="/pricing">`; when disabled, renders fixed `PlanCard`s whose logged-out click navigates to `/pricing`.
   - `SubscribeCta`: logged-out link navigates to `/pricing` (never `/login`); when `founderConfig.enabled` and no creator-specific plan is present, authenticated button also routes to `/pricing`.
3. **Support / Subscribe page (`apps/web/src/routes/pricing.tsx` + `apps/web/src/components/subscription/founder-checkout-card.tsx`):**
   - Split `PricingPage` into `PricingFlagOffView` (rendered when `!isFeatureEnabled("subscription")`) and `PricingActiveView` (holding hooks and Founder/fixed plan state) so Rules of Hooks are strictly preserved with zero hooks after early returns.
   - **When `VITE_FEATURE_SUBSCRIPTION=false` (non-minimal mode, e.g. flag-off staging/CI):** `PricingFlagOffView` renders `<ComingSoon feature="subscription" />` (keeping `feature-gates.spec.ts` passing unchanged) **plus** the calm `"Stay in the loop"` `MailingListSignupForm` section directly below it so direct visitors to `/pricing` can still join updates. Note that when `VITE_FEATURE_SUBSCRIPTION=false`, `HeroSection` and `LandingPricing` do not show `Subscribe` buttons (`SubscribeCta` shows an unavailable notice).
   - **When `VITE_FEATURE_SUBSCRIPTION=true`:** Route `loader` fetches `/api/subscriptions/plans?type=platform` and `/api/subscriptions/founder/config` concurrently with independent `try/catch` fallbacks so neither fails the page.
     - When `founderConfig.enabled`:
       - Hides fixed platform `PlanCard`s; displays operator's verbatim Founder copy + brief transparent note (*"Includes a Founder badge on your profile and in live chat."*).
       - `FounderCheckoutCard`: Monthly / One-time toggle, presets (`$5 / $10 / $25` monthly; `$10 / $25 / $50` one-time) + custom dollar input (`>= $1.00`, validated via `zod/mini`), and shared `FounderPreferencePicker` (prefilled from `GET /api/me/founder` for returning authenticated Founders when no newer `sessionStorage` draft is active; helper text *"You can change this at any time in your settings."*).
       - Logged-out Continue saves draft to `sessionStorage` and navigates to `/register?returnTo=/pricing`.
       - Returning authenticated restores draft inside `useEffect`, clears `sessionStorage`, and shows a calm confirmation banner so the user clicks **Continue to Stripe Checkout** explicitly.
       - Active/pending monthly subscribers see Monthly disabled with a clear note pointing to `/settings/subscriptions`, while One-time remains available.
     - When `!founderConfig.enabled`: renders existing fixed `PlanCard`s (with logged-out click routing to `/register?returnTo=/pricing`).
     - Below the support card (both modes): calm `"Not ready to subscribe?"` section embedding `MailingListSignupForm`.
4. **`<FounderBadge />` across all 3 surfaces (`apps/web/src/components/subscription/founder-badge.tsx`):**
   - Semantic-token pill (`--color-accent-bg`, `--color-accent`, `--color-border`, zero raw colors) with `Sparkles` icon (`aria-hidden="true"`) + `"Founder"` label (`size: "sm" | "md"`).
   - **Surface 1 (`UserMenu`):** subtle Founder avatar ring/indicator + `<FounderBadge size="sm" />` in dropdown header beside user name.
   - **Surface 2 (Settings):** `/settings/` displays `<FounderBadge />` + link to `/settings/subscriptions` when `isFounder`. `/settings/subscriptions` `beforeLoad` allows `isFeatureEnabled("subscription") || authState.isFounder` and renders a **Founder Supporter** card (`<FounderBadge />`, `Founder since ...`, editable `FounderPreferencePicker` stating *"Change at any time"* with Save button + feedback, and contribution history alongside active recurring subscriptions).
   - **Surface 3 (Live chat):** `ChatPanel` adds `founder: "Founder"` to `BADGE_LABELS` and renders `.badgeFounder` chip next to username; passes `badges={msg.badges}` to `ChatUserCard`, which adds an optional `readonly badges?: readonly BadgeType[]` prop and renders `<FounderBadge size="sm" />` in its identity header when `"founder"` is present.
5. **Checkout Success (`apps/web/src/routes/checkout/success.tsx`):**
   - `beforeLoad` allows `isFeatureEnabled("subscription") || authState.isFounder || search.kind === "founder"`; if unauthenticated, passes full `location.pathname + location.searchStr` into `buildLoginRedirect(...)` so `kind`, `cadence`, and `session_id` survive a login redirect.
   - Reads `kind`, `cadence`, and `session_id` search params. When `kind === "founder"` and `session_id` is present, polls `GET /api/me/founder?sessionId=...` until `matchedContribution !== null` (up to `MAX_POLL_ATTEMPTS`), then renders `"Thank you, Founder!"` with the exact contribution amount/cadence and a link to `/settings/subscriptions` to view or change their preference. Non-founder checkouts keep existing subscription polling.
6. **Admin Founders (`apps/web/src/routes/admin/founders.tsx` + `ADMIN_NAV`):**
   - Adds `{ to: "/founders", label: "Founders" }` to `ADMIN_NAV`.
   - Displays total Founders, preference breakdown (counts per option, `"unset"`, and `"unlisted"` + recent `"Other"` write-ins), and cursor-paginated supporter list with load-more.

---

### 6. Decomposition Into Child Stories (Prose — Carved After Design Review Passes)

1. **Child 1 — Founder schema, migration seed, webhook transaction refactor, `join.ts` active-plan fix, Stripe PWYW & Founder APIs, chat badge, admin API, and test-control helper** (`kind=story`, `surfaces=[schema, api, docs]`, `tags=[security, integration]`):
   - Claims **A1 (backend/deploy/env)**, **A3**, **A5 (API)**, **A6 (API/chat)**, **A7 (API)**, **A8 (migrations + unit/integration tests)**.
   - Explicitly includes two shipped-behaviour safety improvements with dedicated regression tests: (a) `join.ts` `active = true` plan filter and (b) `webhook.routes.ts` atomic `db.transaction` + `onConflictDoNothing().returning()` dedupe refactor covering existing fixed-plan events.
2. **Child 2 — Hardened `returnTo` on `/register`, Flow 1 `/pricing` + Founder PWYW UI, `<FounderBadge />` across header/settings/chat, Settings preference editor, `/checkout/success` session correlation, `/admin/founders`, and docs** (`kind=story`, `surfaces=[ui, docs]`):
   - Claims **A1 (UI)**, **A2**, **A4**, **A5 (UI)**, **A6 (UI)**, **A7 (UI)**, **A8 (web unit tests + `color-leaks` + `docs/feature-flags.md`)**.
   - Depends on Child 1.
3. **Child 3 — Playwright E2E coverage (`chromium-founder` project + Founder Flow 1, badges, settings, admin, and minimal-mode guard)** (`kind=story`, `surfaces=[e2e, docs]`):
   - Claims **A2 (E2E)**, **A6 (E2E)**, **A7 (E2E)**, **A8 (E2E + `apps/e2e/README.md`)**.
   - Adds a dedicated **`chromium-founder`** Playwright project in `apps/e2e/playwright.config.ts` with its own paired API + Web `webServer` (ports `3005`/`3006` locally and `3104`/`3105` in CI, `workers: 1`, `dependencies: ["setup", "chromium", "mobile", "chromium-playout"]`):
     - Founder API env: `FEATURE_SUBSCRIPTION="true"`, `FOUNDER_SUBSCRIPTION_ENABLED="true"`, `E2E_DISABLE_WORKERS="true"` (skipping pg-boss + playout startup so shared DB/playout state stays completely untouched), `PORT`, `CORS_ORIGIN`, `BETTER_AUTH_URL`, `FRONTEND_URL`, `AUTH_RATE_LIMIT_PROFILE="e2e"`, `TEST_CONTROL_PROFILE="e2e"`, `TEST_CONTROL_SECRET`, `SRS_CALLBACK_SECRET`.
     - Founder Web env: `VITE_FEATURE_SUBSCRIPTION="true"`, `VITE_LAUNCH_MODE="full"`, `VITE_API_URL`, `API_INTERNAL_URL`, `VITE_CACHE_DIR="node_modules/.vite-founder"`.
   - `.forgejo/workflows/test-and-build.yml`'s global `FEATURE_SUBSCRIPTION=false` and `feature-gates.spec.ts` remain 100% untouched (no change needed to `test-and-build.yml` because `playwright.config.ts` spawns the Founder server pair directly with explicit `env` overrides). `founder-supporter.spec.ts` authenticates directly against `chromium-founder`'s own `baseURL` (zero cross-port session coupling) and excludes itself from `chromium`, `mobile`, `chromium-playout`, and `chromium-minimal`. Always-on Founder assertions (`/settings/subscriptions` for a seeded Founder, `/api/me/founder`) also work under `FEATURE_SUBSCRIPTION=false`, while Flow 1 (`/pricing` PWYW card + mailing-list block) runs in `chromium-founder`.
   - Depends on Child 2.

---

### 7. Verification Strategy

- **Unit & Integration (Child 1):**
  - `FounderPreferenceWriteSchema` (normalization via `.transform`, empty-after-trim `"other"` refused, non-`"other"` clears `otherText`) & `FounderPreferenceReadSchema` (unknown/legacy key sets `isListed: false` without failing).
  - Amount bounds (`99` refused, `100` accepted, `10_000_001` refused).
  - Exact machine error codes (`403 FOUNDER_SUBSCRIPTION_DISABLED`, `403 NOT_A_FOUNDER`, `409 ALREADY_SUBSCRIBED`) across `active`, `past_due`, and `incomplete` platform subscriptions on BOTH `POST /api/subscriptions/checkout` and `POST /api/subscriptions/founder/checkout` (while `one_time` remains allowed).
  - `GET /api/subscriptions/founder/config` returns `200 { enabled: false }` (never `404`) when `FEATURE_SUBSCRIPTION=false` or `FOUNDER_SUBSCRIPTION_ENABLED=false`; `config.test.ts` and `tests/helpers/test-constants.ts` updated.
  - Real PostgreSQL webhook integration:
    - Existing fixed-plan webhook regression tests pass under the new `db.transaction` + `onConflictDoNothing().returning()` path, and a mid-handler failure rolls back `payment_events` so replay succeeds.
    - Monthly `checkout.session.completed` + `async_payment_succeeded` creates `founder_contributions`, `founder_supporters` (recording `stripeCustomerId`), and `user_subscriptions` (`plan_founder_monthly`, `customPriceCents`) using retrieved subscription status + `currentPeriodEnd`; failed `retrieveSubscription` fails the webhook with `502` before writing `payment_events` (so Stripe retries, never falling back to `"active"`); out-of-order late `checkout.session.completed` after canceled subscription writes `"canceled"`, never a ghost `"active"`; concurrent duplicate monthly webhook logs `duplicate_platform_subscription_detected` while still recording the paid subscription row.
    - Subsequent `invoice.paid` (`billing_reason: "subscription_cycle"`) records renewal row keyed on `stripe_invoice_id` without double-counting `subscription_create`; `customer.subscription.deleted` marks subscription + initial contribution canceled while preserving `founder_supporters.founderSince`.
    - One-time `checkout.session.completed` records `founder_contributions` + `founder_supporters` (with `stripeCustomerId`, verified reused by `getOrCreateCustomer` without Stripe Search) with zero `user_subscriptions` rows; unpaid `payment_status !== "paid"` and non-`"usd"` currency refuse cleanly without granting Founder status.
    - Preference overwrite race (B4/N2): webhook stores `preference_updated_at = session.created`, Settings stores `now`; stale checkout (`session.created < preference_updated_at`) does NOT overwrite a newer Settings edit or newer checkout, while a newer checkout (`session.created > earlier checkout.created`) DOES update it.
    - `join.ts` regression test: `plan_founder_monthly` (`active: false`) NEVER appears in `/api/join/:handle` response.
  - `GET /api/me` (`isFounder`, `founderSince`), `GET /api/me/founder?sessionId=...` (matches own session, returns `null` for another user's session ID), `PATCH /api/me/founder/preference` (`401` unauth, `403 NOT_A_FOUNDER`, `200` founder update), `GET /api/admin/founders` (`401` unauth, `403` non-admin, `200` admin with accurate counts including `"unset"`/`"unlisted"`, multi-month totals, and stable cursor pagination), chat `resolveUserBadges` returns `"founder"`.
  - `migrations` (`validate-migrations.sh`), `tests`, `platform-lint`, `integration`, `doc-links`.
- **Web Unit & Visual (Child 2):**
  - `getValidReturnTo` tests rejecting `//evil`, `https://evil`, `/\evil.com`, `/\t/evil.com`, `/\n//evil.com`.
  - `/register` `returnTo` preservation across form submit, OAuth `callbackURL`, `/login` link, and `useGuestRedirect` default `/feed` compatibility (`forgot-password`).
  - Logged-out CTA routing (`HeroSection`, `LandingPricing`, `SubscribeCta`), Founder-mode hiding of fixed `PlanCard`s, `VITE_FEATURE_SUBSCRIPTION=false` rendering `<ComingSoon />` + `MailingListSignupForm` on `/pricing`, and `FEATURE_SUBSCRIPTION=false` loader fallback.
  - `FounderCheckoutCard` (`sessionStorage` TTL + logout clear + `zod/mini` validation + `useEffect` restore, prefill for returning Founders, `$1` floor, `"Other"` input, mailing-list fallback).
  - `<FounderBadge />` in `UserMenu`, `/settings/`, `/settings/subscriptions` (still accessible when `VITE_FEATURE_SUBSCRIPTION=false` for Founders), `ChatPanel`, and `ChatUserCard`; `/checkout/success` `session_id` correlation for repeat Founders + search-param preservation in `buildLoginRedirect`; `/admin/founders`; `color-leaks.test.ts`.
  - Visual PNG verification (desktop + mobile) of `/pricing`, `/settings/subscriptions`, and `/admin/founders`.
- **Playwright E2E (Child 3):**
  - `chromium-founder` project (`FEATURE_SUBSCRIPTION=true`, `FOUNDER_SUBSCRIPTION_ENABLED=true`, `VITE_FEATURE_SUBSCRIPTION=true`) verifies Flow 1 logged-out journey: Home `Subscribe` -> `/pricing` -> pick cadence/amount/preference -> Continue -> `/register?returnTo=/pricing` -> register unique `e2e-founder-<uuid>@example.com` -> returns to `/pricing` with choices restored; verifies mailing-list form on `/pricing`.
  - Seeds completed Founder via `POST /api/test-control/founder-supporter`, verifies Founder badge in `UserMenu`, `/settings/`, `/settings/subscriptions`, and Live Chat (`/live`), edits preference in `/settings/subscriptions` and reloads to confirm persistence, verifies `/admin/founders` shows the supporter and updated preference, and cleans up via `DELETE /api/test-control/founder-supporter` (including the throwaway user row) in `afterEach`.
  - Existing `feature-gates.spec.ts` (under flag-off `chromium` / `mobile`) and `chromium-minimal` (`/pricing` -> `/`) continue passing untouched.
