---
id: "gf7h7m7v-add-self-service-dsar-json-export-account-deletion-and-privacy-request-appeal-log"
title: "Add self-service DSAR JSON export, account deletion, and privacy request/appeal log"
created: "2026-12-28T20:31:33Z"
updated: "2026-12-28T21:51:49Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","ui","schema","docs"]
stage: "done"
parent: "m4408x69-wave-2-gate-a-self-service-dsar-json-export-account-deletion-and-retention-purges"
kind: "feature"
domain: ["identity","community"]
---
## Intent

Implement self-service data portability (`GET /api/me/export`), self-service account erasure (`POST /api/me/delete` following the erasure invariants in `docs/admin.md` with password/re-authentication and last-admin / last-creator-owner / active-subscription safety guards), a `/settings` Privacy & Data UI, and a durable jurisdiction-aware `privacy_requests` request & appeal log (`CTL-DATA-03..07, 09`, Colorado CPA 24-month retention / 45-day deadline, GDPR 1-month deadline).

## Acceptance

- A1. Design and implement `GET /api/me/export` returning a structured, versioned JSON export of all personal data held for the authenticated user (account profile, linked provider names without secrets/tokens, roles, creator memberships, follows, notification preferences, inbox notifications, consent log, founder supporter profile & contributions, case-insensitive matching mailing-list subscription & consent events, and case-insensitive matching studio inquiries; explicitly excluding password hashes, TOTP secrets, backup codes, OAuth tokens, and session tokens), with `Content-Disposition: attachment` and strict rate limiting.
- A2. Design and implement `POST /api/me/delete` with explicit confirmation and re-authentication (password check for credential accounts; fresh session verification for passwordless accounts), refusing deletion when the user is the sole platform admin or sole owner of an active creator profile, cleaning up non-cascading `content_asset_grants.granted_by_user_id`, removing matching mailing-list & studio inquiry records (handling active Stripe subscriptions cleanly), preserving anonymized `founder_contributions` (`user_id = NULL`), clearing sessions/cookies, and emitting structured Pino audit events without PII.
- A3. Add a `privacy_requests` Drizzle table + generated migration (`drizzle-kit`) and admin API (`/api/admin/privacy-requests`) tracking DSAR access/export/deletion/correction requests and Colorado CPA/GDPR appeals (jurisdiction, statutory deadline, status, non-PII subject hash/reference for 24-month auditability after erasure), automatically logging self-service export and deletion completions.
- A4. Add a Privacy & Data section to `/settings` (`apps/web/src/routes/settings/index.tsx`) with 1-click JSON export download and password/confirmation-gated account deletion dialog, using existing S/NC semantic tokens and accessible controls.
- A5. Unit tests + live-Postgres integration tests (happy paths, re-auth refusals, sole-admin / sole-creator-owner refusals, non-cascading FK handling, DSAR log recording) + `migrations` + `platform-lint` + `doc-links` + updated `docs/admin.md` / `docs/auth.md` / `docs/logging.md` / `/privacy` pass cleanly.

## Design

### Outcome & Constraints

Deliver self-service data portability (`GET /api/me/export`), self-service account erasure (`POST /api/me/delete`), a `/settings` Privacy & Data section reusing S/NC's existing `Button` and Ark UI `Dialog` primitives, and a durable jurisdiction-aware `privacy_requests` table + `/api/admin/privacy-requests` endpoints supporting Colorado CPA (45-day response, 45-day appeal, 24-month pseudonymous audit log) and GDPR (30-day response).

Hard invariants verified against the live codebase:
- **Email verification gate for email-keyed data (Finding #1):** Because `emailAndPassword.requireEmailVerification` is `false` in `apps/api/src/auth/auth.ts`, an unverified account (`users.emailVerified !== true`, including Mastodon `@users.invalid` accounts) MUST NEVER read or erase email-keyed rows (`mailing_list_subscribers`, `mailing_list_consent_events`, `studio_inquiries`, `invite_tokens` by email, email-OTP `verifications`, or email-matched `pgboss.job` rows). Unverified accounts export and erase ONLY `userId`-keyed records; `GET /api/me/export` includes `emailKeyedDataOmitted: true` with an explicit note directing unverified users to verify their email or contact `admin@s-nc.org`.
- **Pseudonymous DSAR audit log (Finding #8):** Colorado 4 CCR 904-3 requires retaining a log of privacy requests & appeals for 24 months. `privacy_requests` stores a keyed HMAC-SHA256 `subject_hash` (`hash_version = 1`) derived from normalized lowercase email plus a nullable `user_id` (`ON DELETE SET NULL`). Under GDPR this keyed hash is **pseudonymous personal data** (not anonymous data) and is documented honestly as such; raw email and display name are never stored or logged.
- **Zero credential/secret leakage in exports:** `GET /api/me/export` uses explicit per-table column allowlists and excludes `accounts.password`, `accounts.accessToken`, `accounts.refreshToken`, `accounts.idToken`, `two_factor.secret`, `two_factor.backupCodes`, `sessions.token`, `calendar_feed_tokens.token`, `verifications.value`, `oauth_provider_access_tokens.token`, `oauth_refresh_tokens.token`, and internal staff notes (`studio_inquiries.internalNotes`, `studio_inquiries.updatedBy`, `booking_requests.reviewedBy`, `booking_requests.reviewNote`).
- **Transactional erasure with deterministic row locking & zero orphaned FKs (Findings #2, #4, #6, #9):** Every FK to `users.id` in `apps/api/src/db/schema/*.ts` has been audited; `users` is locked `FOR UPDATE`, admin/creator-owner rows are selected `FOR UPDATE` in deterministic order and counted in JS (never `FOR UPDATE` with `COUNT(*)`), the sole `NO ACTION` FK (`content_asset_grants.granted_by_user_id`) is explicitly revoked inside the transaction (and called out in the deletion dialog), `founder_contributions.user_id` becomes `NULL` (`ON DELETE SET NULL`), and `chat_moderation_actions` cascades via existing FKs (explicitly documented as an accepted trade-off so moderator deletion does not fail FK checks; can be revisited if long-term moderation audit retention is needed before public launch).
- **Generated migrations only:** `privacy_requests` is generated strictly via `bun run --filter @snc/api db:generate` and verified by `bash apps/api/scripts/validate-migrations.sh`.

### Alternatives Considered & Chosen Approach

1. **Email-keyed export & deletion gate (Finding #1): require `users.emailVerified === true` (chosen)**
   - *Rejected:* Matching `studio_inquiries` / `mailing_list_subscribers` by `lower(users.email)` regardless of `emailVerified` allows an attacker to register an unverified account with a victim's email address, exfiltrate the victim's inquiry/mailing-list PII via `GET /api/me/export`, and destroy it via `POST /api/me/delete`.
   - *Chosen:* Branch explicitly on `user.emailVerified === true`. When `true`, include/delete email-keyed rows (`mailing_list_*`, `studio_inquiries`, email-matched `invite_tokens`, OTP `verifications`, email-matched `pgboss.job` rows) and set `emailKeyedDataOmitted: false`. When `false`, operate strictly on `userId`-keyed records and return `emailKeyedDataOmitted: true` with `emailKeyedDataNotice` pointing to email verification or `admin@s-nc.org`.

2. **Active recurring Stripe subscription guard (Finding #6): block non-canceling `active`, `past_due`, and `incomplete` subscriptions (chosen)**
   - *Chosen:* Inside the erasure transaction (after locking the `users` row `FOR UPDATE`), check `user_subscriptions` where `userId = user.id` AND `(status IN ('past_due', 'incomplete') OR (status = 'active' AND cancelAtPeriodEnd = false))`. Refuse with `409 ConflictError("Cancel your active recurring subscription in billing settings before deleting your account so you are not billed further.")`. Allow deletion when `status = 'active'` and `cancelAtPeriodEnd = true` (no further renewal charge will occur). Document in `docs/admin.md` that if a Stripe checkout webhook arrives concurrently after erasure for a deleted `userId`, webhook handlers safely skip/warn on missing user rather than recreating an account.

3. **Re-authentication & abuse throttling on `POST /api/me/delete` and `GET /api/me/export` (Finding #7):**
   - **Credential accounts (`accounts` row with `providerId = 'credential'` and non-null `password`):** require `body.password` verified via Better Auth's `verifyPassword({ hash, password })` (`better-auth/crypto`). Wrong/missing password returns `401 UnauthorizedError("Invalid password")`.
   - **Passwordless accounts:** require authoritative DB `sessions.createdAt` within the last **10 minutes** (`600_000` ms) — never `expiresAt`. Stale session returns `403 ReauthRequiredError` (code `"REAUTH_REQUIRED"`).
   - **Confirmation:** both paths require exact `body.confirmation === "DELETE"`.
   - **Per-endpoint rate limits & per-user throttles:**
     * Separate IP limiters: `meExportLimiter` (`getScopedRateLimitMax(config, 3)` per minute) and `meDeleteLimiter` (`getScopedRateLimitMax(config, 5)` per minute).
     * **Per-user failed delete password throttle:** in-memory per-`userId` sliding/fixed window (5 failed password checks per 15 minutes → `429 RateLimitError`, bypassed only under `AUTH_RATE_LIMIT_PROFILE=e2e` with high cap) so a stolen session cannot brute-force the password across rotating IPs.
     * **Export audit-row dedup:** `GET /api/me/export` records at most one `self_service` `export` row in `privacy_requests` per `(subjectHash, UTC calendar day)` (updating `completedAt`/`updatedAt` on repeat same-day downloads) so repeated exports cannot flood `privacy_requests`.
     * **CSRF defense:** `POST /api/me/delete` uses `validator("json", DeleteAccountRequestSchema)` (which requires `application/json` body parsing — cross-site HTML forms cannot forge JSON `Content-Type` without CORS preflight, pinned by an explicit test).

4. **Session-cookie clearing after account deletion (Finding #3): derive from Better Auth context (chosen)**
   - *Rejected:* Hardcoding `Max-Age=0; Path=/; HttpOnly; SameSite=Lax` omits `Secure` on `__Secure-better-auth.session_token`, which browsers ignore.
   - *Chosen:* Read cookie names and attributes from `(await auth.$context).authCookies` (`sessionToken`, plus `sessionData` when present) and append `Set-Cookie` expiration headers (`Max-Age=0`) preserving each cookie's exact `Secure`, `HttpOnly`, `SameSite`, `Path`, and `Domain` attributes (with fallback ensuring any `__Secure-` cookie always includes `Secure`).

5. **Concurrency-safe locking & cleanup inside erasure transaction (Findings #2 & #4):**
   - Lock target `users` row `FOR UPDATE` first.
   - **Sole admin guard:** `SELECT user_id FROM user_roles WHERE role = 'admin' ORDER BY user_id FOR UPDATE` → count rows in application code; if caller is an admin and `rows.length <= 1`, throw `409 ConflictError`.
   - **Sole active creator owner guard:** query caller's non-archived creator IDs (`creator_members` joined `creator_profiles` where `role = 'owner'` and `status != 'archived'`), then lock all owner rows for those creator IDs with `SELECT creator_id, user_id FROM creator_members WHERE creator_id IN (...) AND role = 'owner' ORDER BY creator_id, user_id FOR UPDATE` → group & count in JS; if any creator has `<= 1` owner, throw `409 ConflictError`.
   - **Verification cleanup:** always delete `verifications` where `value = userId`; additionally, when `user.emailVerified === true`, delete `verifications` where `lower(identifier) = normalizedEmail` OR `lower(identifier) IN ('sign-in-otp-' || normalizedEmail, 'email-verification-otp-' || normalizedEmail, 'forget-password-otp-' || normalizedEmail, 'change-email-otp-' || normalizedEmail)` (matching Better Auth's `${type}-otp-${email}` identifier format).
   - **pg-boss cleanup without aborting the Postgres transaction:** probe `SELECT to_regclass('pgboss.job') AS tbl` first; only when non-null, delete ALL non-active rows (`state != 'active'`, aligning with `docs/admin.md` so `completed`/`failed`/`cancelled`/`created`/`retry` payloads with PII are all cleared) matching `data->>'userId' = userId` (and `OR lower(data->>'email') = normalizedEmail` ONLY when `user.emailVerified === true`).

6. **Pseudonymous hash versioning & key management (Finding #8):**
   - `privacy_requests` includes `hashVersion: integer("hash_version").notNull().default(1)`.
   - Key derivation: use optional `PRIVACY_LOG_HMAC_KEY` env var (min 32 chars when set) if configured, falling back to HKDF-SHA256 from `config.BETTER_AUTH_SECRET` (`info = "snc-privacy-request-subject-hash-v1"`), documented in `docs/auth.md` & `.env.example` so rotating `BETTER_AUTH_SECRET` does not break 24-month correlation when a dedicated `PRIVACY_LOG_HMAC_KEY` is configured.

### Schema & Migration Contract (`schema` surface)

New domain schema `apps/api/src/db/schema/privacy-request.schema.ts` + shared registries/schemas in `packages/shared/src/privacy-request.ts` (exported from `packages/shared/src/index.ts`):
- Closed registries in `@snc/shared`:
  - `PRIVACY_REQUEST_TYPES = ["access", "export", "deletion", "correction", "opt_out"] as const`
    - *Mapping:* `"export"` = machine-readable portability download (auto-logged by `GET /api/me/export`); `"access"` = manual confirm/access request (GDPR Art. 15 / CPA right to confirm & access); `"deletion"` = erasure (auto-logged by `POST /api/me/delete` or manual); `"correction"` = rectification; `"opt_out"` = manual opt-out request.
  - `PRIVACY_REQUEST_JURISDICTIONS = ["co_cpa", "eu_uk_gdpr", "ca_ccpa", "other"] as const`
  - `PRIVACY_REQUEST_STATUSES = ["received", "in_progress", "completed", "denied", "appealed", "appeal_resolved"] as const`
  - `PRIVACY_REQUEST_SOURCES = ["self_service", "email_admin"] as const`
- **Explicit allowed status transition map** (`ALLOWED_PRIVACY_STATUS_TRANSITIONS` in `@snc/shared`):
  - `received` → `in_progress`, `completed`, `denied`
  - `in_progress` → `completed`, `denied`
  - `denied` → `appealed`
  - `completed` → `appealed` (partial fulfillment appeal)
  - `appealed` → `appeal_resolved`
  - `appeal_resolved` → *(terminal — no further transitions)*
  - Reject invalid transitions with `409 ConflictError`.
- `privacy_requests` table (`privacyRequests`):
  - `id: text("id").primaryKey()` (UUID)
  - `subjectHash: text("subject_hash").notNull()`
  - `hashVersion: integer("hash_version").notNull().default(1)`
  - `userId: text("user_id").references(() => users.id, { onDelete: "set null" })`
  - `requestType`, `jurisdiction` (default `"co_cpa"`), `source`, `status` (default `"received"`) — all enforced with DB `CHECK` constraints matching `@snc/shared` registries
  - `receivedAt`, `dueAt`, `completedAt`, `appealedAt`, `appealDueAt`, `appealResolvedAt` (`timestamptz`)
  - `resolutionSummary: text("resolution_summary")` (max 500 chars in Zod, documented as non-PII operational summary only)
  - `handledByUserId: text("handled_by_user_id").references(() => users.id, { onDelete: "set null" })`
  - `createdAt`, `updatedAt`
- Indexes: `(createdAt, id)`, `(status, dueAt)`, `(subjectHash, createdAt)`.
- Generate migration strictly via `bun run --filter @snc/api db:generate` + `db:migrate` + `validate-migrations.sh`.

### Complete Export Inventory (`GET /api/me/export`, Finding #5)

Explicit versioned JSON envelope (`{ schemaVersion: "1.0", exportedAt, emailKeyedDataOmitted, emailKeyedDataNotice, ... }`):
- **Included `userId`-keyed categories (complete, un-truncated reads using explicit column allowlists; large tables such as `chatMessages` and `inboxNotifications` read completely in deterministic keyset batches internally so no silent `LIMIT` truncation occurs):**
  1. `account`: `id, name, email, emailVerified, image, twoFactorEnabled, createdAt, updatedAt`
  2. `linkedProviders`: `accounts.providerId, createdAt` (never password/tokens)
  3. `sessions`: `id, ipAddress, userAgent, createdAt, updatedAt, expiresAt` (never `token`)
  4. `roles`: `role, createdAt`
  5. `creatorMemberships`: `creatorId, role, createdAt`
  6. `creatorFollows`: `creatorId, createdAt`
  7. `channelNotifySubscriptions`: `channelId, createdAt`
  8. `notificationPreferences`: `eventType, channel, enabled, updatedAt`
  9. `inboxNotifications`: `id, type, title, body, actionUrl, read, createdAt`
  10. `consentLog`: `id, consentType, policyVersion, consentTextVersion, source, capturedAt`
  11. `founderSupporter`: `founderSince, preferenceOption, preferenceOther, preferenceUpdatedAt, createdAt`
  12. `founderContributions`: `id, cadence, amountCents, currency, status, createdAt`
  13. `subscriptions`: `id, planId, status, currentPeriodEnd, cancelAtPeriodEnd, customPriceCents, createdAt`
  14. `bookingRequests`: `id, serviceId, preferredDates, notes, status, createdAt, updatedAt` *(excludes staff-authored `reviewedBy` & `reviewNote`)*
  15. `calendarEvents`: `id, title, description, startAt, endAt, allDay, eventType, location, visibility, creatorId, projectId, createdAt, updatedAt` (rows where `createdBy = userId`)
  16. `customEventTypes`: `id, label, slug, createdAt` (rows where `createdBy = userId`)
  17. `calendarFeedTokens`: `id, createdAt` (metadata only, never `token`)
  18. `eventReminders`: `eventId, createdAt`
  19. `projects`: `id, title, description, creatorId, completed, completedAt, createdAt, updatedAt` (rows where `createdBy = userId`)
  20. `invitesCreated`: `id, type, email, expiresAt, acceptedAt, createdAt` (never `tokenHash`)
  21. `chatMessages`: `id, roomId, content, createdAt`
  22. `chatModerationActions`: `id, roomId, action, durationSeconds, reason, createdAt, expiresAt` (rows where `targetUserId = userId`, omitting moderator identity)
  23. `oauthConsents`: `id, clientId, scopes, createdAt, updatedAt` (from `oauth_provider_consents`)
- **Included email-keyed categories (ONLY when `user.emailVerified === true`; empty arrays + `emailKeyedDataOmitted: true` otherwise):**
  24. `mailingList`: matching `mailing_list_subscribers` (`id, email, name, status, confirmedAt, unsubscribedAt, createdAt`) + `mailing_list_consent_events` (`id, eventType, policyVersion, consentTextVersion, source, createdAt`)
  25. `studioInquiries`: matching `studio_inquiries` (`id, name, bandOrProjectName, email, phone, preferredContactMethod, services, projectType, projectDetails, availability, budgetRange, newsletterOptIn, status, createdAt` — excluding staff-authored `internalNotes` & `updatedBy`)
- **Explicitly excluded (with rationale):** credentials/secrets (`password`, `accessToken`, `refreshToken`, `idToken`, `two_factor.secret`, `backupCodes`, `sessions.token`, `calendar_feed_tokens.token`, `invite_tokens.tokenHash`, `verifications.value`, OAuth access/refresh tokens), internal staff notes (`studio_inquiries.internalNotes`/`updatedBy`, `booking_requests.reviewedBy`/`reviewNote`), and transient internal delivery queue rows (`notification_jobs` / `pgboss.job`).

### API Routes, Audit & Web UI Contracts

- **`apps/api/src/routes/me.routes.ts`:**
  - `GET /api/me/export` (`meExportLimiter`, `requireAuth`) → attachment JSON (`Content-Disposition: attachment; filename="snc-data-export-YYYY-MM-DD.json"`, `Cache-Control: no-store`), logs `{ event: "user_data_exported", userId, emailKeyedDataOmitted, ip }`.
  - `POST /api/me/delete` (`meDeleteLimiter`, `requireAuth`, `validator("json", DeleteAccountRequestSchema)`) → clears session cookies using `(await auth.$context).authCookies` (preserving `Secure` on `__Secure-` names), logs `{ event: "user_account_deleted", userId, emailKeyedDeleted, ip }` (note: logs erased `userId` only — never email, display name, or password), returns `200 { deleted: true }`.
- **`apps/api/src/routes/admin-privacy-requests.routes.ts`** mounted at `/api/admin/privacy-requests` ahead of `/api/admin` in `apps/api/src/app.ts` (`requireAuth, requireRole("admin")`):
  - `GET /` (cursor-paginated, filterable by `status` / `requestType`), `POST /` (hashes `subjectEmail` into `subjectHash`, never stores/logs email), `PATCH /:id` (enforces `ALLOWED_PRIVACY_STATUS_TRANSITIONS`, sets `completedAt` / `appealedAt` + `appealDueAt` (+45d) / `appealResolvedAt`).
  - Redaction: add `subjectEmail`, `*.subjectEmail` to `LOG_REDACTION_PATHS`.
- **`apps/web/src/components/settings/privacy-data-settings.tsx` (+ `.module.css`)** mounted in `apps/web/src/routes/settings/index.tsx`:
  - Reuses existing `Button` (`secondary` / `danger`) and Ark UI `Dialog` (`DialogRoot`, `DialogBackdrop`, `DialogContent`, `DialogTitle`, `DialogDescription`, `DialogCloseTrigger`) with semantic tokens only.
  - Export button downloads JSON Blob with `role="status"` feedback (and notes if email is unverified).
  - Delete dialog explicitly discloses: (a) what is erased (and that asset sharing grants created by the user are revoked, and email-keyed records are erased only if email is verified), (b) that anonymized financial ledger rows (`founder_contributions`) and a pseudonymous 24-month DSAR log entry remain, and (c) requires typing `DELETE` + password (or 10-minute fresh session for passwordless accounts).

### Documentation Updates (`docs` surface)

- `docs/admin.md`: Update Privacy deletion & export runbook for self-service `GET /api/me/export`, `POST /api/me/delete`, `/api/admin/privacy-requests`, unverified-email handling, `chat_moderation_actions` cascade note, and concurrent Stripe webhook note.
- `docs/auth.md`: Document separate `/api/me/export` (`3/min`) & `/api/me/delete` (`5/min`) limiters, per-user failed-delete throttle, `REAUTH_REQUIRED`, and optional `PRIVACY_LOG_HMAC_KEY`.
- `docs/logging.md`: Document `user_data_exported`, `user_account_deleted` (explicitly noting it logs `userId` only — no email or name), `privacy_request_created`, `privacy_request_updated`, and `subjectEmail` redaction.
- `.env.example`: Document optional `PRIVACY_LOG_HMAC_KEY`.
- `apps/web/src/routes/privacy.tsx`: Link to `/settings` for self-service export/deletion alongside `admin@s-nc.org` for unverified/non-account requests.

### Verification Strategy

- **Unit tests:** `deriveSubjectHash` (dedicated key vs HKDF fallback + `hashVersion`), `computePrivacyDueDate` (30d GDPR / 45d CPA / 45d appeal), `ALLOWED_PRIVACY_STATUS_TRANSITIONS` valid & invalid transitions, cookie expiration header builder asserting `Secure` on `__Secure-` cookies and configured `Domain`, per-user failed-delete-password throttle, non-JSON CSRF rejection on `POST /api/me/delete`, `admin-privacy-requests.routes` 401/403 refusals, `PrivacyDataSettings` export & delete dialog states, `color-leaks.test.ts`, and `logger.test.ts` (`subjectEmail` redaction).
- **Live-Postgres integration tests (`apps/api/tests/integration/account-privacy.test.ts`):**
  - Verified-email export includes all 25 categories (no truncation, no secrets/tokens/internal notes) and deduplicates same-day `privacy_requests` export rows.
  - **Unverified-email isolation test (Finding #1):** an unverified user (`emailVerified = false`) whose email matches foreign `mailing_list_subscribers` and `studio_inquiries` rows receives `emailKeyedDataOmitted: true` with empty `mailingList`/`studioInquiries` on export, and `POST /api/me/delete` leaves the foreign email-keyed rows completely untouched!
  - Delete refusals: wrong password (`401`), invalid confirmation (`400`), stale passwordless session (`403 REAUTH_REQUIRED`), sole platform admin (`409`), sole owner of active creator (`409`), non-canceling `active`/`past_due`/`incomplete` subscription (`409`), while `active` with `cancelAtPeriodEnd: true` is allowed!
  - **Rendezvous concurrency test (Finding #2):** two admins attempting `POST /api/me/delete` concurrently via barrier/rendezvous — exactly one succeeds (`200`) and the other refuses cleanly (`409`), leaving 1 platform admin intact with zero deadlock!
  - Eligible verified-user delete with `content_asset_grants.granted_by_user_id`, OTP `verifications` (`sign-in-otp-<email>`), non-active `pgboss.job` rows, matching mailing list & studio inquiry rows, and `founder_contributions` — verifies grants/email-keyed/OTP/non-active-job rows are erased, `founder_contributions` survives with `user_id = NULL`, and pseudonymous `privacy_requests` row (`user_id = NULL`, `subject_hash`, `hash_version = 1`) is persisted!
  - Admin `/api/admin/privacy-requests` CRUD, status transitions, appeal deadline (+45d), and 401/403 refusals.
- **Checks:** `nextup check` (`tests`, `integration`, `migrations`, `platform-lint`, `doc-links`) + API/Web typecheck & build.
