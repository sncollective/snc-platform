---
id: "qj8be3xq-add-opt-in-totp-mfa-twofactor-with-backup-codes-and-optional-admin-enforcement"
title: "Add opt-in TOTP MFA (twoFactor) with backup codes and optional admin enforcement"
created: "2026-12-28T05:34:13Z"
updated: "2026-12-28T20:18:51Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","ui","schema","docs"]
stage: "done"
release: "0.5.0"
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
kind: "feature"
domain: ["identity"]
depends_on: ["9kv7m784-harden-auth-policy-bounds-oauth-pkce-security-audit-logs-and-sign-out-everywhere@done"]
---
## Intent

Enable opt-in TOTP multi-factor authentication (MFA) with backup codes via Better Auth's `twoFactor` plugin, plus a `/settings` MFA management UI and optional `REQUIRE_ADMIN_MFA` policy guard (`CTL-AUTH-03`, ASVS V6.3.3).

## Acceptance

- A1. Design and implement Better Auth `twoFactor` plugin integration in `apps/api/src/auth/auth.ts` with Drizzle schema + generated migration (`drizzle-kit`, never hand-written SQL) for the `two_factor` table and `users.twoFactorEnabled`.
- A2. Support TOTP enrollment (QR URI + manual secret), verification, backup-code generation/regeneration, and disable (requiring password/re-auth), emitting structured Pino audit events (`mfa_enabled`, `mfa_disabled`, `mfa_verified`, `mfa_failed`).
- A3. Add `/settings` security UI allowing any signed-in user to enroll, view one-time backup codes, and disable TOTP MFA, plus login-flow TOTP challenge handling when `twoFactorEnabled` is true.
- A4. Add optional `REQUIRE_ADMIN_MFA` env flag (default `false` so existing admin accounts aren't locked out before enrollment; documented in `.env.example` and `docs/auth.md`) that enforces MFA on `/api/admin/*` when enabled.
- A5. Unit tests + live-Postgres integration tests + `migrations` + `platform-lint` + `doc-links` pass cleanly.

## Design

### Outcome & Constraints

Add opt-in TOTP multi-factor authentication (MFA) with encrypted single-use backup codes using Better Auth 1.7.30's built-in `twoFactor` plugin, a `/settings` security management UI, inline second-factor challenge handling on `/login`, structured Pino MFA audit events, and an optional `REQUIRE_ADMIN_MFA` environment flag (default `false`) enforcing MFA on admin-only endpoints.

Key constraints verified against the live codebase:
- **Zero new dependencies:** `better-auth@1.7.30` already ships `better-auth/plugins/two-factor` and `better-auth/client/plugins` (`twoFactorClient`); `apps/web` already depends on `qrcode@^1.5.4` (`@types/qrcode@^1.5.6`), so QR codes render entirely client-side with zero third-party QR endpoints.
- **No accidental admin lockout:** `REQUIRE_ADMIN_MFA` defaults to `false`, and when `true`, `/settings`, `GET /api/me`, `GET /api/me/providers`, and `/api/auth/two-factor/*` remain accessible so an admin can enroll TOTP immediately without lockout.
- **Expand-migrate-contract schema safety:** Migrations are generated strictly via `bun run --filter @snc/api db:generate` (never hand-written SQL) and validated by `bash apps/api/scripts/validate-migrations.sh`.
- **No secret/code leakage:** TOTP secrets, `otpauth://` URIs, backup codes, and verification codes are never logged, and `LOG_REDACTION_PATHS` adds `totpURI` and `backupCodes` as defense in depth.

### Operator Decisions Recorded

1. **Alternate sign-in paths when MFA is enabled (Finding #2):** Operator selected **block email-OTP sign-in for MFA-enabled accounts** (requiring password + TOTP); social OAuth sign-ins (`google`, `apple`, `twitch`, `mastodon`) continue to rely on the upstream IdP's own MFA and do not run S/NC's TOTP challenge, documented explicitly as a trust boundary in `docs/auth.md`.
2. **UI interaction model (`docs/ux-decisions.md` / Finding #3):** Operator reviewed the interactive mockup `.mockups/screens/two-factor-mfa/index.html` (verified via Playwright captures at 1280px desktop and 390px mobile widths, zero overflow) and approved all interaction patterns:
   - Inline TOTP / backup-code challenge step inside `/login` (preserving `returnTo` and OIDC authorize query params without full reload).
   - Optional **"Trust this device for 30 days"** checkbox on the login challenge (unchecked by default).
   - `/settings` 5-state MFA management section (Off → QR + copyable manual setup key + 6-digit verify → one-time 10 backup codes with copy/download → Enabled with password-gated Regenerate & Disable; plus OAuth-only no-password notice).
   - `/admin` MFA-required notice panel linking to `/settings` when `REQUIRE_ADMIN_MFA=true`.

### Alternatives Considered & Chosen Approach

1. **Plugin ordering for OIDC & audit hooks (Finding #1): `[jwt, twoFactor, oauthProvider, emailOTP, securityAuditPlugin]` (chosen)**
   - *Rejected:* Placing `twoFactor` after `oauthProvider` allows a crafted `POST /api/auth/sign-in/email` carrying a signed `oauth_query` to trigger `@better-auth/oauth-provider`'s after-hook (`authorize-*.mjs`, which matches on `Set-Cookie` for the session token) *before* `twoFactor`'s after-hook deletes the session and swaps the response to `twoFactorRedirect`, risking issuance of an OIDC authorization code / `Location` header on password alone. Likewise, keeping login auditing in top-level `options.hooks.after` runs *before* all plugin after-hooks (`dispatch.mjs`), causing premature `auth_login_succeeded` logs before TOTP passes.
   - *Chosen:* Register `plugins` in exact order: **`jwt(...)` → `twoFactor(...)` → `oauthProvider(...)` → `emailOTP(...)` → `securityAuditPlugin()`**.
     - When an MFA-enabled user submits `/sign-in/email` (with or without `oauth_query`), `twoFactor`'s after-hook runs *before* `oauthProvider`, deletes the temporary session, clears the session cookie value (`deleteSessionCookie(ctx, true)`), sets `ctx.context.newSession = null`, and replaces `returned` with `{ twoFactorRedirect: true, twoFactorMethods: ["totp"] }`. When `oauthProvider`'s after-hook runs next, `sessionToken` is empty and `findSession` returns `null`, so `runOAuth2Authorize` never executes, no authorization code is minted, and no `Location` header is emitted.
     - `securityAuditPlugin()` runs *last* in `plugins`. On `/sign-in/email` and `/sign-in/email-otp`, it checks `ctx.context.newSession?.user.id ?? getReturnedUserId(returned)` **before** checking `returned instanceof Error`:
       - MFA-pending sign-in (`newSession === null`, `returned.twoFactorRedirect === true`): emits neither `auth_login_succeeded` nor `auth_login_failed`.
       - Successful sign-in (including trusted-device or OIDC `oauth_query` where `oauthProvider` converts `returned` into a 302 `APIError` or `{ redirect: true, url }`): `newSession.user.id` is present → emits `auth_login_succeeded` (never mis-logged as `auth_login_failed`).
       - Failed credential sign-in (`newSession` absent and `returned instanceof Error`): emits `auth_login_failed`.
   - `hooks.after` at top level retains only `recordSignupAgeEligibilityConsent(ctx)` for `/sign-up/email`.

2. **Blocking passwordless email-OTP & auto-sign-in bypass for MFA-enabled accounts (Finding #2):**
   - *Chosen:* Add a dedicated guard module `apps/api/src/auth/two-factor-guard.ts`:
     - **`blockEmailOtpForMfaUsers` (invoked in `hooks.before` alongside `requireSignupAgeEligibility`):** On `POST /sign-in/email-otp` and `POST /email-otp/verify-email`, normalizes `ctx.body?.email` (`trim().toLowerCase()`), queries `users` (`{ id, twoFactorEnabled }`), and if `user?.twoFactorEnabled === true`, logs `{ event: "mfa_email_otp_blocked", userId: user.id, path, method: "POST" }` at `warn` (never logging email or OTP) and throws `APIError.from("FORBIDDEN", { code: "MFA_EMAIL_OTP_DISABLED", message: "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app." })` before any OTP check or session creation.
     - **Defense-in-depth on `/verify-email` (`autoSignInAfterVerification: true`):** In `securityAuditPlugin`'s `hooks.after`, if `path === "/verify-email"` and `ctx.context.newSession?.user.twoFactorEnabled === true`, delete that auto-created session and clear the session cookie (`deleteSessionCookie(ctx, true)`) while keeping `emailVerified = true`, so clicking a stale verification link cannot mint an unchallenged session for an MFA-enabled user.
   - *Social OAuth boundary:* Social login (`google`, `apple`, `twitch`, `mastodon`) is intentionally left on the upstream IdP's MFA and does not invoke S/NC's TOTP challenge; `docs/auth.md` documents this explicitly so admins who require S/NC-enforced TOTP use email+password (or MFA-protected IdPs).

3. **Login challenge UX: inline step in `LoginForm` (chosen, operator-approved) vs. separate `/two-factor` route (`twoFactorPage`)**
   - *Chosen:* Register `twoFactorClient()` without `twoFactorPage`. When `authClient.signIn.email()` returns `{ data: { twoFactorRedirect: true } }`, `LoginForm` transitions inline to `TwoFactorChallengeForm` while preserving `returnTo` and any OIDC authorize query string intact. Works identically in `full` and `minimal` launch modes.

4. **Admin MFA enforcement placement: centralized in `requireRole` (chosen) vs. separate `app.use("/api/admin/*")` middleware**
   - *Chosen:* Enforce `config.REQUIRE_ADMIN_MFA` directly inside `requireRole` (`apps/api/src/middleware/require-role.ts`) immediately after role matching passes. When `REQUIRE_ADMIN_MFA === true`, any request whose authorization depends on the `"admin"` role (`roles.includes("admin") && userRoleValues.includes("admin") && !roles.some((r) => r !== "admin" && userRoleValues.includes(r))`) requires `user.twoFactorEnabled === true`, otherwise logs `admin_mfa_required` (`warn`) and throws `MfaRequiredError` (`403`, code `"MFA_REQUIRED"`). Covers 100% of `/api/admin/*` and all platform admin endpoints (`/api/playout/*`, `/api/simulcast/*`, `/api/emissions/*`). Non-admin `"stakeholder"` callers and dual-role `stakeholder`+`admin` callers on shared `requireRole("stakeholder", "admin")` routes retain stakeholder access; creator-team admin bypass in `requireCreatorPermission` sits outside `requireRole`. Both boundaries are documented explicitly in `docs/auth.md`.

5. **Passwordless / OAuth-only users: `allowPasswordless: false` (chosen)**
   - *Chosen:* Every enrollment, backup-code regeneration, and disable requires password re-authentication (satisfying A2). `TwoFactorSettings` checks `GET /api/me/providers` (`hasPassword`) and guides OAuth-only/OTP-only users to set a password first via `SetPasswordBanner`.

### Schema & Migration Contract (`schema` surface)

In `apps/api/src/db/schema/user.schema.ts` (merged into `auth.ts`'s `schema`):
1. Add `twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false)` to `users`.
2. Add `twoFactors` Drizzle table (SQL name `"two_factor"`, exported symbol `twoFactors` matching Better Auth's `usePlural: true` convention alongside `jwkss` in `oidc.schema.ts`):
   - `id: text("id").primaryKey()`
   - `secret: text("secret").notNull()` (index: `two_factor_secret_idx`)
   - `backupCodes: text("backup_codes").notNull()`
   - `userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" })` (unique index: `two_factor_user_id_idx`)
   - `verified: boolean("verified").notNull().default(true)`
   - `failedVerificationCount: integer("failed_verification_count").notNull().default(0)`
   - `lockedUntil: timestamp("locked_until", { withTimezone: true })`
3. Generate migration strictly with `bun run --filter @snc/api db:generate` and apply locally with `bun run --filter @snc/api db:migrate`. Verify with `bash apps/api/scripts/validate-migrations.sh`.

### Shared & API Contracts (`api` surface)

- **`packages/shared/src/auth.ts`:** Add `twoFactorEnabled: z.boolean().optional()` to `UserSchema` (runtime responses from `hydrateAuthContext` and `GET /api/me` always populate an explicit boolean).
- **`packages/shared/src/errors.ts`:** Export `MfaRequiredError extends AppError` with code `"MFA_REQUIRED"`, status `403`, default message `"Two-factor authentication is required for admin access. Enable it in Settings."`.
- **`packages/shared/src/logging-constants.ts`:** Add `"totpURI"`, `"*.totpURI"`, `"backupCodes"`, `"*.backupCodes"` to `LOG_REDACTION_PATHS`.
- **`apps/api/src/config.ts` & `.env.example`:** Add `REQUIRE_ADMIN_MFA` (`z.string().default("false").transform((v) => v === "true")`), documented in `.env.example` and `docs/auth.md`.
- **`apps/api/src/auth/auth.ts`:**
  - `hooks.before`: compose `requireSignupAgeEligibility` and `blockEmailOtpForMfaUsers`.
  - `plugins`: `[jwt(...), twoFactor(...), oauthProvider(...), emailOTP(...), securityAuditPlugin()]`.
  - `twoFactor` config: `issuer: "Signal to Noise Collective"`, `skipVerificationOnEnable: false`, `allowPasswordless: false`, `totpOptions: { digits: 6, period: 30 }`, `backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: "encrypted" }`, `twoFactorCookieMaxAge: 600`, `trustDeviceMaxAge: 60 * 60 * 24 * 30`, `accountLockout: { enabled: true, maxFailedAttempts: 10, durationSeconds: 900 }`. Omit `otpOptions` so `twoFactorMethods` is strictly `["totp"]`.
  - `securityAuditPlugin()` audit events (never logging codes, secrets, `totpURI`, `backupCodes`, passwords, session tokens, or emails):
    - `/sign-in/email`, `/sign-in/email-otp`: `auth_login_succeeded` (`info`, using `newSession?.user.id ?? getReturnedUserId(returned)` so OIDC 302s log as success and `twoFactorRedirect` does not fire prematurely) or `auth_login_failed` (`warn` when `returned instanceof Error` without `newSession`).
    - `/change-password`, `/revoke-other-sessions`, `/revoke-sessions`: `password_changed`, `sessions_revoked`.
    - `/two-factor/verify-totp`: `mfa_failed` (`warn`, `factor: "totp"`) on error; `mfa_enabled` (`info`, `factor: "totp"`) on enrollment flip (`newSession?.user.twoFactorEnabled === true && getReturnedTwoFactorEnabled(returned) === false`); `mfa_verified` (`info`, `factor: "totp"`) on sign-in / subsequent verification.
    - `/two-factor/verify-backup-code`: `mfa_failed` (`warn`, `factor: "backup_code"`) on error; `mfa_verified` (`info`, `factor: "backup_code"`) on success.
    - `/two-factor/generate-backup-codes`: `mfa_backup_codes_regenerated` (`info`) on success.
    - `/two-factor/disable`: `mfa_disabled` (`info`) on success.
- **Rate limiting:** `apps/api/src/app.ts` already routes `/api/auth/two-factor*` through `authStrictLimiter` (`10/min` strict, `1000/min` e2e), layered with Better Auth's per-challenge 5-attempt cap and 10-attempt / 15-minute `accountLockout`. Session-bound enrollment verification relies on `authStrictLimiter`.
- **`apps/api/src/middleware/auth-helpers.ts` & `apps/api/src/routes/me.routes.ts`:** `hydrateAuthContext` maps `twoFactorEnabled: Boolean(rawSession.user.twoFactorEnabled)`; `GET /api/me` returns `user.twoFactorEnabled` and `adminMfaRequired: config.REQUIRE_ADMIN_MFA && roles.includes("admin") && !Boolean(sessionResult.user.twoFactorEnabled)`.
- **`apps/api/src/middleware/require-role.ts`:** Enforces `REQUIRE_ADMIN_MFA` and logs `admin_mfa_required` (`warn`) before throwing `MfaRequiredError`.

### Web UI Contracts (`ui` surface)

Matches the operator-approved mockup `.mockups/screens/two-factor-mfa/index.html`:
- **`apps/web/src/lib/auth-client.ts`:** Add `twoFactorClient()` alongside `emailOTPClient()`.
- **`apps/web/src/lib/auth.ts` & `apps/web/src/contexts/auth-extras-context.tsx`:** Carry `adminMfaRequired: boolean` (read strictly from `=== true`, defaulting `false`).
- **`apps/web/src/components/settings/two-factor-settings.tsx` (+ `.module.css`)** mounted in `apps/web/src/routes/settings/index.tsx`:
  - `<h2>Two-factor authentication</h2>`, semantic CSS tokens only (zero raw colors — enforced by `color-leaks.test.ts`).
  - Reads `GET /api/me/providers` (`hasPassword`); shows password-required notice for OAuth-only users.
  - Setup flow: password confirmation → `authClient.twoFactor.enable({ password })` → client-side `QRCode.toDataURL(totpURI)` `<img width={200} height={200} decoding="async" alt="Authenticator app QR code for your S/NC account" />` + manual Base32 secret with copy button → 6-digit TOTP verify (`authClient.twoFactor.verifyTotp({ code })`) → one-time display of 10 backup codes with copy + `.txt` download + explicit acknowledgment → `router.invalidate()`.
  - Enabled state: "Enabled" status badge (`--color-success*` + text), password-gated **Regenerate backup codes** (`generateBackupCodes`), and password-gated **Disable two-factor authentication** (`disable` → `router.invalidate()`).
- **`apps/web/src/components/auth/login-form.tsx` (+ `two-factor-challenge-form.tsx`):**
  - Inline challenge on `{ twoFactorRedirect: true }`: toggles between 6-digit TOTP (`verifyTotp`) and backup recovery code (`verifyBackupCode`), optional **"Trust this device for 30 days"** checkbox (unchecked by default), "Back to log in" button, and accessible `role="alert"` error/lockout feedback.
  - On success: resumes OIDC authorize URL via `navigateExternal(authorizeUrl)` when present, otherwise `void router.invalidate()`.
- **`apps/web/src/routes/admin.tsx`:** When `authState.adminMfaRequired === true`, renders an accessible notice panel directing the admin to `/settings` to enroll TOTP MFA.

### Recovery, Lockout & Documentation Updates (`docs` surface)

- **`docs/auth.md` & `docs/ops/access-and-vendor-register.md`:**
  - Document `twoFactor` configuration (6-digit/30s TOTP, encrypted secrets & 10 backup codes keyed by `BETTER_AUTH_SECRET`, `skipVerificationOnEnable: false`, `allowPasswordless: false`, 10-minute challenge cookie, 30-day trusted-device cookie, 10-attempt / 15-minute `accountLockout`, `two_factor` table & `users.two_factor_enabled`, `REQUIRE_ADMIN_MFA` env flag & exact scope including dual-role `stakeholder`+`admin` and creator-team bypass boundaries, blocked email-OTP sign-in for MFA-enabled accounts, social OAuth IdP-MFA boundary, and note that enabling/disabling MFA does not revoke other devices' sessions or other devices' trusted-device cookies — use "Sign out of all other devices" in Settings).
  - **Operator Lost-MFA & Admin Lockout Recovery Procedure (Finding #4):** Document the exact transactional `psql` steps to recover an account (including a sole admin under `REQUIRE_ADMIN_MFA=true`) when both authenticator and backup codes are lost: delete the user's `two_factor` row, set `users.two_factor_enabled = false`, delete matching `2fa-%` / `trust-device-%` rows in `verifications`, and clear `sessions` for that user so they re-authenticate and re-enroll cleanly in `/settings`. Document `accountLockout` behavior when hit on an admin account: wait 15 minutes for lazy expiry or clear `failed_verification_count = 0, locked_until = NULL` via SQL, and treat repeated unexpected lockouts as evidence of password compromise requiring immediate password rotation and session revocation.
- **`docs/logging.md`:** Document `mfa_enabled`, `mfa_disabled`, `mfa_verified`, `mfa_failed`, `mfa_backup_codes_regenerated`, `mfa_email_otp_blocked`, `admin_mfa_required`, `totpURI`/`backupCodes` redaction paths, and OIDC/2FA login audit behavior.
- **`.env.example`:** Document `REQUIRE_ADMIN_MFA=false`.

### Decomposition & Implementation Order

No child splits needed — one cohesive vertical slice executed in order inside `implementing`:
1. Schema (`user.schema.ts`) + generated migration (`db:generate` + `db:migrate`) + shared updates (`auth.ts`, `errors.ts`, `logging-constants.ts`).
2. API config (`REQUIRE_ADMIN_MFA`), `two-factor-guard.ts`, Better Auth plugin reordering (`twoFactor` before `oauthProvider`, `securityAuditPlugin` last), `hydrateAuthContext`, `/api/me`, and `requireRole` enforcement (updating existing mocked-plugin auth tests).
3. Web `auth-client.ts`, `TwoFactorSettings` on `/settings`, inline `TwoFactorChallengeForm` in `LoginForm`, and `/admin` MFA notice.
4. Standing docs (`docs/auth.md`, `docs/logging.md`, `docs/ops/access-and-vendor-register.md`, `.env.example`) + full test & check suite.

### Verification Strategy

- **Unit tests (`@snc/shared`, `@snc/api`, `@snc/web`):**
  - Config parsing for `REQUIRE_ADMIN_MFA` (default `false`, explicit `"true"` / `"false"`).
  - `two-factor-guard.ts` tests covering email-OTP block on `/sign-in/email-otp` and `/email-otp/verify-email` when `twoFactorEnabled === true` (403 `MFA_EMAIL_OTP_DISABLED` + `mfa_email_otp_blocked` audit log, no email/OTP logged) and pass-through when `false` or unknown user.
  - `securityAuditPlugin` tests covering plugin ordering (`twoFactor` before `oauthProvider`, `securityAuditPlugin` last), `mfa_enabled`, `mfa_verified` (TOTP & backup code), `mfa_failed`, `mfa_backup_codes_regenerated`, `mfa_disabled`, suppression of premature `auth_login_succeeded` on `twoFactorRedirect: true`, accurate `auth_login_succeeded` when OIDC returns a 302 with `newSession`, `/verify-email` auto-sign-in session stripping for MFA-enabled users, and Pino redaction for `totpURI` & `backupCodes`.
  - `requireRole` unit tests covering `REQUIRE_ADMIN_MFA=false`, `REQUIRE_ADMIN_MFA=true` + admin without MFA (`403 MFA_REQUIRED` + `admin_mfa_required`), `REQUIRE_ADMIN_MFA=true` + admin with MFA (pass), and `REQUIRE_ADMIN_MFA=true` + stakeholder (and dual-role stakeholder+admin) on shared `requireRole("stakeholder", "admin")` routes.
  - Web UI unit tests covering `TwoFactorSettings` (all 5 states), `LoginForm` inline TOTP & backup-code challenge + trustDevice + OIDC continuation preservation, and `/admin` MFA-required notice.
- **Live-Postgres integration tests (`apps/api/tests/integration/auth-two-factor.test.ts` via `bun run --filter @snc/api test:integration`):**
  - Full real Better Auth 1.7.30 + Drizzle/Postgres lifecycle: credential signup → `enableTwoFactor` (`verified: false`, `users.twoFactorEnabled: false`) → wrong TOTP rejected → valid TOTP confirms enrollment (`users.twoFactorEnabled: true`, `mfa_enabled`) → credential sign-in returns `twoFactorRedirect: true` without session cookie → **OIDC `oauth_query` bypass regression test (Finding #1):** MFA-enabled user signing in to `/api/auth/sign-in/email` with a real signed `oauth_query` receives `{ twoFactorRedirect: true }`, no `Location` header, no authorization code, and no session cookie → **Email-OTP bypass regression test (Finding #2):** MFA-enabled user attempting `POST /api/auth/sign-in/email-otp` is refused with `403 MFA_EMAIL_OTP_DISABLED` and receives no session cookie → wrong TOTP fails (`mfa_failed`) → valid TOTP establishes session (`mfa_verified`) → backup code consumes single-use code & rejects replay → `generateBackupCodes` rotates codes (`mfa_backup_codes_regenerated`) → `disableTwoFactor` refuses wrong password and succeeds with valid password (`mfa_disabled`, deletes `two_factor` row).
  - Admin MFA integration tests: with `REQUIRE_ADMIN_MFA=true`, real admin session without MFA receives `403 MFA_REQUIRED` on `/api/admin/users`, enrolls TOTP, and then receives `200`; non-admin receives `403 FORBIDDEN`; unauthenticated receives `401`.
- **Checks:** `nextup check` (`tests`, `platform-lint`, `migrations`, `integration`, `doc-links`) + `bun run --filter @snc/web build` + `bun run --filter @snc/api build`.
