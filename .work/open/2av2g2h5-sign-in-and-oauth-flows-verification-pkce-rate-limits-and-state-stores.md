---
id: "2av2g2h5-sign-in-and-oauth-flows-verification-pkce-rate-limits-and-state-stores"
title: "Sign-in and OAuth flows: verification, PKCE, rate limits and state stores"
created: "2026-12-01T07:41:33Z"
updated: "2026-12-15T21:59:18Z"
workflow: "dev"
tags: ["security", "design-review"]
stage: "designing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "feature"
domain: ["identity"]
surfaces: ["api", "code", "docs"]
---
## Intent

Settings on the sign-in and OAuth-connect flows that are looser than they need to be. Some are deliberate trade-offs recorded in `docs/auth.md` (PKCE is off because the only OIDC client is confidential), so each needs a decision, not just a patch.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/auth/auth.ts:132`: `requireEmailVerification: false`; only the join flow checks verification (`apps/api/src/services/join.ts:115`).
- `apps/api/src/auth/auth.ts:156`: `requirePKCE: false`.
- Twitch and YouTube OAuth start endpoints have no rate limit; Mastodon start falls only under the general 60/min auth limiter (`apps/api/src/app.ts:101-119`).
- `apps/api/src/services/streaming-connect.ts:33`, `apps/api/src/services/mastodon-auth.ts:49`: both OAuth state stores are unbounded in size.
- `apps/api/src/lib/request-helpers.ts:4-7`, `apps/api/src/middleware/rate-limit.ts:74`: the limiter keys on the first `X-Forwarded-For` value, then `X-Real-IP`, then the literal `"unknown"`. A client that reaches the API port directly chooses its own bucket, and requests with neither header share one. There is no global limiter: uploads, chat REST and invites are unlimited.
- Related, filed separately and now a sibling: the in-memory auth rate limiter is per process.

## Acceptance

- A1. Every finding listed is re-checked against live code and explicitly resolved in `## Design`:
  - Both OAuth state stores (`apps/api/src/services/streaming-connect.ts` and `apps/api/src/services/mastodon-auth.ts`) are bounded in size (max entries + expiry pruning, rejecting/evicting safely without unbounded memory growth).
  - Twitch and YouTube OAuth start endpoints have explicit rate limits (matching Mastodon/auth protection), and any remaining unthrottled auth/abuse endpoints evaluated in `## Design` are either rate-limited or explicitly justified.
  - `requireEmailVerification`, `requirePKCE`, and `getClientIp` / `X-Forwarded-For` proxy-trust keying are each explicitly decided against live deployment topology (`docs/auth.md` / Caddy) — either hardened with tests or explicitly retained/documented with exact rationale and revisit triggers.
- A2. Every repaired finding carries unit tests that fail against the unrepaired code (state-store bounds + expiry, OAuth start rate limiting, and any `getClientIp`/auth changes), and `docs/auth.md` matches the settled decisions with zero doc-link drift.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
