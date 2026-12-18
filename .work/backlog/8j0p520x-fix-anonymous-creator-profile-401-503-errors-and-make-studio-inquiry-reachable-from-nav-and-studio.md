---
id: "8j0p520x-fix-anonymous-creator-profile-401-503-errors-and-make-studio-inquiry-reachable-from-nav-and-studio"
title: "Fix anonymous creator profile 401/503 errors and make Studio inquiry reachable from nav and /studio"
created: "2026-12-18T01:38:15Z"
updated: "2026-12-18T01:38:15Z"
workflow: "dev"
tags: ["bug","review"]
surfaces: ["ui"]
stage: "backlog"
kind: "story"
domain: ["creators","studio"]
---
# Fix anonymous creator profile 401/503 errors and make Studio inquiry reachable from nav and /studio

## Context
Surfaced by the January soft-launch exploratory QA sweep (`e1qtfxsz`, Blockers #4 and #5):
1. Every anonymous load of `/creators/:handle` fires an uncaught `ApiServerError: Unauthorized` `pageerror` (`FollowButton` calls `GET /api/creators/:id/follow` unconditionally with no `catch` even when `isAuthenticated === false`) and a `503 Service Unavailable` `GET /api/merch?creatorId=...` call (`CreatorDetailPage` calls `fetchProducts()` without checking `isFeatureEnabled("merch")`).
2. Under the January soft-launch flag posture (`booking` off), `Studio` in the desktop top nav renders dimmed (`opacity: 0.4`, identical to `Merch`) and `/studio` renders only `"Studio — Coming Soon"` with `"Back to Home"` — leaving `/studio/inquire` completely unreachable from site navigation or `/studio`.

## Acceptance
- **A1 — Zero console/page errors or gated 503 calls on anonymous creator profiles:** Visiting `/creators/:handle` while logged out does not call `GET /api/creators/:id/follow`, does not call `GET /api/merch` when `merch` feature flag is disabled, and emits zero `pageerror` / `ApiServerError` events.
- **A2 — Studio inquiry is discoverable when booking is off:** `Studio` in desktop/mobile navigation is active (not disabled-dimmed) when Studio client inquiries are available, and `/studio` prominently links prospective clients to `/studio/inquire` (while keeping Phase 2 authenticated booking clearly noted as coming soon).
- **A3 — Strengthened unit and E2E oracles:** Update `follow-button.test.tsx`, `creator-detail.test.tsx`, `studio.test.tsx`, and `apps/e2e/tests/creator-profile.spec.ts` so `FollowButton` is tested against unauthenticated state without an inverted 200 mock, `creator-profile.spec.ts` asserts zero `pageerror`/unexpected 4xx/5xx responses, and `/studio` → `/studio/inquire` navigation is verified.
