---
id: "prv1e58t-add-dmca-512-designated-agent-page-notice-counter-notice-workflow-and-repeat-infringer-strikes"
title: "Add DMCA §512 designated-agent page, notice/counter-notice workflow, and repeat-infringer strikes"
created: "2026-12-28T21:53:03Z"
updated: "2026-12-28T21:53:03Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","ui","schema","docs"]
stage: "designing"
parent: "p3j4bdr8-wave-2-gate-b-pre-public-upload-dmca-512-workflow-upload-malware-scan-and-captions"
kind: "feature"
domain: ["content"]
---
## Intent

Implement DMCA §512 safe-harbor operational software (`W2-B2`, child of Gate B, paired with operator task `rfmyrz25` for live Copyright Office registration): a public `/dmca` designated-agent & notice/counter-notice instructions page, Drizzle tables (`dmca_notices` and `dmca_strikes`) with a generated migration, and an admin API (`/api/admin/dmca/*`) supporting expeditious content takedown, 10–14 business-day counter-notice put-back tracking, and repeat-infringer strike enforcement.

## Acceptance

- A1. Config & public `/dmca` surface:
  - Add optional env vars `DMCA_AGENT_NAME`, `DMCA_AGENT_EMAIL`, `DMCA_AGENT_ADDRESS` (and optional `DMCA_AGENT_PHONE`) to `apps/api/src/config.ts` and `.env.example`, exposed via a read-only public config endpoint `GET /api/legal/dmca` (returning configured agent details or an explicit `registrationPending: true` fallback to `admin@s-nc.org`, never fabricating an unregistered designated-agent claim).
  - Add public route `/dmca` (`apps/web/src/routes/dmca.tsx`, accessible in both full and minimal launch modes, linked from `/terms` Copyright section) displaying the designated-agent details (or pending status), required 17 U.S.C. §512(c)(3) notice elements, §512(g)(3) counter-notice elements + 10–14 business-day restoration timeline, and S/NC's repeat-infringer termination policy.
- A2. Schema & generated migration:
  - Add `dmca_notices` and `dmca_strikes` tables in `apps/api/src/db/schema/dmca.schema.ts` with Drizzle-generated migration (`drizzle-kit`): tracking notice lifecycle (`received` → `takedown_executed` / `rejected` → `counter_notice_received` → `restored` | `litigation_hold` | `closed`), statutory 10-business-day earliest and 14-business-day latest put-back window computed cleanly on counter-notice receipt, claimant/work metadata, target `content_id` (`ON DELETE SET NULL`), target `creator_id` / `user_id` (`ON DELETE SET NULL`), handler audit fields, and active/retracted strike ledger with repeat-infringer threshold tracking (3 active strikes triggers account/creator suspension workflow).
- A3. Admin API (`/api/admin/dmca/*`):
  - Admin-only (`requireAuth`, `requireRole("admin")`) routes mounted cleanly ahead of `/api/admin` catch-all: list/create/get DMCA notices, execute takedown (soft-disables or unpublishes target content + records strike idempotently inside a transaction + emits structured Pino audit event without claimant email/PII), record counter-notice (computes 10–14 US federal business-day put-back window, records `counter_notice_received`), restore content (refuses restoration before the 10-business-day floor unless explicitly withdrawn by claimant, retracts associated strike), record litigation hold, and inspect/retract `dmca_strikes` per creator/user.
  - Ensure `GET /api/me/export` & `POST /api/me/delete` handle `dmca_notices` / `dmca_strikes` safely (FK `ON DELETE SET NULL` preserves legal compliance records without blocking user erasure, zero claimant PII leaked to the subject).
- A4. Security, docs & verification:
  - Unit tests (business-day put-back calculation, state machine transitions, strike threshold calculation, auth 401/403 guards, `/dmca` rendering with configured vs pending agent), live-Postgres integration tests (full notice → takedown → strike → counter-notice → 10-business-day floor guard → restore + strike retraction + repeat-infringer threshold + user erasure non-blocking FK check), updated `docs/admin.md`, `docs/content-and-media.md`, `docs/logging.md`, `.env.example`; `tests`, `integration`, `migrations`, `platform-lint`, and `doc-links` pass.
