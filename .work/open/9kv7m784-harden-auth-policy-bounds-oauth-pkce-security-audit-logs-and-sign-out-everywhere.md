---
id: "9kv7m784-harden-auth-policy-bounds-oauth-pkce-security-audit-logs-and-sign-out-everywhere"
title: "Harden auth policy bounds, OAuth PKCE, security audit logs, and sign-out-everywhere"
created: "2026-12-28T05:33:41Z"
updated: "2026-12-28T05:33:41Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["api","ui","docs"]
stage: "implementing"
release: "0.5.0"
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
kind: "story"
domain: ["identity"]
---
## Intent

Close auth, session, OAuth PKCE, and security-audit logging quick-win gaps (`CTL-AUTH-04`, `CTL-AUTH-05`, `CTL-AUTH-06`, `CTL-AUTH-07`, `CTL-LOG-02`).

## Acceptance

- A1. Explicitly configure password length bounds (`minPasswordLength`, `maxPasswordLength`) and session lifetime/rotation (`session.expiresIn`, `session.updateAge`) in `apps/api/src/auth/auth.ts` instead of relying on implicit library defaults, and document the chosen values in `docs/auth.md`.
- A2. Add structured Pino security audit events (`auth_login_succeeded`, `auth_login_failed`, `password_changed`, `sessions_revoked`) via Better Auth hooks/middleware (preserving PII/secret redaction) and document them in `docs/logging.md`.
- A3. Add PKCE (`code_challenge` / `code_verifier` with `S256`) to the custom OAuth flows in `apps/api/src/lib/oauth-state-store.ts`, `apps/api/src/services/mastodon-auth.ts`, and `apps/api/src/services/streaming-connect.ts` (with unit tests verifying verifier storage, challenge transmission, and token-exchange verification).
- A4. Add a **"Sign out of all other devices"** action in `apps/web/src/routes/settings/index.tsx` backed by Better Auth's `revokeOtherSessions` endpoint, with unit tests and clear user feedback.
