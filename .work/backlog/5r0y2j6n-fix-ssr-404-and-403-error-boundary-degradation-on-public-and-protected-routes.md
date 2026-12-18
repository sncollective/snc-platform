---
id: "5r0y2j6n-fix-ssr-404-and-403-error-boundary-degradation-on-public-and-protected-routes"
title: "Fix SSR 404 and 403 error-boundary degradation on public and protected routes"
created: "2026-12-18T01:38:12Z"
updated: "2026-12-18T01:38:12Z"
workflow: "dev"
tags: ["bug","review"]
surfaces: ["ui"]
stage: "backlog"
kind: "story"
domain: ["creators","studio"]
---
# Fix SSR 404 and 403 error-boundary degradation on public and protected routes

## Context
Surfaced by the January soft-launch exploratory QA sweep (`e1qtfxsz`, Blockers #1 and #2):
1. Unknown handles on `/creators/nonexistent-band`, `/creators/nonexistent-band/press`, and `/join/nonexistent-band` return HTTP 500 `"Something went wrong"` instead of HTTP 404 Not Found because parent `apps/web/src/routes/creators/$creatorId.tsx` and `apps/web/src/routes/join/$handle.tsx` call `fetchApiServer()` without catching 404 and throwing TanStack Router `notFound()`.
2. Signed-in unauthorized visitors hitting `/studio/inquiries`, `/creators/:id/manage`, `/creators/:id/manage/photos`, and `/creators/:id/manage/press` return HTTP 500 `"Something went wrong"` instead of HTTP 403 `"Access denied"` because `AccessDeniedError` loses its class prototype across TanStack Start SSR-to-client error serialization (`error instanceof AccessDeniedError` becomes `false` in `RouteErrorBoundary`).

## Acceptance
- **A1 — Unknown creator/join handles return 404:** Navigating to `/creators/nonexistent-band`, `/creators/nonexistent-band/press`, and `/join/nonexistent-band` renders the user-friendly 404 / not-found UI (HTTP 404) without triggering `RouteErrorBoundary` HTTP 500.
- **A2 — Signed-in unauthorized routes render 403 Access Denied across SSR:** `RouteErrorBoundary` detects `AccessDeniedError` structurally (surviving SSR-to-client serialization where prototype is stripped) so signed-in unauthorized visits to `/studio/inquiries` and `/creators/:id/manage*` render the 403 Access Denied UI rather than HTTP 500.
- **A3 — Regression coverage without mocked parent/prototype blind spots:** Unit tests cover `creators/$creatorId.tsx` and `join/$handle.tsx` 404 loader handling and plain serialized error objects in `RouteErrorBoundary`, plus Playwright E2E coverage for unknown handles (404) and signed-in unauthorized access (403).
