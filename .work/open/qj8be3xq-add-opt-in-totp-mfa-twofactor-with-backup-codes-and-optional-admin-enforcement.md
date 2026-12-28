---
id: "qj8be3xq-add-opt-in-totp-mfa-twofactor-with-backup-codes-and-optional-admin-enforcement"
title: "Add opt-in TOTP MFA (twoFactor) with backup codes and optional admin enforcement"
created: "2026-12-28T05:34:13Z"
updated: "2026-12-28T05:34:19Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","ui","schema","docs"]
stage: "designing"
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
