---
id: "2rs0h9sz-founder-supporter-subscription-preference-picker-and-logged-out-pricing-flow"
title: "Founder supporter subscription, preference picker, and logged-out pricing flow"
created: "2026-12-21T22:49:59Z"
updated: "2026-12-21T22:49:59Z"
tags: ["design-review","security","integration"]
surfaces: ["schema","api","ui","e2e","docs"]
stage: "designing"
release: "0.5.0"
kind: "feature"
domain: ["community","identity"]
---
## Intent

Replace the jarring logged-out `Subscribe -> /login` dead-end with a clear Support/Subscribe page (`/pricing`), and add a runtime-toggleable startup-phase **Founder Supporter** flow supporting pay-what-you-want monthly and one-time contributions (`>= $1.00`, with suggested presets and free-form input), permanent Founder status and badge across account header, settings, and live chat, and an editable content/services preference picker (`radio` + `"Other"` free text) so early supporters can help steer what S/NC builds next.

## Acceptance

- **A1 — Runtime Founder mode toggle (`FOUNDER_SUBSCRIPTION_ENABLED`):** Server env flag `FOUNDER_SUBSCRIPTION_ENABLED` (default `true`, matching `STUDIO_FREE_DEMO_ENABLED`, wired in `.env.example`, `deploy-demo.yml`, and `deploy-prod.yml`) controls whether startup-phase Founder Supporter checkout is active, exposed to the web app via `GET /api/subscriptions/founder/config` (`enabled`, `minAmountCents`, `maxAmountCents`, `monthlyPresetsCents`, `oneTimePresetsCents`, `preferenceOptions`). Turning `FOUNDER_SUBSCRIPTION_ENABLED=false` disables new Founder checkouts (`403 FOUNDER_SUBSCRIPTION_DISABLED`) and reverts `/pricing` and Home pricing to standard fixed plans without requiring a Vite rebuild, while existing Founders retain their permanent badge, status, and settings preference editor.
- **A2 — Logged-out Subscribe flow (`Flow 1`) & `/register` `returnTo`:** All logged-out Subscribe CTAs (`HeroSection`, `LandingPricing`, `SubscribeCta`) navigate to `/pricing` instead of `/login`. `/register` supports validated `returnTo` search params (matching `/login` + `getValidReturnTo`), preserves `returnTo` across `/login` ↔ `/register` links and OAuth `callbackURL`, and redirects authenticated signups to `getValidReturnTo(returnTo)`. On `/pricing`, clicking Continue while logged out persists the visitor's pending Founder choice (`cadence`, `amountCents`, `preference`) in `sessionStorage`, routes to `/register?returnTo=/pricing`, and restores the selection cleanly upon return. Below the support card on `/pricing`, a secondary block renders `MailingListSignupForm` for visitors not ready to subscribe.
- **A3 — Pay-what-you-want Founder Checkout (monthly + one-time) & Stripe webhooks:** Authenticated `POST /api/subscriptions/founder/checkout` validates `cadence` (`"monthly" | "one_time"`), `amountCents` (integer, `100 <= amountCents <= 10_000_000`, i.e. `$1.00` to `$100,000.00`), and optional `preference` (`option` from configured keys, plus trimmed `otherText <= 280` chars when `option === "other"`), and creates a Stripe Checkout session via dynamic `price_data` (`mode: "subscription"` with `recurring: { interval: "month" }` for monthly; `mode: "payment"` for one-time) carrying verified `userId`, `checkoutKind: "founder"`, `cadence`, `amountCents`, and serialized preference in `metadata` (plus `subscription_data.metadata` on monthly). `POST /api/webhooks/stripe` handles `checkout.session.completed` idempotently:
  - Inserts a `founder_contributions` row (unique on `stripe_checkout_session_id`).
  - Upserts `founder_supporters` (setting permanent `founder_since` on first completion and preserving original `founder_since` on repeat contributions; updating `preference_option` / `preference_other` / `preference_updated_at` when preference metadata is present).
  - For `cadence === "monthly"`, upserts the canonical platform plan `plan_founder_monthly` (`active: false` so it never leaks into fixed-plan lists) and inserts/updates `user_subscriptions` with `custom_price_cents = amountCents` so existing content access, `isPatron`, `/settings/subscriptions`, cancellation, and recurring webhooks (`invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`) work automatically and display the supporter's chosen monthly price. One-time contributions grant permanent Founder status + badge + preference voice without creating an indefinite recurring `user_subscriptions` row.
- **A4 — Operator Founder copy & PWYW picker on `/pricing` and Home:** When Founder mode is enabled, `/pricing` (and Home's `LandingPricing` section) displays the operator's verbatim startup-phase copy (*"We're growing a catalogue of interesting content such as interviews, behind-the-scenes footage, and fan interactions as well as offering subscribers early access to events, releases, products and promotions. However, in our startup phase we're instead offering a pay-what-you-want founder subscription if you're eager to support our mission. We don't know yet the full range of benefits this will include, but it will provide you the opportunity to help decide what content and services we focus on next."*), a Monthly / One-time cadence toggle, suggested preset amounts (`$5 / $10 / $25` monthly; `$10 / $25 / $50` one-time) + free-form custom dollar input (`>= $1`), and the config-driven radio + `"Other"` preference picker explicitly noting *"You can change this at any time in your settings."* Home's `LandingPricing` summarizes the Founder offer with a CTA straight to `/pricing` (never jumping to `/login`).
- **A5 — Editable Founder preference in Settings & `/checkout/success`:** Shared config (`packages/shared/src/founder.ts`) defines the preference options (placeholder labels clearly marked for operator copy swap + `"other"`). Authenticated endpoints `GET /api/me/founder` and `PATCH /api/me/founder/preference` (founder-only `403` for non-founders) return/update the supporter's Founder status, contribution history, and preference. `/settings/subscriptions` displays a **Founder Supporter** section (Founder badge + join date, editable radio + `"Other"` preference form stating *"Change at any time"*, and contribution history alongside any active recurring subscriptions), `/settings/` surfaces the Founder badge + link to edit preference, and `/checkout/success` recognizes both monthly and one-time Founder completions (polling `/api/me/founder` alongside `/api/subscriptions/mine`) with immediate confirmation and preference summary.
- **A6 — Founder badge/icon across all 3 surfaces:** `GET /api/me` returns `isFounder: boolean` and `founderSince: string | null` (threaded through `fetchAuthStateServer()` and `useAuthExtras()`). A shared `<FounderBadge />` component renders the Founder icon/pill across all 3 requested surfaces:
  1. Account/profile header (`UserMenu` avatar badge + dropdown header)
  2. Settings (`/settings/` profile card + `/settings/subscriptions` Founder Supporter card)
  3. Live chat (`BadgeType` extended to `"platform" | "creator" | "founder"`, resolved in `apps/api/src/services/chat.ts` from `founder_supporters` and rendered in `ChatPanel` + `ChatUserCard`).
- **A7 — Admin visibility & minimal launch mode isolation:** Admin-only `GET /api/admin/founders` returns aggregated preference counts and paginated Founder supporters with contribution totals, surfaced on `/admin/founders` (added to `ADMIN_NAV`). Minimal launch mode (`VITE_LAUNCH_MODE=minimal`) continues redirecting `/pricing` to `/` unchanged.
- **A8 — Verification & docs:** Drizzle migration generated via `drizzle-kit`; API unit + real PostgreSQL integration tests; web unit tests + `color-leaks`; Playwright E2E (with e2e-only `POST /api/test-control/founder-supporter` helper scoped strictly to reserved `e2e-founder-*@example.com` addresses) covering Flow 1 (`/pricing` -> `/register?returnTo=/pricing` -> restored choice + mailing-list fallback), Founder badge across UserMenu/Settings/Chat, preference editing in Settings, `/admin/founders`, and minimal-mode `/pricing` redirect; standing docs updated (`docs/feature-flags.md`, `.env.example`).

## Boundaries

- Do not alter Better Auth's core `users` table schema; store Founder supporter state in dedicated `founder_supporters` and `founder_contributions` tables (plus nullable `custom_price_cents` on `user_subscriptions`).
- Do not change minimal-mode Prod redirects (`/pricing` stays redirected to `/` until banking/Stripe go live).
- Do not fabricate final operator copy for the content/services preference options; place clearly labeled, easily swappable placeholder options in `packages/shared/src/founder.ts` so the operator can substitute exact labels after delivery.

## Design

### 1. Problem, Constraints & Chosen Alternatives

Today, all unauthenticated `Subscribe` CTAs (`HeroSection`, `LandingPricing`, `SubscribeCta`, `/pricing`) redirect straight to `/login` without context or return URL, and `/pricing` only supports fixed pre-created Stripe Prices. For the `0.5.0` startup phase, S/NC needs:
1. A calm, transparent Subscribe/Support entry at `/pricing` with Flow 1 account handoff (`/pricing` -> `/register?returnTo=/pricing` -> restored selection -> Stripe Checkout) plus a free mailing-list fallback.
2. A runtime-toggleable **Founder Supporter** mode supporting pay-what-you-want (PWYW) **monthly** and **one-time** contributions (`>= $1.00`), permanent Founder identity/badge across account header, settings, and live chat, and an editable content/services preference picker (`radio` + `"Other"` free text).

**Key alternatives compared:**

- **Account handoff (chosen: Flow 1 `/pricing` -> `/register?returnTo=/pricing`):**
  - *Rejected:* Guest Stripe Checkout before account creation (creates unclaimed-payment / account-merge spoofing risks and requires email-claim tokens + monthly cancellation without an account) and embedded inline auth forms on `/pricing` (OAuth still leaves the page and returns via `callbackURL`, duplicating the auth surface without eliminating `returnTo` + `sessionStorage`).
  - *Chosen:* Route all logged-out Subscribe CTAs to `/pricing`, persist pending choice (`cadence`, `amountCents`, `preference`) in `sessionStorage`, add validated `returnTo` to `/register` (matching `/login` + `getValidReturnTo`), preserve `returnTo` across `/login` ↔ `/register` links and OAuth `callbackURL`, and restore the draft on `/pricing` with a clear one-click Checkout action (never auto-redirecting out of the site unexpectedly).
- **Founder state & PWYW Stripe persistence (chosen: dedicated `founder_supporters` + `founder_contributions` tables + nullable `user_subscriptions.custom_price_cents`):**
  - *Rejected:* Adding columns directly to Better Auth's core `users` table (couples app billing data to auth-managed schema) or creating dynamic `subscription_plans` rows per checkout (pollutes `subscription_plans` and breaks `stripe_price_id UNIQUE`).
  - *Chosen:* Store permanent Founder identity + editable preference in `founder_supporters` (`user_id` PK) and every completed contribution (monthly or one-time) in `founder_contributions` (`stripe_checkout_session_id` UNIQUE). For `cadence === "monthly"`, also upsert one canonical inactive platform plan (`id = "plan_founder_monthly"`, `type = "platform"`, `active = false`, `price = 0`, `interval = "month"`, `stripe_price_id = "price_founder_pwyw"`) and insert into `user_subscriptions` with `custom_price_cents = amountCents`. This gives monthly Founder subscribers full platform entitlements (`content-access.ts`, `creator-list.ts`, `isPatron`, `/settings/subscriptions`, cancellation, and recurring webhook sync) automatically while keeping fixed-plan queries clean (`active = true`) and keeping one-time contributions cleanly separated from indefinite recurring entitlements.
- **Founder mode toggle (chosen: runtime server env `FOUNDER_SUBSCRIPTION_ENABLED`):**
  - *Rejected:* Build-time `VITE_*` only (requires full web rebuild to graduate from Founder mode to fixed plans).
  - *Chosen:* Runtime server env `FOUNDER_SUBSCRIPTION_ENABLED` (default `true`, identical to `STUDIO_FREE_DEMO_ENABLED`) served via public `GET /api/subscriptions/founder/config` and loaded in SSR route loaders. Flipping `FOUNDER_SUBSCRIPTION_ENABLED=false` + restarting `snc-api` immediately disables new Founder checkouts (`403 FOUNDER_SUBSCRIPTION_DISABLED`) and reverts `/pricing` + Home to standard plans, while keeping `/api/me`, `/api/me/founder`, `/api/me/founder/preference`, chat badges, and `/admin/founders` active permanently.
- **Stripe PWYW mechanics (chosen: dynamic `price_data` for both cadences):**
  - Stripe's hosted `custom_unit_amount` does not support `mode: "subscription"`. Using server-validated `amountCents` (`100 <= amountCents <= 10_000_000`) from our UI with `price_data` (`currency: "usd"`, `unit_amount: amountCents`, `product_data`, plus `recurring: { interval: "month" }` for monthly) works uniformly for both `mode: "subscription"` and `mode: "payment"`.

---

### 2. Shared Contracts (`@snc/shared`)

- **New module `packages/shared/src/founder.ts`** (re-exported from `packages/shared/src/index.ts`):
  - Constants:
    - `FOUNDER_MIN_AMOUNT_CENTS = 100` (`$1.00`; note US Stripe fee is `2.9% + $0.30`, so UI presets nudge well above the fixed fee while honoring the `$1.00` floor)
    - `FOUNDER_MAX_AMOUNT_CENTS = 10_000_000` (`$100,000.00`)
    - `FOUNDER_MONTHLY_PRESETS_CENTS = [500, 1000, 2500] as const`
    - `FOUNDER_ONE_TIME_PRESETS_CENTS = [1000, 2500, 5000] as const`
    - `FOUNDER_CADENCES = ["monthly", "one_time"] as const`
    - `FOUNDER_CONTRIBUTION_STATUSES = ["completed", "active", "past_due", "canceled"] as const`
    - `FOUNDER_PREFERENCE_OTHER_MAX_LENGTH = 280`
    - `FOUNDER_PREFERENCE_OPTIONS`: typed `readonly` array of `{ readonly key: string; readonly label: string; readonly description: string }` — clearly commented placeholder options ready for 1-file copy swap:
      - `interviews_bts` ("Interviews and behind-the-scenes content")
      - `live_sessions` ("Live sessions and studio performances")
      - `artist_services` ("Artist recording, release, and production services")
      - `community_events` ("Community events, early access, and merch")
      - `other` ("Other")
    - `FOUNDER_PREFERENCE_KEYS` derived directly from `FOUNDER_PREFERENCE_OPTIONS`.
  - Zod schemas + inferred types:
    - `FounderCadenceSchema`, `FounderContributionStatusSchema`, `FounderPreferenceKeySchema`
    - `FounderPreferenceSchema`: `z.object({ option: FounderPreferenceKeySchema, otherText: z.string().trim().max(FOUNDER_PREFERENCE_OTHER_MAX_LENGTH).nullable().optional() }).superRefine(...)` — requires non-empty `otherText` when `option === "other"`, and normalizes/forbids non-null `otherText` when `option !== "other"`.
    - `FounderConfigResponseSchema`: `{ enabled, minAmountCents, maxAmountCents, monthlyPresetsCents, oneTimePresetsCents, preferenceOptions }`.
    - `FounderCheckoutRequestSchema`: `{ cadence, amountCents: z.number().int().min(FOUNDER_MIN_AMOUNT_CENTS).max(FOUNDER_MAX_AMOUNT_CENTS), preference?: FounderPreferenceSchema | null }`.
    - `FounderContributionSchema`, `FounderMeResponseSchema` (`{ isFounder, founderSince, preference, contributions }`), `UpdateFounderPreferenceRequestSchema` (`FounderPreferenceSchema`), `AdminFounderSummarySchema`, `AdminFoundersResponseSchema` (`{ totalFounders, preferenceCounts, otherWriteIns, items, nextCursor }`).
- **Existing `packages/shared/src/chat.ts`:**
  - Extend `BADGE_TYPES` to `["platform", "creator", "founder"] as const` so `BadgeType` and `BadgeTypeSchema` include `"founder"`.

---

### 3. Database Schema & Migration (`apps/api/src/db/schema/subscription.schema.ts`)

Add to `subscription.schema.ts` (one domain, one file; generate migration via `bun run --filter @snc/api db:generate` and apply with `db:migrate`):

1. **`user_subscriptions` (alter, additive/nullable):**
   - Add `customPriceCents: integer("custom_price_cents")` (nullable; CHECK `custom_price_cents IS NULL OR custom_price_cents >= 100`).
   - When non-null, `toSubscriptionWithPlanResponse` returns `plan: { ...plan, price: sub.customPriceCents }`.
2. **`founder_supporters` (new table):**
   - `userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" })`
   - `founderSince: timestamp("founder_since", { withTimezone: true }).notNull().defaultNow()`
   - `preferenceOption: text("preference_option")`
   - `preferenceOther: text("preference_other")`
   - `preferenceUpdatedAt: timestamp("preference_updated_at", { withTimezone: true })`
   - `createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()`
   - `updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()`
   - `CHECK` constraint: `preference_other IS NULL OR preference_option = 'other'` (and `preference_option IS NULL OR preference_option IN ('interviews_bts','live_sessions','artist_services','community_events','other')`).
3. **`founder_contributions` (new table):**
   - `id: text("id").primaryKey()` (`fnd_<uuid>`)
   - `userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" })`
   - `stripeCheckoutSessionId: text("stripe_checkout_session_id").notNull().unique()`
   - `stripePaymentIntentId: text("stripe_payment_intent_id")`
   - `stripeSubscriptionId: text("stripe_subscription_id")`
   - `cadence: text("cadence").notNull()` (`CHECK (cadence IN ('monthly', 'one_time'))`)
   - `amountCents: integer("amount_cents").notNull()` (`CHECK (amount_cents >= 100)`)
   - `currency: text("currency").notNull().default("usd")`
   - `status: text("status").notNull()` (`CHECK (status IN ('completed', 'active', 'past_due', 'canceled'))`)
   - `createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()`
   - `updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()`
   - Indexes: `founder_contributions_user_created_idx (user_id, created_at)`, `founder_contributions_stripe_sub_idx (stripe_subscription_id)`.

---

### 4. Backend Architecture, Routes, Trust Boundaries & Failure Modes

- **Config (`apps/api/src/config.ts`):**
  - Add `FOUNDER_SUBSCRIPTION_ENABLED: booleanFlag` (default `true`). Wire in `.env.example`, `.forgejo/workflows/deploy-demo.yml`, and `.forgejo/workflows/deploy-prod.yml` (defaulting `'true'` on Demo and `'true'` on Prod — note Prod stays in `VITE_LAUNCH_MODE=minimal` where `/pricing` redirects to `/` until banking/Stripe go live, and setting `FOUNDER_SUBSCRIPTION_ENABLED=false` disables Founder mode at runtime without rebuild).
- **Service (`apps/api/src/services/founder-supporter.ts`):**
  - Pure domain service (zero Hono imports, returning `Result<T, AppError>`, JSDoc contracts on all exports):
    - `getFounderConfig()`: returns `FounderConfigResponse` from `config.FOUNDER_SUBSCRIPTION_ENABLED` and `@snc/shared` constants.
    - `createFounderCheckout(userId, email, input)`:
      - Refuses with `ForbiddenError("FOUNDER_SUBSCRIPTION_DISABLED", ...)` when `!config.FOUNDER_SUBSCRIPTION_ENABLED`.
      - When `input.cadence === "monthly"`, checks for an existing active platform subscription in `user_subscriptions` and refuses with `ConflictError("ALREADY_SUBSCRIBED", ...)` so a user cannot accidentally double-subscribe monthly (repeat `one_time` contributions remain allowed).
      - Ensures Stripe customer (`getOrCreateCustomer`) and calls `createFounderCheckoutSession` in `apps/api/src/services/stripe.ts`:
        - `mode: input.cadence === "monthly" ? "subscription" : "payment"`
        - `line_items`: `[{ quantity: 1, price_data: { currency: "usd", unit_amount: input.amountCents, product_data: { name: input.cadence === "monthly" ? "S/NC Founder Supporter (Monthly)" : "S/NC Founder Supporter (One-Time)" }, ...(input.cadence === "monthly" ? { recurring: { interval: "month" } } : {}) } }]`
        - `metadata`: `{ checkoutKind: "founder", userId, cadence: input.cadence, amountCents: String(input.amountCents), ...(preference ? { preferenceOption: preference.option, ...(preference.otherText ? { preferenceOther: preference.otherText } : {}) } : {}) }` (flat keys, all well below Stripe's 500-char metadata limit).
        - For monthly, also mirrors `{ checkoutKind: "founder", userId, cadence: "monthly" }` onto `subscription_data.metadata`.
        - `success_url`: `${baseUrl}/checkout/success?kind=founder&cadence=${input.cadence}`, `cancel_url`: `${baseUrl}/checkout/cancel`.
    - `recordFounderCheckoutCompleted(session: Stripe.Checkout.Session)`:
      - Verifies `session.metadata?.checkoutKind === "founder"`, `session.payment_status === "paid"`, non-empty `userId`, and Stripe-authoritative `amountCents = session.amount_total ?? Number(session.metadata.amountCents)` (`>= 100`). Derives `cadence` from `session.mode` (`"subscription" -> "monthly"`, `"payment" -> "one_time"`).
      - Validates optional `preferenceOption` / `preferenceOther` through `FounderPreferenceSchema.safeParse(...)`; malformed metadata is logged and ignored safely rather than failing the webhook.
      - Runs inside `db.transaction(...)`:
        1. Inserts into `founder_contributions` with `onConflictDoNothing({ target: founderContributions.stripeCheckoutSessionId })` (strictly idempotent on replays).
        2. Upserts `founder_supporters`: inserts `(userId, founderSince: now, preference...)`, on conflict keeps original `founderSince` untouched and updates `preferenceOption` / `preferenceOther` / `preferenceUpdatedAt` only when a valid preference was provided in this session.
        3. For `cadence === "monthly"`: requires `stripeSubscriptionId` and `stripeCustomerId`; ensures canonical `plan_founder_monthly` exists (`onConflictDoNothing`), then inserts `user_subscriptions` (`planId: "plan_founder_monthly"`, `customPriceCents: amountCents`, `status: "active"`) with `onConflictDoNothing({ target: userSubscriptions.stripeSubscriptionId })`.
    - `syncFounderContributionSubscriptionStatus(stripeSubscriptionId, status)`: updates matching `founder_contributions.status` on `invoice.paid` (`"active"`), `invoice.payment_failed` (`"past_due"`), `customer.subscription.updated` (mapped status), and `customer.subscription.deleted` (`"canceled"`). Never alters `founder_supporters.founderSince`.
    - `getMyFounderStatus(userId)`: returns `{ isFounder, founderSince, preference, contributions }` (single `Promise.all` of supporter row + bounded contribution rows ordered newest-first).
    - `updateMyFounderPreference(userId, preference)`: checks `founder_supporters` row exists (returns `ForbiddenError("NOT_A_FOUNDER", ...)` if not), updates `preferenceOption`, `preferenceOther` (`null` when `option !== "other"`), and `preferenceUpdatedAt = now`.
    - `listAdminFounders({ cursor, limit })`: returns `totalFounders`, aggregated `preferenceCounts` (SQL `GROUP BY preference_option`, including `"unset"`), bounded recent `"other"` write-ins, and cursor-paginated Founder rows (`userId`, `name`, `email`, `founderSince`, `preference`, `totalContributedCents`, `contributionCount`, `hasActiveMonthly`). Zero N+1 queries.
- **Webhook handling (`apps/api/src/routes/webhook.routes.ts`):**
  - Keep raw-body Stripe signature verification (`verifyWebhookSignature`) first.
  - Run `payment_events` idempotency insert + event handler inside `db.transaction(...)` (or insert `payment_events` inside the transaction with handler) so a transient DB failure rolls back `payment_events` and allows Stripe's retry to succeed cleanly, while unique-constraint violation `23505` still returns `200 { received: true }` immediately.
  - Dispatch `checkout.session.completed` to `recordFounderCheckoutCompleted` when `data.metadata?.checkoutKind === "founder"`, otherwise existing fixed-plan `handleCheckoutCompleted`.
  - On `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, also call `syncFounderContributionSubscriptionStatus`.
- **Routes & Mounting (`apps/api/src/app.ts`):**
  - Under `/api/subscriptions` (when `features.subscription` is enabled):
    - `GET /api/subscriptions/founder/config` (public, no auth)
    - `POST /api/subscriptions/founder/checkout` (`requireAuth`, `validator("json", FounderCheckoutRequestSchema)`)
  - Under always-on `/api/me` (`apps/api/src/routes/me.routes.ts` + new `apps/api/src/routes/founder-me.routes.ts` mounted at `/api/me/founder`):
    - `GET /api/me` adds `isFounder: boolean` and `founderSince: string | null` (fetched in the existing `Promise.all` alongside `roles` and `isPatron`).
    - `GET /api/me/founder` (`requireAuth`)
    - `PATCH /api/me/founder/preference` (`requireAuth`, `validator("json", UpdateFounderPreferenceRequestSchema)`)
  - Under always-on `/api/admin/founders` (`apps/api/src/routes/admin-founders.routes.ts`):
    - `GET /api/admin/founders` (`requireAuth`, `requireRole("admin")`, cursor pagination)
  - Chat (`apps/api/src/services/chat.ts`):
    - `resolveUserBadges(userId, room)` checks `founder_supporters` in `Promise.all` with `userSubscriptions` and pushes `"founder"` when present.
  - E2E test-control (`apps/api/src/routes/test-control.routes.ts`, active ONLY when `TEST_CONTROL_PROFILE=e2e && NODE_ENV !== "production"` + `x-test-control-secret`):
    - `POST /api/test-control/founder-supporter` and `DELETE /api/test-control/founder-supporter`: strictly gated to reserved `^e2e-founder-[a-z0-9-]+@example\.com$` addresses, calling the real `recordFounderCheckoutCompleted` service path with a synthetic paid session object (never bypassing domain logic) and cleaning up test rows on delete.

---

### 5. Frontend Architecture & UX Surfaces (`apps/web`)

1. **Auth & `returnTo` plumbing:**
   - `apps/web/src/routes/register.tsx`: add `validateSearch: z.object({ returnTo: z.optional(z.string()) })`, pass `returnTo` to `useGuestRedirect(returnTo)` and `RegisterForm({ returnTo })`, and pass `search={returnTo ? { returnTo } : {}}` on the `"Log in"` link (and symmetrically from `login.tsx`'s `"Sign up"` link).
   - `apps/web/src/components/auth/register-form.tsx`: navigate to `getValidReturnTo(returnTo)` on email signup and pass `callbackURL={getValidReturnTo(returnTo)}` to `SocialLoginButtons`.
   - `apps/web/src/lib/auth.ts` & `apps/web/src/lib/api-server.ts`: extend `AuthState` and `AuthExtras` with `isFounder: boolean` and `founderSince: string | null` (default `false` / `null`).
2. **Logged-out Subscribe CTAs -> `/pricing`:**
   - `HeroSection`: logged-out primary button navigates to `/pricing` (and logged-in non-subscriber navigates to `/pricing` when `founderEnabled` or `plans.length === 0`, instead of auto-launching fixed checkout).
   - `LandingPricing`: when `founderEnabled`, renders the operator's verbatim startup-phase copy with a `"Support the Collective"` `<Link to="/pricing">` CTA; when disabled, renders fixed plans whose logged-out Subscribe buttons navigate to `/pricing` (or `/register?returnTo=/pricing` from `/pricing`).
   - `SubscribeCta`: logged-out `<Link to="/login">` changes to `<Link to="/pricing">`.
3. **Support / Subscribe page (`apps/web/src/routes/pricing.tsx` + `apps/web/src/components/subscription/founder-checkout-card.tsx`):**
   - Route `loader` fetches `/api/subscriptions/plans?type=platform` and `/api/subscriptions/founder/config` concurrently.
   - When `founderConfig.enabled`:
     - Renders operator's verbatim startup-phase copy.
     - `FounderCheckoutCard`:
       - Monthly / One-time toggle (Ark `RadioGroup` or accessible native radio group).
       - Suggested presets (`$5 / $10 / $25` monthly; `$10 / $25 / $50` one-time) + free-form custom dollar input (`>= $1.00`, validated with `zod/mini`).
       - `FounderPreferencePicker` (shared component reused in Settings): radio group of `FOUNDER_PREFERENCE_OPTIONS`, conditional text input when `"other"` is selected (`maxLength={280}`), with helper copy *"You can change this at any time in your settings."*
       - Logged-out click saves `{ cadence, amountCents, preference }` to `sessionStorage` (`snc:pending-founder-checkout`) and navigates to `/register?returnTo=/pricing`.
       - Returning authenticated restores any valid `sessionStorage` draft, clears it, and shows a calm confirmation notice so the user clicks **Continue to Stripe Checkout** explicitly.
       - Active monthly subscribers see Monthly disabled with a clear note pointing to Settings, while One-time remains available.
   - Below the support card (both modes): calm `"Not ready to subscribe?"` section embedding `MailingListSignupForm`.
4. **`<FounderBadge />` across all 3 requested surfaces (`apps/web/src/components/subscription/founder-badge.tsx`):**
   - Semantic-token pill with `Sparkles` icon (`aria-hidden="true"`) + `"Founder"` label (`size: "sm" | "md"`), zero raw hex colors.
   - **Surface 1 (Account/profile header):** `UserMenu` adds a Founder ring/indicator on the avatar trigger (or combines cleanly with `patronAvatar`) and renders `<FounderBadge size="sm" />` inside the menu header next to the user's name.
   - **Surface 2 (Settings):** `/settings/` renders `<FounderBadge />` + a link to `/settings/subscriptions` (`"Update Founder preference"`) in the profile header when `isFounder`; `/settings/subscriptions` renders a **Founder Supporter** card showing `<FounderBadge />`, join date (`Founder since ...`), the editable `FounderPreferencePicker` (stating *"You can change this at any time."* with Save button + status feedback), and the supporter's contribution history alongside active recurring subscriptions.
   - **Surface 3 (Live chat):** `ChatPanel` adds `founder: "Founder"` to `BADGE_LABELS` and renders a dedicated `.badgeFounder` semantic-token chip next to the username; `ChatUserCard` accepts/displays the user's `badges` (including `<FounderBadge size="sm" />`) in its identity header.
5. **Checkout Success (`apps/web/src/routes/checkout/success.tsx`):**
   - Polls both `fetchMySubscriptions()` and `fetchMyFounderStatus()` (so one-time Founder contributions resolve immediately without waiting for an active recurring subscription!) and displays Founder welcome copy + link to `/settings/subscriptions` to review or change their content preference.
6. **Admin Founders (`apps/web/src/routes/admin/founders.tsx` + `ADMIN_NAV`):**
   - Adds `{ to: "/founders", label: "Founders" }` to `ADMIN_NAV`.
   - Shows total Founders, aggregated preference counts per option (with recent `"Other"` write-ins), and cursor-paginated supporter table/cards.

---

### 6. Decomposition Into Child Stories (Prose — Carved After Design Review Passes)

1. **Child 1 — Founder schema, Stripe PWYW checkout & webhooks, `/api/me` + preference API, chat badge, admin API, and test-control helper** (`kind=story`, `surfaces=[schema, api, docs]`, `tags=[security, integration]`):
   - Claims **A1 (backend/deploy/env)**, **A3**, **A5 (API)**, **A6 (API/chat badge)**, **A7 (API)**, **A8 (migration + unit/integration tests)**.
   - Runs first so all shared contracts, DB tables, and HTTP endpoints are in place for Child 2 and Child 3.
2. **Child 2 — Logged-out Flow 1 `/pricing` + `/register` `returnTo`, Founder PWYW UI, `<FounderBadge />` across header/settings/chat, Settings preference editor, `/checkout/success`, `/admin/founders`, and docs** (`kind=story`, `surfaces=[ui, docs]`):
   - Claims **A1 (UI)**, **A2**, **A4**, **A5 (UI)**, **A6 (UI)**, **A7 (UI)**, **A8 (web tests + `color-leaks` + `docs/feature-flags.md`)**.
   - Depends on Child 1.
3. **Child 3 — Playwright E2E coverage for Flow 1, Founder badges, preference editing, and `/admin/founders`** (`kind=story`, `surfaces=[e2e]`):
   - Claims **A2 (E2E)**, **A6 (E2E)**, **A7 (E2E)**, **A8 (E2E)**.
   - Depends on Child 2.

---

### 7. Verification Strategy

- **Unit & Integration (Child 1):**
  - `FounderPreferenceSchema` & amount bounds (`$0.99` refused, `$1.00` accepted, `$100,000.01` refused, `"other"` with empty text refused, non-`"other"` with `otherText` normalized/refused).
  - `POST /api/subscriptions/founder/checkout` authz (`401` unauth), disabled flag (`403 FOUNDER_SUBSCRIPTION_DISABLED`), duplicate active monthly (`409 ALREADY_SUBSCRIBED`, while `one_time` succeeds), monthly vs one-time Stripe `price_data` payload shape.
  - Real PostgreSQL webhook integration: monthly `checkout.session.completed` creates `founder_contributions`, `founder_supporters`, `plan_founder_monthly`, and `user_subscriptions` (`customPriceCents`), replays are idempotent (`23505` / `onConflictDoNothing`), `customer.subscription.deleted` marks subscription & contribution canceled while preserving `founder_supporters.founderSince`; one-time `checkout.session.completed` creates `founder_contributions` + `founder_supporters` with zero `user_subscriptions` rows; unpaid `payment_status !== "paid"` refuses cleanly without granting Founder status.
  - `GET /api/me` (`isFounder`, `founderSince`), `GET /api/me/founder`, `PATCH /api/me/founder/preference` (`401` unauth, `403 NOT_A_FOUNDER` for non-founders, `200` for founders updating radio + `"other"` and switching away clears `preferenceOther`), `GET /api/admin/founders` (`401` unauth, `403` non-admin, `200` admin with accurate aggregates + pagination), chat `resolveUserBadges` returns `"founder"`.
  - `migrations` check (`validate-migrations.sh`), `tests`, `platform-lint`, `integration`, `doc-links`.
- **Web Unit & Visual (Child 2):**
  - Unit tests for `/register` `returnTo` (including open-redirect rejection), logged-out CTA navigation (`HeroSection`, `LandingPricing`, `SubscribeCta`), `FounderCheckoutCard` (`sessionStorage` save/restore, cadence presets, `$1` floor validation, `"Other"` input, mailing-list fallback), `<FounderBadge />` in `UserMenu`, `/settings/`, `/settings/subscriptions`, `ChatPanel`, `ChatUserCard`, `/checkout/success` (both monthly & one-time), `/admin/founders`, and `color-leaks.test.ts`.
  - Visual screenshot verification (desktop + mobile) of `/pricing` (Founder mode), `/settings/subscriptions` (Founder card + preference picker), and `/admin/founders`.
- **Playwright E2E (Child 3):**
  - Flow 1 logged-out journey: Home `Subscribe` -> `/pricing` -> pick cadence/amount/preference -> Continue -> `/register?returnTo=/pricing` -> register reserved `e2e-founder-*@example.com` account -> returns to `/pricing` with choices restored; also verifies mailing-list form on `/pricing`.
  - Seed completed Founder via e2e-only `POST /api/test-control/founder-supporter`, verify Founder badge in `UserMenu`, `/settings/`, `/settings/subscriptions`, and Live Chat (`/live`), edit preference in `/settings/subscriptions` and reload to confirm persistence, verify `/admin/founders` shows the supporter and updated preference, and confirm `chromium-minimal` `/pricing` -> `/` redirect remains intact. Clean up test rows in `afterEach`.
