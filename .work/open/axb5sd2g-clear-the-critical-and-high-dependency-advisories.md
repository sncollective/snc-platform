---
id: "axb5sd2g-clear-the-critical-and-high-dependency-advisories"
title: "Clear the critical and high dependency advisories"
created: "2026-12-01T15:17:10Z"
updated: "2026-12-17T22:07:54Z"
workflow: "dev"
tags: ["security","integration"]
stage: "implementing"
kind: "feature"
domain: ["ops"]
surfaces: ["code","api","ui","schema","docs"]
---
## Intent

The lockfile has not changed since 2026-09-07 and `bun audit` reports 77 advisories, 3 critical and 19 high. The CI workflow's own audit step fails on them. Several fixes are coordinated upgrades, so the order needs working out.

Source: the 2026-11-30 repository evaluation. Measured by running `bun audit`. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `bun audit` on 2026-11-30: 77 vulnerabilities (3 critical, 19 high, 45 moderate, 10 low).
- 29 direct dependencies are a major version behind; `nitro` is pinned to an alpha.
- Related open items: the `@tanstack/start-server-core` advisory, and the dependency-currency strategy decision.

## Acceptance

- **A1 (Zero critical/high advisories):** `bun audit --audit-level=high` exits 0 with zero critical and zero high advisories remaining, with `bun.lock` cleanly updated and installable via `bun install --frozen-lockfile`.
- **A2 (Compatibility & full verification):** `node scripts/dev/check-undici-alignment.mjs` passes (Node 24 bundled `undici` major 7 matches Nitro-resolved `undici` major 7), `bun run typecheck` and `bun run build` succeed, any breaking changes from patched packages (`better-auth`, `@tanstack/react-start`, `nodemailer`, `zod`, `vite`) are cleanly resolved, and unit, real-Postgres integration, `platform-lint`, `doc-links`, and Playwright e2e (when staging/browsers are available) pass.

## Design

### Baseline (2026-12-17)

`bun audit --audit-level=high` reports **24 vulnerabilities (4 critical, 20 high)** across 11 packages:
- **Critical (4):**
  - `@tanstack/react-start` (`<1.168.60`) and `@tanstack/start-server-core` (`<1.169.39`) — reflected XSS in server-function responses (`GHSA-qx66-fv34-fjm8`)
  - `better-auth` (`<1.7.7`, currently `~1.6.23`) — OAuth state usable as Magic Link (`GHSA-965c-763c-88jm`)
  - `vite` (`<7.3.8`, currently `^7.3.5`) — dev server RCE (`GHSA-p4f5-76q4-ffq7`)
- **High (20):**
  - `better-auth` (`<1.7.7`, 2 high)
  - `vite` (`<=7.3.6`, 1 high)
  - `nodemailer` (`<=10.0.5` / `<9.1.0`, currently `^9.0.3`, 2 high)
  - `zod` (`<4.6.6`, currently `^4.3.6`, 1 high)
  - `undici` (`<7.30.1`, currently `^7.18.2` in root `resolutions`, 6 high)
  - `seroval` (`<=1.6.7`, currently `^1.6.2` in root `resolutions`, 4 high)
  - `ws` (`<8.23.0`, currently `^8.21.0` in root `resolutions`, 1 high)
  - `browserslist` (`<=4.28.6`, transitive via Vite/TanStack, 2 high)
  - `source-map-js` (`<1.2.2`, transitive via Vite, 1 high)

### Chosen Upgrade Strategy

Apply minimal same-major (or single-major where required by advisory fixes, i.e., `nodemailer` `9 → 10`) targeted upgrades rather than a blind `bun update --latest`:
- **Preserve major-7 pins for `undici` and `vite`:**
  - `undici` MUST stay on major 7 (`^7.30.5`) because Node 24.21 bundles `undici` 7.x and `undici` 8 breaks Nitro's SSR Dispatcher Interceptor (`scripts/dev/check-undici-alignment.mjs`).
  - `vite` stays on major 7 (`^7.3.8`) to clear both critical/high advisories without taking Vite 8 plugin breakage across `@vitejs/plugin-react`, `nitro`, and `vitest`.
- **Direct workspace upgrades:**
  - `apps/api/package.json` & `apps/web/package.json`: `better-auth` → `^1.7.30` and `@better-auth/oauth-provider` → `^1.7.30` in `apps/api` (Better Auth 1.7 removed built-in `better-auth/plugins/oidc-provider` and added nullable `alg`/`crv` columns to `jwks`; migrate `auth.ts`, `seed-oidc-clients.ts`, `oidc.schema.ts` with additive Drizzle migration `0040_jazzy_zarek.sql` keeping legacy `oauth_*` tables intact, auth tests, and `docs/auth.md`).
  - `apps/api/package.json`: `nodemailer` → `^10.6.7` (verify `send.ts` transport options and unit tests).
  - `packages/shared/package.json`, `apps/api/package.json`, `apps/web/package.json`: `zod` → `^4.6.7`.
  - `apps/web/package.json`: `@tanstack/react-router` → `~1.170.42`, `@tanstack/react-start` → `~1.168.61` (patched Vite 7 line — `@tanstack/react-start@1.169+` requires Vite 8/Rolldown; `~1.168.61` keeps `vite@7.3.8` while resolving patched `@tanstack/start-server-core@1.169.40`), `@tanstack/router-generator` → `^1.169.1`, `vite` → `^7.3.8`. Update `.inputValidator(...)` → `.validator(...)` in `apps/web/src/lib/api-server.ts` (and its unit test) for `@tanstack/start-client-core@1.170.35`.
- **Root `package.json` `resolutions` updates:**
  - `undici`: `^7.30.5`
  - `vite`: `^7.3.8`
  - `seroval`: `^1.9.4`
  - `ws`: `^8.23.3`
  - `browserslist`: `^4.29.6`
  - `source-map-js`: `^1.3.0`
  - `zod`: `^4.6.7` (ensures transitive consumers such as `@tanstack/router-generator` and `hono-openapi` do not retain `<4.6.6`).

### Verification Plan

1. `bun install` followed by `bun install --frozen-lockfile` check.
2. `bun audit --audit-level=high` exits 0 (0 critical, 0 high).
3. `node scripts/dev/check-undici-alignment.mjs` exits 0 (Node 24 major 7 matches Nitro-resolved `undici` major 7).
4. `bun run typecheck`, `bun run build`, `bun run test:unit`, `bun scripts/check-platform-invariants.ts`, `python3 scripts/check-doc-links.py`, and `bash scripts/check-api-integration.sh` all exit 0.
5. Rebuild/restart staging if needed and run `bun run --filter @snc/e2e test` to verify golden-path Playwright e2e against upgraded TanStack Start + Better Auth + Vite/SSR.
