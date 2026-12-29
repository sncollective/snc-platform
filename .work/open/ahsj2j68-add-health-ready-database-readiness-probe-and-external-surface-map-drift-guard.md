---
id: "ahsj2j68-add-health-ready-database-readiness-probe-and-external-surface-map-drift-guard"
title: "Add /health/ready database readiness probe and external-surface-map drift guard"
created: "2026-12-29T18:47:14Z"
updated: "2026-12-29T18:47:14Z"
workflow: "dev"
tags: ["review"]
surfaces: ["code","api","docs"]
stage: "implementing"
kind: "story"
domain: ["ops"]
---
## Intent

Add a true database readiness probe (`/health/ready` and `/api/health/ready`) so proxies, systemd, and uptime monitors can distinguish process liveness from database connectivity, and add an automated unit drift guard so `docs/external-surface-map.md` can never silently drift out of sync with `apps/api/src/app.ts` or `deploy/Caddyfile.prod.example`.

## Acceptance

- A1. Add `GET /health/ready` and `GET /api/health/ready` backed by a small exported readiness helper (`apps/api/src/services/health.ts` with behavioural JSDoc) that probes PostgreSQL (`SELECT 1`) with a bounded timeout (default 3,000 ms, cleaning up its timer so no handle leaks):
  - Returns HTTP `200` `{ status: "ok", checks: { database: "ok" } }` with `Cache-Control: no-store` when PostgreSQL responds.
  - Returns HTTP `503` `{ status: "unavailable", checks: { database: "error" } }` with `Cache-Control: no-store` when PostgreSQL fails or times out, leaking zero internal error strings, hostnames, or stack traces.
  - Documented with `describeRoute` OpenAPI metadata matching `/health` and `/health/pdf`.
- A2. Expose `/health/ready` beside `/health` in `deploy/Caddyfile.prod.example` (`s-nc.org` and `s-nc.tv`) and update `docs/external-surface-map.md` (both the Caddy table and the direct API routes table, plus fixing the tiny `Guards` → `guards` typo on line 155).
- A3. Add unit tests (`apps/api/tests/services/health.test.ts` covering `200 ok`, DB error `503` without detail leaks, timeout `503` with timer cleanup, and `Cache-Control: no-store`) and extend `apps/api/tests/integration/health.test.ts` to test `GET /health/ready` and `GET /api/health/ready` against live PostgreSQL.
- A4. Add `apps/api/tests/unit/external-surface-map-drift.test.ts` asserting that:
  - Every `app.route(<prefix>, <router>)` mount (both prefix and router symbol) and every direct `app.get(<path>, ...)` path in `apps/api/src/app.ts` is documented in `docs/external-surface-map.md`.
  - Every production site block (`s-nc.org`, `s-nc.tv`, `storage.s-nc.org`) and hard-blocked edge path (`/api/tusd/*`) in `deploy/Caddyfile.prod.example` is documented in `docs/external-surface-map.md`.
- A5. All unit tests, `test:integration:ci`, `test:scripts`, `typecheck`, `platform-lint`, `check-doc-links.py`, and `git diff --check` pass cleanly.
