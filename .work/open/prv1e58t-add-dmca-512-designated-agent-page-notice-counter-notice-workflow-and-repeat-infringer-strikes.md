---
id: "prv1e58t-add-dmca-512-designated-agent-page-notice-counter-notice-workflow-and-repeat-infringer-strikes"
title: "Add DMCA §512 designated-agent page, notice/counter-notice workflow, and repeat-infringer strikes"
created: "2026-12-28T21:53:03Z"
updated: "2026-12-28T22:21:02Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","ui","schema","docs"]
stage: "implementing"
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

## Design

### Overview & Chosen Approach

Implement the operational software layer for 17 U.S.C. §512 safe-harbor compliance (`W2-B2`, paired with the live U.S. Copyright Office registration operator task):

1. **Public Designated-Agent & Policy Surface (`/dmca` + `GET /api/legal/dmca`):** Env-configured designated-agent identity (`DMCA_AGENT_NAME`, `DMCA_AGENT_EMAIL`, `DMCA_AGENT_ADDRESS`, optional `DMCA_AGENT_PHONE`) with empty-string normalization and fail-closed partial-config validation, exposed through an always-on read-only public endpoint and rendered at `/dmca` in both `full` and `minimal` launch modes, linked from `/terms` and the global footer. When unconfigured, `/dmca` explicitly reports registration pending and routes copyright inquiries to `admin@s-nc.org` without fabricating a registered designated agent.
2. **Reversible Takedown Mechanism (`content.dmcaDisabledAt` + `content.deletedAt`):** On DMCA takedown, set `content.deletedAt = now`, `content.dmcaDisabledAt = now`, and `content.publishedAt = null` **without deleting S3/local storage objects**, capture `previousPublishedAt` on `dmca_notices`, and purge any `channel_content` playout-pool entries for that `contentId`.
   - *Rejected alternative 1 (unpublish only — `publishedAt = null`):* Rejected because creators could immediately re-publish taken-down content via `POST /api/content/:id/publish` and draft-authorized team members could continue streaming media.
   - *Rejected alternative 2 (hard-delete or `DELETE /api/content/:id` storage purge):* Rejected because 17 U.S.C. §512(g)(2)(C) requires restoring ("putting back") removed material in 10–14 business days upon a valid counter-notice if no court action is filed; deleting storage bytes would make statutory restoration impossible.
   - *Why `deletedAt + dmcaDisabledAt` wins:* Every existing public, feed, draft, media-streaming (`/media`, `/thumbnail`, `/captions`), and creator-mutation query already filters `isNull(content.deletedAt)` (`findActiveContent` / `CONTENT_FEED_COLUMNS`). Combining `deletedAt` with `dmcaDisabledAt` guarantees zero leakage across every existing route, blocks creator re-publish/delete circumvention, and enables clean reversible restoration while distinguishing DMCA-disabled items from creator-deleted items.
   - *Creator self-delete before takedown:* If the creator already ran `DELETE /api/content/:id` (`deletedAt !== null && dmcaDisabledAt === null`) between notice receipt and takedown, takedown **still succeeds** cleanly (recording `alreadyRemovedByCreator: true`, `previousPublishedAt: null`, removing any lingering `channel_content` rows, and issuing the strike), while marking the item non-restorable on any future counter-notice (`contentRestored: false, contentRestoreReason: "already_removed_by_creator"`).
   - *Shared library assets (`library.ts`):* One DMCA notice maps to one identified `content_id` (matching §512(c)(3)(A)(iii) specific-location identification without silently disabling unrelated items not named in the notice). When executing takedown, the service checks whether `content.mediaKey` or `content.thumbnailKey` is a shared library asset (`isLibraryAssetKey`) referenced by other active `content` rows and returns `sharedAssetContentIds: string[]` in the takedown response so administrators immediately inspect and handle any duplicate exposures.
3. **Notice Lifecycle, §512(g)(2) Tracking, Statutory 10–14 Business-Day Put-Back Window, and Repeat-Infringer Strikes (`dmca_notices` + `dmca_strikes`):** Dedicated Drizzle tables, strict server-enforced state machine, U.S. federal business-day calculator evaluated in `America/New_York` (5 U.S.C. §6103(a) + Inauguration Day §6103(c)), notification audit timestamps (`subjectNotifiedAt`, `claimantForwardedAt`) + overdue put-back filtering/sorting, idempotent per-notice strike issuance, automatic creator-profile deactivation (`status = "inactive"`) at 3 active strikes within 365 days, and multi-notice overlap protection on restore.

---

### Configuration & Public Endpoint Contract

#### Environment Variables (`apps/api/src/config.ts`, `.env.example`)

Add four optional env vars to `ENV_SCHEMA`, preprocessing empty/whitespace-only strings to `undefined` so blank `.env` placeholders (`DMCA_AGENT_NAME=`) behave identically to unset vars:
- `DMCA_AGENT_NAME`: preprocessed `z.string().min(1).optional()`
- `DMCA_AGENT_EMAIL`: preprocessed `z.string().email().optional()`
- `DMCA_AGENT_ADDRESS`: preprocessed `z.string().min(1).optional()`
- `DMCA_AGENT_PHONE`: preprocessed `z.string().min(1).optional()`

**Partial-configuration fail-closed invariant (`superRefine`):** If any of the four `DMCA_AGENT_*` variables is defined after empty-string preprocessing, all three core statutory fields (`DMCA_AGENT_NAME`, `DMCA_AGENT_EMAIL`, `DMCA_AGENT_ADDRESS`) must be defined; otherwise config parsing fails with explicit field errors so `/dmca` can never publish a half-populated designated-agent record.

#### Public Read-Only Endpoint (`apps/api/src/routes/legal.routes.ts`)

Mounted unconditionally in `apps/api/src/app.ts` at `/api/legal` (always-on in both `full` and `minimal` launch modes):

- `GET /api/legal/dmca` — Public, no auth required, `Cache-Control: public, max-age=300`.
- Response (`DmcaAgentConfigResponseSchema` in `@snc/shared`):
  - `registrationPending`: `boolean` (`false` iff `DMCA_AGENT_NAME`, `DMCA_AGENT_EMAIL`, and `DMCA_AGENT_ADDRESS` are all configured)
  - `agent`: `{ name: string, email: string, address: string, phone: string | null } | null`
  - `fallbackEmail`: `"admin@s-nc.org"`
  - `repeatInfringerThreshold`: `3` (`DMCA_REPEAT_INFRINGER_THRESHOLD`)
  - `repeatInfringerWindowDays`: `365` (`DMCA_REPEAT_INFRINGER_WINDOW_DAYS`)
  - `counterNoticeMinBusinessDays`: `10` (`DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS`)
  - `counterNoticeMaxBusinessDays`: `14` (`DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS`)

---

### Schema & Migration Design (`apps/api/src/db/schema/dmca.schema.ts`, `content.schema.ts`)

All migrations are generated strictly via `bun run --filter @snc/api db:generate` and validated with `bash apps/api/scripts/validate-migrations.sh`.

#### 1. `content` Addition (`apps/api/src/db/schema/content.schema.ts`)
- Add nullable `dmcaDisabledAt: timestamp("dmca_disabled_at", { withTimezone: true })` (expand-safe nullable column; no backfill required).

#### 2. `dmca_notices` Table (`apps/api/src/db/schema/dmca.schema.ts`)
- `id`: `text("id").primaryKey()` (UUID)
- `status`: `text("status").$type<DmcaNoticeStatus>().notNull().default("received")`
  - Values (`DMCA_NOTICE_STATUSES`): `received`, `rejected`, `takedown_executed`, `counter_notice_received`, `restored`, `litigation_hold`, `closed`
- `contentId`: `text("content_id").references(() => content.id, { onDelete: "set null" })`
- `targetCreatorId`: `text("target_creator_id").references(() => creatorProfiles.id, { onDelete: "set null" })`
- `targetUserId`: `text("target_user_id").references(() => users.id, { onDelete: "set null" })`
- `targetSubjectHash`: `text("target_subject_hash")` (populated via `deriveSubjectHash(user.email, config)` from `apps/api/src/lib/privacy-subject.ts` when `targetUserId` is resolved; uses the user's normalized email)
- `targetSubjectHashVersion`: `integer("target_subject_hash_version")` (paired with `targetSubjectHash`, matching `privacy_requests.hash_version`)
- `reportedUrl`: `text("reported_url").notNull()`
- `workDescription`: `text("work_description").notNull()`
- `claimantName`: `text("claimant_name").notNull()`
- `claimantEmail`: `text("claimant_email").notNull()` (stored only in DB for statutory §512(g) forwarding; redacted in Pino logs; never exported via `GET /api/me/export`)
- `claimantReference`: `text("claimant_reference")`
- `receivedAt`: `timestamp("received_at", { withTimezone: true }).notNull()`
- `previousPublishedAt`: `timestamp("previous_published_at", { withTimezone: true })` (captured from `content.publishedAt` on initial takedown; `null` if item was a draft or already removed by creator)
- `alreadyRemovedByCreator`: `boolean("already_removed_by_creator").notNull().default(false)` (true if creator ran `DELETE /api/content/:id` before takedown)
- `takedownExecutedAt`: `timestamp("takedown_executed_at", { withTimezone: true })`
- `subjectNotifiedAt`: `timestamp("subject_notified_at", { withTimezone: true })` (§512(g)(2)(A) uploader/creator takedown notification timestamp)
- `counterNoticeReceivedAt`: `timestamp("counter_notice_received_at", { withTimezone: true })`
- `counterNoticeReference`: `text("counter_notice_reference")`
- `claimantForwardedAt`: `timestamp("claimant_forwarded_at", { withTimezone: true })` (§512(g)(2)(B) counter-notice forwarding timestamp to claimant)
- `putBackEarliestAt`: `timestamp("put_back_earliest_at", { withTimezone: true })` (10 U.S. federal business days after `counterNoticeReceivedAt` in `America/New_York`)
- `putBackLatestAt`: `timestamp("put_back_latest_at", { withTimezone: true })` (14 U.S. federal business days after `counterNoticeReceivedAt` in `America/New_York`)
- `litigationHoldAt`: `timestamp("litigation_hold_at", { withTimezone: true })`
- `litigationReference`: `text("litigation_reference")`
- `restoredAt`: `timestamp("restored_at", { withTimezone: true })`
- `restoreBasis`: `text("restore_basis").$type<DmcaRestoreBasis>()` (`"no_action_filed" | "claimant_withdrawn" | "court_resolved"`)
- `resolutionNotes`: `text("resolution_notes")`
- `handledByUserId`: `text("handled_by_user_id").references(() => users.id, { onDelete: "set null" })`
- `createdAt`, `updatedAt`: `timestamp(..., { withTimezone: true }).notNull().defaultNow()`
- **Indexes:**
  - `dmca_notices_created_id_idx` on `(createdAt, id)`
  - `dmca_notices_status_putback_idx` on `(status, putBackLatestAt)`
  - `dmca_notices_content_status_idx` on `(contentId, status)`
  - `dmca_notices_creator_idx` on `(targetCreatorId)`
  - `dmca_notices_user_idx` on `(targetUserId)`
- **CHECK constraints:**
  - `dmca_notices_status_check`: `status IN ('received', 'rejected', 'takedown_executed', 'counter_notice_received', 'restored', 'litigation_hold', 'closed')`
  - `dmca_notices_restore_basis_check`: `(status = 'restored' AND restore_basis IN ('no_action_filed', 'claimant_withdrawn', 'court_resolved')) OR (status <> 'restored' AND restore_basis IS NULL)`
  - `dmca_notices_putback_window_check`: `counter_notice_received_at IS NULL OR (put_back_earliest_at IS NOT NULL AND put_back_latest_at IS NOT NULL AND put_back_earliest_at < put_back_latest_at)`
  - `dmca_notices_subject_hash_check`: `(target_subject_hash IS NULL AND target_subject_hash_version IS NULL) OR (target_subject_hash IS NOT NULL AND target_subject_hash_version IS NOT NULL)`

#### 3. `dmca_strikes` Table (`apps/api/src/db/schema/dmca.schema.ts`)
- `id`: `text("id").primaryKey()` (UUID)
- `noticeId`: `text("notice_id").notNull().references(() => dmcaNotices.id, { onDelete: "cascade" })`
- `creatorId`: `text("creator_id").references(() => creatorProfiles.id, { onDelete: "set null" })`
- `userId`: `text("user_id").references(() => users.id, { onDelete: "set null" })`
- `subjectHash`: `text("subject_hash")` (derived via `deriveSubjectHash(user.email, config)` when a user is resolved)
- `subjectHashVersion`: `integer("subject_hash_version")`
- `status`: `text("status").$type<DmcaStrikeStatus>().notNull().default("active")` (`active`, `retracted`)
- `issuedAt`: `timestamp("issued_at", { withTimezone: true }).notNull().defaultNow()`
- `issuedByUserId`: `text("issued_by_user_id").references(() => users.id, { onDelete: "set null" })`
- `retractedAt`: `timestamp("retracted_at", { withTimezone: true })`
- `retractedByUserId`: `text("retracted_by_user_id").references(() => users.id, { onDelete: "set null" })`
- `retractionReason`: `text("retraction_reason")`
- `createdAt`, `updatedAt`: `timestamp(..., { withTimezone: true }).notNull().defaultNow()`
- **Indexes & Constraints:**
  - `uniqueIndex("dmca_strikes_notice_uidx").on(table.noticeId)` (guarantees at most one strike per notice — idempotent at DB layer)
  - `dmca_strikes_creator_status_issued_idx` on `(creatorId, status, issuedAt)`
  - `dmca_strikes_user_status_issued_idx` on `(userId, status, issuedAt)`
  - `dmca_strikes_subject_status_issued_idx` on `(subjectHash, status, issuedAt)`
  - `dmca_strikes_status_check`: `status IN ('active', 'retracted')`
  - `dmca_strikes_retracted_consistency_check`: `(status = 'active' AND retracted_at IS NULL) OR (status = 'retracted' AND retracted_at IS NOT NULL)`
  - `dmca_strikes_subject_hash_check`: `(subject_hash IS NULL AND subject_hash_version IS NULL) OR (subject_hash IS NOT NULL AND subject_hash_version IS NOT NULL)`
  - **No non-null target CHECK constraint on `dmca_strikes`:** Target presence (`creatorId || userId || subjectHash`) is enforced in the service layer at issuance time, **not** as a DB CHECK constraint, so `ON DELETE SET NULL` when a creator profile or user is deleted can NEVER fail a CHECK constraint or block account erasure.

---

### Shared Domain Registry & Business-Day Calculator (`packages/shared/src/dmca.ts`, `dmca-constants.ts`)

Pure constants in `packages/shared/src/dmca-constants.ts` (zero Zod import, safe for web root/standing pages) and full Zod schemas + pure helpers in `packages/shared/src/dmca.ts`:

- `DMCA_NOTICE_STATUSES`, `DMCA_STRIKE_STATUSES`, `DMCA_RESTORE_BASES = ["no_action_filed", "claimant_withdrawn", "court_resolved"] as const`, `DMCA_ACTIVE_TAKEDOWN_STATUSES = ["takedown_executed", "counter_notice_received", "litigation_hold"] as const`
- `DMCA_REPEAT_INFRINGER_THRESHOLD = 3`, `DMCA_REPEAT_INFRINGER_WINDOW_DAYS = 365`
- `DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS = 10`, `DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS = 14`
- `ALLOWED_DMCA_NOTICE_TRANSITIONS: Record<DmcaNoticeStatus, readonly DmcaNoticeStatus[]>`:
  - `received`: `["takedown_executed", "rejected", "closed"]`
  - `takedown_executed`: `["counter_notice_received", "restored", "closed"]`
  - `counter_notice_received`: `["restored", "litigation_hold"]` (**`closed` is explicitly disallowed** from `counter_notice_received` so a counter-notice must resolve via `restored` or `litigation_hold` per §512(g)(2)(C))
  - `litigation_hold`: `["restored", "closed"]`
  - `rejected`, `restored`, `closed`: `[]`
- **Business-day calculator (`isUsFederalHolidayDate`, `addUsFederalBusinessDays`):**
  - Day 0 is the receipt date in **`America/New_York`** (U.S. Copyright Office / federal business-day timezone) and is **not** counted.
  - Advances calendar dates in `America/New_York`, skipping Saturdays, Sundays, all 11 nationwide U.S. federal holidays under 5 U.S.C. §6103(a) (New Year's Day, MLK Jr. Day, Washington's Birthday, Memorial Day, Juneteenth, Independence Day, Labor Day, Columbus Day, Veterans Day, Thanksgiving Day, Christmas Day, with standard Friday/Monday weekend observance including Dec 31 observance when Jan 1 is Saturday), plus Inauguration Day under 5 U.S.C. §6103(c) (Jan 20 every year divisible by 4 + 1, i.e. 2025, 2029, ..., or Jan 21 when Jan 20 falls on Sunday).
  - Returns the end-of-start-time or exact `America/New_York` wall-clock time-of-day (converted to UTC `Date`) on the Nth business day (e.g., `putBackEarliestAt = addUsFederalBusinessDays(counterNoticeReceivedAt, 10)` and `putBackLatestAt = addUsFederalBusinessDays(counterNoticeReceivedAt, 14)`). DST spring-forward/fall-back edges resolve deterministically via `Intl.DateTimeFormat`.

---

### Service Layer & Transactional Invariants (`apps/api/src/services/dmca.ts`)

Flat service module importing nothing from Hono, returning `Result<T, AppError>` with JSDoc behavioural contracts on every export.

1. **Create Notice (`createDmcaNotice`):**
   - If `contentId` is supplied, looks up `content` row (`NotFoundError` if missing). Derives authoritative `targetCreatorId = content.creatorId` (rejecting mismatched caller-supplied `targetCreatorId` with `ValidationError`).
   - Resolves `targetUserId`: if caller supplied `targetUserId`, confirms user exists (`NotFoundError` otherwise); else if `targetCreatorId` is set, looks up deterministic primary owner (`creator_members WHERE creator_id = targetCreatorId AND role = 'owner' ORDER BY user_id ASC LIMIT 1`).
   - If a `targetUserId` is resolved, fetches `users.email` and calls `deriveSubjectHash(user.email, config)` from `apps/api/src/lib/privacy-subject.ts` to populate `targetSubjectHash` and `targetSubjectHashVersion`.
   - Inserts row in `received` state with `receivedAt = input.receivedAt ?? now`.

2. **Execute Takedown (`executeDmcaTakedown`):**
   - Uses strict canonical lock order **`content` → `dmca_notices` → `creator_profiles`** (identical to `restoreDmcaNotice`) inside `db.transaction`:
     1. Read `{ id, contentId }` from `dmca_notices` (unlocked lookup; if missing → `NotFoundError`).
     2. If `contentId` is non-null, lock `content` row `FOR UPDATE` first (if missing → `NotFoundError`).
     3. Lock `dmca_notices` row `FOR UPDATE`. Re-verify `notice.contentId === contentId` (if modified concurrently, abort/retry) and `notice.status === "received"` (`ConflictError` `INVALID_STATE_TRANSITION` otherwise).
     4. Initialize `alreadyRemovedByCreator = false`, `previousPublishedAt: Date | null = null`, `sharedAssetContentIds: string[] = []`.
     5. If `notice.contentId` is set (using the already-locked `content` row):
        - Check shared library assets: collect non-null `[content.mediaKey, content.thumbnailKey].filter(isLibraryAssetKey)`; if any, query active sibling `content` IDs (`id != content.id AND deletedAt IS NULL`) referencing those keys into `sharedAssetContentIds`.
        - Delete `channel_content` rows for `contentId` inside the transaction.
        - **Branch A (creator already deleted content outside DMCA: `content.deletedAt !== null && content.dmcaDisabledAt === null`):** Set `alreadyRemovedByCreator = true`, `previousPublishedAt = null`, leave `content` untouched (storage was already removed by creator).
        - **Branch B (content is active or already DMCA-disabled by an earlier notice):**
          - If `content.dmcaDisabledAt === null`: `previousPublishedAt = content.publishedAt` (preserving `null` if it was a draft).
          - If `content.dmcaDisabledAt !== null`: inherit `previousPublishedAt` from the earliest active takedown notice on `contentId` so whichever notice restores last restores the true original state.
          - Update `content` setting `deletedAt = content.deletedAt ?? now`, `dmcaDisabledAt = content.dmcaDisabledAt ?? now`, `publishedAt = null`, `updatedAt = now`.
     6. Transition `dmca_notices` to `takedown_executed` (`takedownExecutedAt = now`, `previousPublishedAt`, `alreadyRemovedByCreator`, `subjectNotifiedAt = input.subjectNotifiedAt ?? null`, `resolutionNotes`, `handledByUserId = actorId`, `updatedAt = now`).
     7. If `input.issueStrike !== false` and at least one target (`targetCreatorId`, `targetUserId`, or `targetSubjectHash`) exists: insert into `dmca_strikes` (`status = "active"`, `issuedAt = now`, `issuedByUserId = actorId`, copying `subjectHash` and `subjectHashVersion` from notice). Unique index `dmca_strikes_notice_uidx` prevents duplicates.
     8. Evaluate rolling-365-day repeat-infringer threshold (`issuedAt >= now - 365d AND status = 'active'`):
        - If `targetCreatorId` is present: lock `creator_profiles` row `FOR UPDATE` (third in the canonical lock order) and count active rolling strikes for `creatorId = targetCreatorId`.
        - If `targetUserId` is present: count active rolling strikes for `userId = targetUserId` (unlocked advisory flag only; does not mutate user rows).
        - **Creator-profile automatic deactivation:** If `creatorActiveStrikes >= 3` and `creatorRow.status === "active"`, set `creator_profiles.status = "inactive"` (`updatedAt = now`) inside the transaction and call `clearFeaturedLiveCreator(targetCreatorId)` after commit, setting `creatorDeactivated = true`.
        - **User-level flag:** Set `userRepeatInfringerThresholdReached = userActiveStrikes >= 3` and `repeatInfringerThresholdReached = creatorActiveStrikes >= 3 || userActiveStrikes >= 3`. (Automatic deactivation is creator-profile-scoped; user-level threshold flags the account for admin termination review. Reinstatement of a deactivated creator profile after strike retraction is **manual admin action only** via `PATCH /api/admin/creators/:creatorId/status` — never automatic.)
   - Returns `{ notice, strike, activeStrikeCount, repeatInfringerThresholdReached, userRepeatInfringerThresholdReached, creatorDeactivated, alreadyRemovedByCreator, sharedAssetContentIds }`.

3. **Record §512(g)(2) Notifications (`recordDmcaNotifications`):**
   - Admin endpoint `PATCH /api/admin/dmca/notices/:id/notifications` updates `subjectNotifiedAt` (§512(g)(2)(A), allowed once `takedown_executed` or later) and/or `claimantForwardedAt` (§512(g)(2)(B), allowed once `counter_notice_received` or later), giving an auditable paper trail of both statutory notices.

4. **Record Counter-Notice (`recordDmcaCounterNotice`):**
   - Runs in `db.transaction`: lock notice `FOR UPDATE`, require `status === "takedown_executed"` (`ConflictError` otherwise).
   - Compute `receivedAt = input.receivedAt ?? now`, `putBackEarliestAt = addUsFederalBusinessDays(receivedAt, 10)`, `putBackLatestAt = addUsFederalBusinessDays(receivedAt, 14)`.
   - Update notice to `counter_notice_received` (accepting optional `claimantForwardedAt`).

5. **Record Litigation Hold (`recordDmcaLitigationHold`):**
   - Runs in `db.transaction`: lock notice `FOR UPDATE`, require `status === "counter_notice_received"` (`ConflictError` otherwise).
   - Update notice to `litigation_hold` (`litigationHoldAt = now`, `litigationReference = input.litigationReference`, `resolutionNotes`, `handledByUserId = actorId`).

6. **Restore Content (`restoreDmcaNotice`):**
   - Uses the exact same canonical lock order **`content` → `dmca_notices`** inside `db.transaction` (and note that `recordDmcaCounterNotice`, `recordDmcaLitigationHold`, `rejectDmcaNotice`, `closeDmcaNotice`, and `recordDmcaNotifications` lock only `dmca_notices` and never `content` or `creator_profiles`, so no lock cycle is possible across any pair of DMCA operations):
     1. Read `{ id, contentId }` from `dmca_notices` (unlocked lookup; if missing → `NotFoundError`).
     2. If `contentId` is non-null, lock `content` row `FOR UPDATE` first (may be null if the content row was later hard-deleted).
     3. Lock `dmca_notices` row `FOR UPDATE` and re-verify `notice.contentId === contentId`.
     4. Validate `ALLOWED_DMCA_NOTICE_TRANSITIONS[notice.status].includes("restored")` (`ConflictError` otherwise).
     5. Validate `input.restoreBasis` against current `notice.status`:
        - `counter_notice_received`: `"no_action_filed"` (requires `now >= notice.putBackEarliestAt`, else `409 DMCA_PUT_BACK_WINDOW_NOT_ELAPSED`) OR `"claimant_withdrawn"` (allowed anytime). When `restoreBasis === "no_action_filed"` and `notice.claimantForwardedAt === null`, return `claimantForwardUnrecorded: true` in the response and include it on the audit log so admins are alerted if §512(g)(2)(B) forwarding was not recorded.
        - `takedown_executed`: `"claimant_withdrawn"` only (else `409 DMCA_WITHDRAWAL_REQUIRED`).
        - `litigation_hold`: `"claimant_withdrawn"` OR `"court_resolved"` (else `409 DMCA_RESTORE_BASIS_INVALID`).
     6. Update notice to `restored` (`restoredAt = now`, `restoreBasis = input.restoreBasis`, `resolutionNotes`, `handledByUserId = actorId`, `updatedAt = now`).
     7. Automatically retract any active `dmca_strikes` row for `notice.id` (`status = "retracted"`, `retractedAt = now`, `retractedByUserId = actorId`, `retractionReason = input.restoreBasis`). Retracting a strike does **not** automatically reactivate a creator profile deactivated for repeat infringement.
     8. **Content restoration rules:**
        - If `notice.contentId === null` or the locked `content` row does not exist → `contentRestored = false, contentRestoreReason = "no_content_linked"`.
        - Else if `notice.alreadyRemovedByCreator` (checked unconditionally even if another notice later set `content.dmcaDisabledAt`) or `content.dmcaDisabledAt === null` → `contentRestored = false, contentRestoreReason = "already_removed_by_creator"`.
        - Else query other `dmca_notices` for `contentId` (`id != notice.id`) with `status IN ('takedown_executed', 'counter_notice_received', 'litigation_hold')` OR `status = 'closed' AND takedown_executed_at IS NOT NULL`:
          - If any other active hold or permanent post-takedown close exists → keep `content` disabled, `contentRestored = false, contentRestoreReason = "overlapping_hold"`.
          - Else clear `deletedAt = null`, `dmcaDisabledAt = null`, restore `publishedAt = notice.previousPublishedAt` (if `null`, the item restores cleanly as a draft!), `updatedAt = now`, and set `contentRestored = true, contentRestoreReason = null`.
   - Returns `{ notice, strikeRetracted, contentRestored, contentRestoreReason, claimantForwardUnrecorded }`.

7. **Reject / Close / List Notices & List / Retract Strikes:**
   - `rejectDmcaNotice`: `received` → `rejected` with required `resolutionNotes`. No content change, no strike.
   - `closeDmcaNotice`: allowed ONLY from `received` (withdrawn/resolved before takedown — no content or strike action), `takedown_executed` (permanent closure — content **remains disabled** permanently, strike **remains active**), and `litigation_hold` (court order / permanent injunction — content **remains disabled** permanently, strike **remains active**). Refuses `counter_notice_received` with `409` (must resolve via `restore` or `litigation-hold`).
   - `listDmcaNotices`: cursor-paginated `(createdAt DESC, id DESC)` or put-back urgency sort (`sort: "created_desc" | "put_back_due"` where `put_back_due` orders `put_back_latest_at ASC NULLS LAST, id ASC`), filterable by `status`, `contentId`, `creatorId`, `userId`, and `overduePutBack: boolean` (`status = 'counter_notice_received' AND put_back_latest_at < now`). Each returned notice includes computed `overduePutBack: boolean`.
   - `listDmcaStrikes`: cursor-paginated `(issuedAt DESC, id DESC)` filterable by `creatorId`, `userId`, `status`, returning `activeRollingCount` when filtered by a single `creatorId` or `userId`.
   - `retractDmcaStrike`: locks strike `FOR UPDATE`, refuses already-retracted (`ConflictError`), transitions `active` → `retracted` with required `reason`. Does not auto-reactivate creator profiles.

---

### Admin Routes, Security & Logging Boundaries

#### Route Mount Order (`apps/api/src/app.ts`)
- Mount `app.route("/api/legal", legalRoutes)` unconditionally in the always-on routes block (full & minimal modes).
- Mount `app.route("/api/admin/dmca", adminDmcaRoutes)` **ahead of `app.route("/api/admin", adminRoutes)`**.
- Every endpoint in `adminDmcaRoutes` chains `requireAuth`, `requireRole("admin")`, uses `apps/api/src/lib/validator.ts`, sets `Cache-Control: no-store`, and documents OpenAPI responses:
  - `GET /api/admin/dmca/notices`
  - `POST /api/admin/dmca/notices`
  - `GET /api/admin/dmca/notices/:id`
  - `PATCH /api/admin/dmca/notices/:id/notifications`
  - `POST /api/admin/dmca/notices/:id/takedown`
  - `POST /api/admin/dmca/notices/:id/reject`
  - `POST /api/admin/dmca/notices/:id/counter-notice`
  - `POST /api/admin/dmca/notices/:id/litigation-hold`
  - `POST /api/admin/dmca/notices/:id/restore`
  - `POST /api/admin/dmca/notices/:id/close`
  - `GET /api/admin/dmca/strikes`
  - `POST /api/admin/dmca/strikes/:id/retract`

#### Logging & PII Controls (`packages/shared/src/logging-constants.ts`, `docs/logging.md`)
- Add `"claimantEmail"` and `"*.claimantEmail"` to `LOG_REDACTION_PATHS`.
- Structured Pino audit events (`dmca_notice_created`, `dmca_takedown_executed`, `dmca_notice_rejected`, `dmca_counter_notice_received`, `dmca_litigation_hold_recorded`, `dmca_content_restored`, `dmca_notice_closed`, `dmca_notifications_recorded`, `dmca_strike_retracted`, `dmca_repeat_infringer_action`) emit strictly non-PII IDs (`event`, `actorId`, `noticeId`, `contentId`, `creatorId`, `strikeId`, `status`, `ip`) — never `claimantEmail`, `claimantName`, `workDescription`, or `resolutionNotes`.

#### Interaction with DSAR Export & Self-Service Account Deletion
- Every user and creator FK on `dmca_notices` and `dmca_strikes` is `ON DELETE SET NULL`, and `dmca_strikes` carries NO non-null target DB CHECK constraint. Neither `POST /api/me/delete` nor creator deletion can ever block on DMCA records; legal notice rows and pseudonymous `subjectHash` / `subjectHashVersion` strike records survive erasure.
- `GET /api/me/export` intentionally excludes `dmca_notices` rows so third-party claimant PII (`claimantEmail`, `claimantName`) is never disclosed outside statutory §512(g) counter-notice forwarding. Documented in `docs/admin.md`.

---

### Web Surface (`apps/web`)

1. **`apps/web/src/routes/dmca.tsx` & `dmca.module.css`:**
   - Standing public legal page — **no launch-mode guard** (accessible in both `full` and `minimal` modes).
   - Route `loader` fetches `/api/legal/dmca` (catching network/non-2xx failures cleanly and falling back to `{ registrationPending: true, agent: null, fallbackEmail: "admin@s-nc.org", ... }`).
   - `head()` sets `title: "Copyright & DMCA Policy - S/NC"`, `description`, `og:title`, `og:description`, `og:type`, canonical `${siteUrl()}/dmca`.
   - Semantic CSS tokens only (`color-leaks.test.ts` green), single `<h1>`, no skipped heading levels.
   - Sections:
     1. Designated Copyright Agent (rendered from loader config or explicit pending-registration callout directing inquiries to `admin@s-nc.org`).
     2. Filing a Copyright Notice (all 6 elements under 17 U.S.C. §512(c)(3)(A)).
     3. Submitting a Counter-Notification (all 4 elements under 17 U.S.C. §512(g)(3) + 10–14 U.S. federal business-day put-back timeline in Eastern Time).
     4. Repeat-Infringer Policy: explicitly states that a strike is recorded when a valid takedown executes and is automatically retracted if material is restored via counter-notice or claimant withdrawal; three active strikes on a creator profile within a rolling 365-day window automatically deactivate that creator profile (requiring administrator review to reinstate); accounts accumulating three active strikes across profiles are reviewed by administrators for termination in appropriate circumstances.
2. **`apps/web/src/routes/terms.tsx`:** Update the Copyright and repeat infringers section to link directly to `/dmca` alongside `admin@s-nc.org`.
3. **`apps/web/src/components/layout/footer.tsx`:** Add `<Link to="/dmca">DMCA</Link>` alongside `Privacy · Terms · Accessibility` in both `full` and `minimal` modes so the designated-agent notice page is 1 click from every page (§512(c)(2)).

---

### Documentation Updates

Update standing docs in current-state prose (zero `.work/` references):
- `docs/admin.md`: document `/api/admin/dmca/*` endpoints, §512(g)(2) notification timestamps & `overduePutBack` filter, 10–14 federal business-day put-back enforcement (`America/New_York`), `restoreBasis`, permanent `close` vs `restore`, the mandatory admin step to inspect `sharedAssetContentIds` for shared library assets on takedown, repeat-infringer 3-strike / 365-day creator deactivation & manual reinstatement, and DSAR/erasure boundary.
- `docs/content.md`: document DMCA disablement (`dmcaDisabledAt` + `deletedAt`, preserved storage objects for put-back, playout-pool removal, creator self-delete before takedown).
- `docs/logging.md`: document `claimantEmail` redaction and DMCA structured audit events.
- `.env.example`: document `DMCA_AGENT_NAME`, `DMCA_AGENT_EMAIL`, `DMCA_AGENT_ADDRESS`, `DMCA_AGENT_PHONE`.

---

### Verification Strategy

1. **Shared unit tests (`packages/shared/tests/dmca.test.ts`):**
   - `addUsFederalBusinessDays` verifying day 0 is excluded, `America/New_York` evening boundary (e.g. 22:00 ET = next UTC day), weekends, all 11 5 U.S.C. §6103(a) federal holidays (incl. Juneteenth and Sat/Sun observance + Dec 31/Jan 1), Inauguration Day, and exact 10/14-day outputs; schema & transition validation.
2. **API unit tests:**
   - `apps/api/tests/unit/config.test.ts`: empty-string `DMCA_AGENT_*` normalization, partial-config rejection, full-config acceptance.
   - `apps/api/tests/routes/legal.routes.test.ts`: `GET /api/legal/dmca` pending vs configured.
   - `apps/api/tests/routes/admin-dmca.routes.test.ts`: `401` unauthenticated & `403` non-admin refusals across every admin endpoint.
   - `apps/api/tests/logging/logger.test.ts`: `claimantEmail` / `*.claimantEmail` redaction.
3. **API live-Postgres integration tests (`apps/api/tests/integration/dmca.test.ts`):**
   - Full lifecycle: create notice → takedown (`404` on `/api/content/:id` & `/media`, creator cannot `POST /:id/publish`, `channel_content` removed, storage intact, 1 active strike) → record notifications (`subjectNotifiedAt`, `claimantForwardedAt`) → counter-notice (10 & 14 business days persisted, `overduePutBack` filter + `put_back_due` sort verified) → refusal on `close` from `counter_notice_received` (`409`) → refusal restoring with `no_action_filed` before `putBackEarliestAt` (`409`) → restore after `putBackEarliestAt` (restores `publishedAt`, clears `deletedAt`/`dmcaDisabledAt`, retracts strike) → draft restore preserves `publishedAt: null` → litigation hold + `court_resolved` restore → permanent `close` from `takedown_executed` keeping content disabled and strike active.
   - Creator self-delete before takedown: `DELETE /api/content/:id` followed by `takedown` succeeds with `alreadyRemovedByCreator: true` and issues strike; subsequent restore retracts strike with `contentRestored: false, contentRestoreReason: "already_removed_by_creator"`.
   - Shared library asset detection: takedown returns `sharedAssetContentIds` naming active sibling content sharing a `library/` storage key without disabling the sibling.
   - Multi-notice overlap + concurrent takedown/restore races: two notices target the same content; restoring Notice 1 keeps content disabled (`contentRestored: false, contentRestoreReason: "overlapping_hold"`); restoring Notice 2 brings content back online (`contentRestored: true`). Plus both a two-notice concurrent takedown + restore race on the same `content_id` AND a same-notice concurrent takedown + restore Promise race verifying strict `content → dmca_notices` serialization with zero deadlocks.
   - Repeat-infringer policy & manual reinstatement: 3 active strikes within 365 days automatically sets `creator_profiles.status = "inactive"` (`creatorDeactivated: true`); retracting a strike afterward does **not** auto-reactivate the creator profile; retracted strikes do not count toward the 3-strike threshold.
   - DSAR / account & creator deletion compatibility: `POST /api/me/delete` succeeds `200` for a user referenced by `dmca_notices` & `dmca_strikes` (user FKs set `NULL`, pseudonymous `subjectHash` preserved); hard-deleting a creator profile referenced by a creator-only strike (`userId = NULL, subjectHash = NULL`) succeeds without violating any CHECK constraint; `GET /api/me/export` never includes `dmca_notices` or `claimantEmail`.
4. **Web unit tests (`apps/web/tests/unit/routes/dmca.test.tsx`, `footer.test.tsx`, `color-leaks.test.ts`):**
   - `/dmca` renders configured agent vs pending fallback and all §512(c)(3)/§512(g)(3)/repeat-infringer policy elements; footer includes `/dmca` in both full & minimal modes; `color-leaks.test.ts` passes cleanly.
5. **NextUp checks:** `tests`, `integration`, `migrations`, `platform-lint`, `doc-links`.
