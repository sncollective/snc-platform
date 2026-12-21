---
id: "xezm94cm-mailing-list-schema-double-opt-in-and-unified-unsubscribe-api-admin-export-and-test-control-helper"
title: "Mailing-list schema, double-opt-in and unified-unsubscribe API, admin export, and test-control helper"
created: "2026-12-21T15:32:53Z"
updated: "2026-12-21T15:32:53Z"
tags: ["security"]
surfaces: ["code","schema","api"]
stage: "implementing"
release: "0.5.0"
parent: "w3gap404-minimal-production-launch-mode-and-zero-friction-mailing-list"
kind: "story"
domain: ["community"]
---
# Mailing-list schema, double-opt-in and unified-unsubscribe API, admin export, and test-control helper

## Intent

Deliver the shared contracts, PostgreSQL schema and generated migration, double-opt-in mailing-list API, unified cross-store email unsubscribe (`v: 1` + `v: 2`), admin management/CSV export API, and e2e test-control token helper specified by parent feature `w3gap404` (A1 shared helper, A4, A5 API).

## Acceptance

- **C1.1 (A1 shared):** `packages/shared/src/features.ts` exports `LAUNCH_MODES = ["full", "minimal"] as const`, `type LaunchMode`, and fail-closed `parseLaunchMode(raw)` (`undefined` or `""` → `"full"`, `"full"` → `"full"`, `"minimal"` → `"minimal"`, any other string throws `Error`).
- **C1.2 (A4 shared):** `packages/shared/src/consent.ts` bumps `PRIVACY_POLICY_VERSION = "2026-12-21"` and adds `CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION = "mailing-list-v1"` to `CONSENT_TEXT_REGISTRY`; `packages/shared/src/mailing-list.ts` (re-exported from `index.ts`) defines all mailing-list statuses, event types, sources, TTL (`48` hours), and Zod request/response schemas.
- **C1.3 (A4 schema):** `apps/api/src/db/schema/mailing-list.schema.ts` defines `mailing_list_subscribers` and append-only `mailing_list_consent_events` with all unique, index, foreign-key (`ON DELETE CASCADE`), and state-timestamp `CHECK` constraints, plus a `drizzle-kit`-generated migration (`bun run --filter @snc/api db:generate` + `db:migrate`, passing `validate-migrations.sh`).
- **C1.4 (A4 tokens & subscribe/confirm API):**
  - `apps/api/src/lib/mailing-list-confirm-token.ts` signs and verifies domain-separated 48-hour confirmation tokens (`snc:mailing-list-confirm:salt:v1` / `snc:mailing-list-confirm:v1`, `{ v: 1, sid, pv, cv, iat, exp }`, constant-time verification, uniform 400 `InvalidMailingListConfirmTokenError`).
  - `POST /api/mailing-list/subscribe` (separate public router `apps/api/src/routes/mailing-list.routes.ts`, rate-limited `getScopedRateLimitMax(config, 5)`) uses concurrency-safe `INSERT ... ON CONFLICT (lower(email)) DO NOTHING RETURNING id` + locked read, sets `lastConfirmationSentAt` on initial insert, updates `name` on `pending` resubmissions (fixing N1: carry submitted name in the `pending` row or confirm token so a third-party name never sticks, while leaving `active` rows completely untouched), enforces a 5-minute confirmation resend cooldown, returns uniform `201 { submitted: true }` with zero enumeration, and dispatches confirmation mail fire-and-forget (`void sendEmail(...).catch(...)`, fixing N2 latency oracle) without echoing anonymous `name` into the email.
  - `POST /api/mailing-list/confirm` (`Cache-Control: no-store`, rate-limited, never mutates on `GET`) transitions `pending`/`unsubscribed` → `active` and appends `'confirmed'` event, refusing tokens issued at or before `unsubscribedAt` (fixing N3) and refusing deleted/invalid/expired tokens with uniform 400.
- **C1.5 (A4 unified unsubscribe):** `apps/api/src/lib/unsubscribe-token.ts` adds domain-separated `v: 2` mailing-list tokens (`{ v: 2, kind: "mailing_list", sid, iat, exp }`) alongside `v: 1` user tokens; `apps/api/src/services/email-unsubscribe.ts` opts out **both** account `notification_preferences` (+ `consent_log`) AND `mailing_list_subscribers` (+ `mailing_list_consent_events`) matched by `lower(email)` inside one transaction for both `v: 1` and `v: 2`.
- **C1.6 (A5 admin API):** Separate admin router `apps/api/src/routes/admin-mailing-list.routes.ts` mounted at `/api/admin/mailing-list` (`requireAuth`, `requireRole("admin")`) provides:
  - `GET /` (paginated list + accurate `active`, `pending`, `unsubscribed`, `total` counts),
  - `GET /export` (`active` subscribers only, `Cache-Control: no-store`, RFC 4180 + formula-injection-safe CSV including freshly signed per-row `unsubscribeUrl`),
  - `POST /:id/unsubscribe` (transitions to `unsubscribed` + appends `admin_unsubscribed` event; 404 when missing),
  - `DELETE /:id` (hard delete + cascades consent events; 404 when missing).
- **C1.7 (A7 test-control & tests):** `POST /api/test-control/mailing-list-tokens` in `apps/api/src/routes/test-control.routes.ts` accepts only reserved e2e email addresses (fixing N6, matching the existing e2e cleanup guard) and returns `{ subscriberId, confirmToken, unsubscribeToken }`. Full unit tests (`@snc/shared`, `@snc/api`) and live PostgreSQL integration tests cover every happy path, concurrency race, cooldown, stale-token-after-unsubscribe refusal, cross-store unified unsubscribe, role-refusal matrix (`401`/`403`/`200`), and CSV formula neutralization.

## Boundaries

- Owned paths: `packages/shared/src/{features,consent,mailing-list,index}.ts`, `apps/api/src/db/schema/mailing-list.schema.ts`, `apps/api/drizzle/**`, `apps/api/src/lib/{unsubscribe-token,mailing-list-confirm-token}.ts`, `apps/api/src/email/templates.ts`, `apps/api/src/services/{email-unsubscribe,mailing-list}.ts`, `apps/api/src/routes/{email-unsubscribe,mailing-list,admin-mailing-list,test-control}.routes.ts`, `apps/api/src/app.ts`, plus their mirrored tests in `packages/shared/tests/` and `apps/api/tests/`.
- Do not modify `apps/web/`, `apps/e2e/`, or `.forgejo/workflows/` (owned by Child 2 and Child 3). Note: keep `apps/web` tests passing if any web test pins the old `PRIVACY_POLICY_VERSION` literal (check via `bun run test:unit`).
