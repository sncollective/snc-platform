---
id: "yr2tfyee-harden-fetchapiserver-ssrf-boundary-gate-and-fix-mastodon-oauth-and-align-email-otp-ttl-and-hashing"
title: "Harden fetchApiServer SSRF boundary, gate and fix Mastodon OAuth, and align Email OTP TTL and hashing"
created: "2026-12-26T13:40:18Z"
updated: "2026-12-26T14:34:10Z"
tags: ["security","bug"]
surfaces: ["api","ui"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["identity"]
---
## Intent

Close three high-impact authentication and SSRF vulnerabilities identified during the pre-0.5.0 security review:
1. `fetchApiServer` (`apps/web/src/lib/api-server.ts`) is an unvalidated public TanStack Start server function (`/_serverFn/*`) vulnerable to arbitrary SSRF (via `@attacker.com/...` userinfo injection carrying the caller's cookies) and internal-endpoint proxy bypass.
2. Mastodon custom OAuth (`/api/auth/mastodon/*`) is unconditionally mounted even when `VITE_SOCIAL_MASTODON` is off, allows account takeover by matching caller-supplied `username@instanceDomain` against unverified `users.email`, issues an unsigned `better-auth.session_token` without `__Secure-`, and validates `instanceDomain` syntactically without DNS resolution or redirect/timeout guards.
3. Email OTP (`apps/api/src/auth/auth.ts`) promises "10 minutes" in email copy while inheriting Better Auth's 5-minute default (`300s`) and plaintext `storeOTP: "plain"`.

## Acceptance

- A1. `fetchApiServer` strictly validates `endpoint` before calling `fetch`: it must start with `/api/` (single leading slash, never `//`, no `@`, no scheme, no backslash, no `..` traversal segments, no `/api/tusd/` or `/api/streaming/callbacks/` or `/api/test-control/`), and constructs the request URL safely via `new URL(endpoint, baseUrl)` verifying `resolved.origin === new URL(baseUrl).origin` and `resolved.pathname.startsWith("/api/")`. Invalid inputs reject with a typed 400 error without making an outbound request.
- A2. Mastodon OAuth routes (`/api/auth/mastodon/*`) are gated behind an explicit `FEATURE_SOCIAL_MASTODON` config flag defaulting to `false` (returning 404 when disabled).
- A3. In `apps/api/src/services/mastodon-auth.ts` and `apps/api/src/routes/mastodon-auth.routes.ts`, fix the underlying vulnerabilities so Mastodon OAuth is safe when enabled: (a) never auto-link or log into an existing `users.email` account based on an unverified synthesized Mastodon `username@instanceDomain` — only match an existing Mastodon `accounts` row (`providerId = "mastodon"`, `accountId = ...`) or create a new user with a non-colliding placeholder email if needed; (b) enforce DNS resolution public-IP verification (reusing `dns.lookup` private/loopback/link-local/CGNAT rejection), `redirect: "error"`, and an explicit fetch timeout on outbound Mastodon fetches; (c) issue session cookies via Better Auth's signed cookie format (or `__Secure-` prefix when HTTPS and signed with `BETTER_AUTH_SECRET`, matching Better Auth's own cookie verification).
- A4. In `apps/api/src/auth/auth.ts`, configure `emailOTP({ expiresIn: 600, storeOTP: "hashed", ... })` so OTP lifetime matches the 10-minute email copy and OTPs are stored hashed in `verifications`.
- A5. Unit tests cover: `fetchApiServer` rejecting `@attacker.com/x`, `//attacker.com/x`, `http://evil/x`, `/../health`, `/api/tusd/hooks`, and accepting valid `/api/...` paths; Mastodon route disabled by default (404), non-takeover when an existing email matches `username@instanceDomain`, private-IP DNS rejection, and OTP config assertions.

## Boundaries

- Do not alter non-Mastodon OAuth providers (Google, Apple, Twitch) or Seafile OIDC.
- Keep `docs/auth.md` in sync if flag names or Mastodon/OTP behavior are documented there.
