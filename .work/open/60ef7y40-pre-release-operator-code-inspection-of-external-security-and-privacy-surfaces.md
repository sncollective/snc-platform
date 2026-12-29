---
id: "60ef7y40-pre-release-operator-code-inspection-of-external-security-and-privacy-surfaces"
title: "Pre-release operator code inspection of external security and privacy surfaces"
created: "2026-12-29T17:30:07Z"
updated: "2026-12-29T17:30:07Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Walk S/NC's standing architecture maps and high-impact security and privacy code before releasing `0.5.0` (and again before any major milestone that expands the external surface). Use the two standing maps as your index:

- `docs/architecture.md` (trust boundaries, 7 security invariants, PII data-flow map)
- `docs/external-surface-map.md` (Caddy edge rules, all 58 mounted API routers, rate limits, private control planes, pre-release checklist)

### Guided inspection order

1. **Public edge, headers, IP canonicalization, and log scrubbing**
   - `deploy/Caddyfile.prod.example` — verify `s-nc.org`, `s-nc.tv`, and `storage.s-nc.org` blocks; confirm `/api/tusd/*` hard `404`, `storage.s-nc.org` read-only `405` + CORS allowlist, `X-Forwarded-For` / `X-Real-IP` overwrite on `/api/*`, `minimal_launch_api_gates` snippet, and access-log redaction of `Cookie`, `Authorization`, `Set-Cookie`, `Location`, and `X-Amz-*` query params.
   - `apps/web/src/lib/csp.ts` and `apps/api/src/middleware/cors.ts` — verify production nonce CSP origins and API CORS allowlist.

2. **API route mounting, launch-mode fail-closed gates, and rate limits**
   - `apps/api/src/app.ts` — verify `LAUNCH_MODE=minimal` unmounts (`/api/uploads`, `/api/tusd`, `/api/chat`), `FEATURE_*` flags, non-production-only `/api/test-control` + `/api/openapi.json` + `/api/docs`, and mount-order invariants (`mastodonAuthRoutes` before `authRoutes`, `contentFeedRoutes` before `contentRoutes`, `bandsintownRoutes` before `creatorEventRoutes`, `adminFounderRoutes` before `adminRoutes`).
   - `apps/api/src/middleware/rate-limit.ts` and `apps/api/src/config.ts` — verify production boot fails closed on missing secrets, `AUTH_RATE_LIMIT_PROFILE=e2e`, `TEST_CONTROL_PROFILE=e2e`, or misconfigured `MEDIA_ORIGIN_URL`.

3. **Authentication, TOTP MFA, sessions, and admin role guards**
   - `apps/api/src/auth/auth.ts` — password length bounds (8–128), 7-day session lifetime, Better Auth `twoFactor` TOTP/backup codes, `/token` disabled, OAuth/OIDC redirect & PKCE settings.
   - `apps/api/src/auth/two-factor-guard.ts` and `apps/api/src/auth/hibp-password-guard.ts` — verify email-OTP / verification-link MFA bypass prevention and optional HIBP k-anonymity screening.
   - `apps/api/src/middleware/require-role.ts` — verify `REQUIRE_ADMIN_MFA=true` enforcement on admin-only routes.

4. **Public unauthenticated intake, signed tokens, and webhooks**
   - `apps/api/src/routes/mailing-list.routes.ts` (double opt-in, rate limits, no mutating GET), `apps/api/src/routes/studio.routes.ts` (public inquiry rate limit + stakeholder/admin triage split), and `apps/api/src/routes/email-unsubscribe.routes.ts` (signed token, `no-store`, POST-only opt-out).
   - `apps/api/src/routes/webhook.routes.ts` (raw-body Stripe signature verification + transactional dedupe) and `apps/api/src/routes/streaming.routes.ts` / `playout-channels.routes.ts` (SRS and Liquidsoap machine-secret checks).

5. **Privacy rights (DSAR export, permanent erasure, consent log, retention purges)**
   - `apps/api/src/routes/me.routes.ts` and `apps/api/src/services/account-privacy.ts` — verify export excludes all secrets/passwords/tokens, deletion enforces password or 10-minute fresh-session re-auth, drains queued PII jobs, anonymizes `founder_contributions`, writes only pseudonymous HMAC privacy-request logs, and clears the session cookie.
   - `apps/api/src/jobs/privacy-maintenance.ts` and `packages/shared/src/consent.ts` — verify daily 04:00 retention purges and versioned consent-text registry.

6. **Uploads, ClamAV scanning, and isolated media-origin redirects**
   - `apps/api/src/routes/tusd-hooks.routes.ts` (constant-time `TUSD_HOOK_SECRET`, uploader auth + ownership + MIME/size/key checks, transient `503` vs infected `400`).
   - `apps/api/src/services/upload-completion.ts`, `apps/api/src/lib/clamav.ts`, and `apps/api/src/services/malware-scan.ts` — verify exact MIME allowlist + strict UTF-8 WebVTT check, TOCTOU-free inline scan, and 25 MiB cap.
   - `apps/api/src/storage/media-origin.ts` and `apps/api/src/lib/file-utils.ts` — verify SigV4 presigned GET redirects with signed `ResponseContentType` and sanitized inline `ResponseContentDisposition`.

7. **DMCA §512 safe harbor and admin surfaces**
   - `apps/api/src/routes/legal.routes.ts` and `apps/api/src/routes/admin-dmca.routes.ts` — verify public `/api/legal/dmca` pending vs configured agent state, takedown/counter-notice/10–14 business day put-back clock, repeat-infringer strikes, and admin-only guards.
   - `apps/web/src/routes/terms.tsx`, `privacy.tsx`, `accessibility.tsx`, and `dmca.tsx` — skim public policy/notice copy against actual behavior.

## Done when

- All seven areas above have been inspected against `docs/architecture.md` and `docs/external-surface-map.md`.
- Any questions, copy tweaks, or security/privacy findings discovered during inspection are recorded as follow-up work items or resolved before release.
- The 8-point pre-release inspection checklist at the bottom of `docs/external-surface-map.md` is reviewed for the target release.
