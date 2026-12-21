---
id: "crnhjvyq-flow-1-logged-out-pricing-founder-pwyw-ui-badges-across-header-settings-chat-and-admin-view"
title: "Flow 1 logged-out pricing, Founder PWYW UI, badges across header/settings/chat, and admin view"
created: "2026-12-21T23:13:52Z"
updated: "2026-12-21T23:13:56Z"
surfaces: ["ui","docs"]
stage: "implementing"
release: "0.5.0"
parent: "2rs0h9sz"
kind: "story"
domain: ["community","identity"]
depends_on: ["qtxm3ky8-founder-schema-webhook-transaction-refactor-join-active-plan-fix-and-founder-apis@done"]
---
## Intent

Deliver Child 2 of parent feature `Founder supporter subscription, preference picker, and logged-out pricing flow`: hardened `returnTo` with query preservation on `/login` and `/register`, Flow 1 logged-out Subscribe CTAs -> `/pricing` + `sessionStorage` draft restore + `MailingListSignupForm` fallback, Founder PWYW UI with verbatim operator copy on `/pricing` and Home, `<FounderBadge />` across `UserMenu`, `/settings/`, `/settings/subscriptions`, `ChatPanel`, and `ChatUserCard`, editable Founder preference in Settings, `/checkout/success` `session_id` correlation, `/admin/founders`, `docs/feature-flags.md` update, and web unit tests + `color-leaks`.

## Acceptance

Claims parent Acceptance lines **A1 (UI)**, **A2**, **A4**, **A5 (UI)**, **A6 (UI)**, **A7 (UI)**, and **A8 (web tests + docs)** per parent `## Design` §5–§7:

- **C2.1 — Hardened `returnTo` & `/register` plumbing:** Harden `getValidReturnTo` (`apps/web/src/lib/return-to.ts`) against `\\` and ASCII control chars; add `parseReturnToTarget(returnTo)` returning `{ to, search? }` used across `login.tsx`, `login-form.tsx`, `register.tsx`, `register-form.tsx`, and `useGuestRedirect(returnTo?)` (defaulting to `/feed` for `forgot-password`). Preserve `returnTo` on `/login` ↔ `/register` links and OAuth `callbackURL`. Extend `AuthState`/`AuthExtras`/`fetchAuthStateServer` with `isFounder` and `founderSince`.
- **C2.2 — Logged-out CTAs, `/pricing` split, & Founder PWYW UI:** Extend `LandingData` and `EMPTY_LANDING_DATA` in `index.tsx` with `founderConfig` (`try/catch` fallback to disabled). Route all logged-out Subscribe CTAs (`HeroSection`, `LandingPricing`, `SubscribeCta`) and Founder-mode platform CTAs to `/pricing`. Split `PricingPage` cleanly into `PricingFlagOffView` (`<ComingSoon />` + `MailingListSignupForm`) and `PricingActiveView` (hiding fixed `PlanCard`s when Founder mode is on, rendering verbatim operator startup-phase copy + public badge note + `FounderCheckoutCard` + `FounderPreferencePicker` + `MailingListSignupForm`). Implement `apps/web/src/lib/founder-draft.ts` (`sessionStorage` with 30-minute TTL, `zod/mini` validation against live config, `useEffect`-only restore, cleared on `UserMenu` logout). Prefill preference from `GET /api/me/founder` for returning Founders.
- **C2.3 — `<FounderBadge />` on all 3 surfaces, Settings editor, `/checkout/success`, & `/admin/founders`:** Create semantic-token `<FounderBadge />` (`apps/web/src/components/subscription/founder-badge.tsx`) and render it in (1) `UserMenu` avatar + dropdown header, (2) `/settings/` profile + `/settings/subscriptions` Founder Supporter card (accessible to Founders even when `VITE_FEATURE_SUBSCRIPTION=false`, with editable `FounderPreferencePicker` stating *"You can change this at any time"* and contribution history), and (3) `ChatPanel` (`BADGE_LABELS.founder`) + `ChatUserCard` (`badges` prop). Update `/checkout/success` to preserve `location.pathname + location.searchStr` in `buildLoginRedirect` and correlate `session_id` via `GET /api/me/founder?sessionId=...`. Add `/admin/founders` + `ADMIN_NAV` entry. Update `docs/feature-flags.md`.
- **C2.4 — Verification:** Unit tests covering every Child 2 item in parent `## Design` §7, `color-leaks.test.ts`, `tests`, `platform-lint`, `doc-links`, and live desktop + mobile screenshot inspection of `/pricing`, `/settings/subscriptions`, and `/admin/founders`.
