---
id: "2jawed7f-eliminate-ssr-hydration-flashes-duplicate-auth-fetches-and-ui-qa-bugs"
title: "Eliminate SSR hydration flashes, duplicate auth fetches, and UI QA bugs"
created: "2026-12-22T19:44:37Z"
updated: "2026-12-22T19:45:10Z"
tags: ["review"]
surfaces: ["ui","code"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["identity","community"]
---
# Eliminate SSR hydration flashes, duplicate auth fetches, and UI QA bugs

## Intent

Eliminate the SSR hydration flashes, duplicate auth/subscription API waterfalls, blank SSR auth/settings/admin screens, timezone-sensitive date hydration mismatches, notification state bugs, and internal hard-reload links surfaced in the 2026-12-22 full-app audit.

## Acceptance

- **A1 — Remove above-the-fold SSR `fadeIn` opacity-0 flashes:** Remove `animation: fadeIn ...` from top-level SSR page and hero wrappers (`pricing.module.css`, `studio.module.css`, `hero-section.module.css`, `landing-section.module.css`, `coming-up.module.css`, `feed.module.css`, `creators.module.css`, `projects.module.css`, `calendar.module.css`) so server-rendered content paints visible immediately (keep `fadeIn` on ephemeral overlays/modals/menus).
- **A2 — Single root AuthExtras & Subscriptions state (zero header flash, zero duplicate fetches):**
  - Replace per-component `useAuthExtras()` fetching (`apps/web/src/lib/auth.ts`, `nav-bar.tsx`, `user-menu.tsx`, `settings/*`) with a root context seeded from `__root.tsx`'s SSR `authState` so `serverAuth` is held until `/api/me` settles (eliminating the RTT flash where Founder/Patron rings and role items disappear) and `GET /api/me` fires at most once per user-id change (never 2–3×).
  - Deduplicate `GET /api/subscriptions/mine` across `/` (`FullLandingPage`, `HeroSection`, `LandingPricing`) and `/pricing` (`PricingActiveView`) via shared state/context (1 fetch max instead of 2–3×); gate `FounderCheckoutCard`'s `GET /api/me/founder` call on `isFounder`; share `authState` from `__root.tsx` `beforeLoad` context so authed routes don't call `fetchAuthStateServer()` twice on SSR.
  - Ensure Ark UI `UserMenu` dropdown content does not leak inline links into `<header>` during SSR before hydration (`lazyMount` / portal or proper hidden state).
  - Surface `"Subscriptions"` in `UserMenu` (`auth-menu-items.ts`) when `isFeatureEnabled("subscription") || isFounder` so Founders can reach `/settings/subscriptions` even when `VITE_FEATURE_SUBSCRIPTION=false`.
- **A3 — Eliminate blank SSR flashes on `/login`, `/register`, `/settings/*`, and `/admin/founders` + fix double-cancel:**
  - `/login` and `/register`: redirect already-authenticated visitors in `beforeLoad` via SSR `authState`, render the full guest form on SSR (no `return null` on `session.isPending`), never unmount `<LoginForm>` on background session refetch (preserving typed input), and avoid reading `window.location.search` during render in `getOidcAuthorizeUrl()`.
  - `/settings/` and `/settings/subscriptions`: use SSR `authState` + route loader (`fetchApiServer`) for `/api/me/founder` and `/api/subscriptions/me` so Founders never see a blank page or 3-hop 400px jump; pass `cancelingId` into `<SubscriptionList>` so Cancel disables while pending.
  - `/admin/founders`: add a `Route.loader` fetching initial `/api/admin/founders?limit=50` via `fetchApiServer` and gate the summary section during loading so `"0 Founders"` never flashes.
  - `/checkout/success`: initialize `isLoading` from `sessionId !== undefined && sessionId !== ""` so absent `session_id` never flashes a 1-frame spinner.
- **A4 — Timezone-safe SSR dates, Notification fixes, `sessionStorage` safety, internal `<Link>`s & valid landmarks:**
  - Eliminate SSR-vs-browser timezone/locale mismatches in `landing/event-card.tsx`, `studio-inquiries-inbox.tsx`, `format.ts` (`formatRelativeDate` UTC fallback), `content-row.tsx`, mobile `pending-bookings-table.tsx`, and calendar components (`calendar-grid.tsx` / `event-card.tsx` / `event-list.tsx` / `use-calendar-navigation.ts`).
  - Fix `NotificationProvider` to derive `userId` from live session (with SSR fallback) and call `router.invalidate()` on sign-in/sign-out; track `wsCount: number | null` so `NotificationBell` honors `0` updates cleanly; memoize `NotificationContext` value; add pathname selectors to `useRouterState()` in `nav-bar.tsx` and `bottom-tab-bar.tsx`.
  - Guard `window.sessionStorage` inside `try/catch` in `founder-draft.ts` `defaultStorage()`.
  - Replace internal `<a href>` / `window.location.href` with TanStack Router `<Link>` / `navigate()` in `footer.tsx`, `global-player.tsx` ("Go to content"), `set-password-banner.tsx`, and `use-notifications.ts`.
  - Change outer `<main>` to `<article>` in `privacy.tsx` and `emissions.tsx` to eliminate nested `<main>` landmarks.
- **A5 — Verification:** Unit tests covering every fix (auth deduplication, guest SSR render + focus-refetch input preservation, `cancelingId` disabled state, `NotificationBell` zero-clear, `founder-draft` throwing `sessionStorage`, timezone-safe dates, no nested `<main>`), all NextUp checks (`tests`, `platform-lint`, `doc-links`), live Chromium runtime probe confirming zero authed header flash & zero duplicate `/api/me` / `/api/subscriptions/mine`, and cold cross-family closing review pass.
