---
id: "n4wd9t1x-harden-production-runtime-guards-web-ssr-csp-minimal-launch-api-and-proxy-gating-and-log-redaction"
title: "Harden production runtime guards, Web SSR CSP, minimal-launch API and proxy gating, and log redaction"
created: "2026-12-26T13:40:29Z"
updated: "2026-12-26T16:26:32Z"
tags: ["security"]
surfaces: ["api","ui","code","docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["ops","identity"]
---
## Intent

Eliminate production misconfiguration hazards, tighten minimal-launch API exposure, add a safe Web SSR Content-Security-Policy, and close log redaction gaps surfaced in the pre-0.5.0 security review.

## Acceptance

- A1. Explicitly set `Environment=NODE_ENV=production` in `deploy/snc-api.service.example` and `deploy/snc-web.service.example`.
- A2. In `apps/api/src/config.ts`, when `NODE_ENV === "production"`: (a) refuse `TEST_CONTROL_PROFILE=e2e`, (b) refuse localhost/127.0.0.1 `CORS_ORIGIN` or `BETTER_AUTH_URL` values, and (c) support an optional `LAUNCH_MODE` (`"full" | "minimal"`, default `"full"`) config var.
- A3. When `LAUNCH_MODE === "minimal"` on `@snc/api`, block unused full-platform routes (`/api/uploads/*`, `/api/chat/*`, `/api/tusd/*`) with 404 while preserving every route required by minimal launch and direct links (`/health`, `/api/health`, `/api/me`, `/api/auth/*` for admin sign-in & `/join/:handle` OTP, `/api/mailing-list/*`, `/api/studio/*`, `/api/creators/*` for direct press/join links, `/api/admin/*`, `/api/config/*`, `/api/unsubscribe`, `/api/notify-when-live`). Document minimal-launch Caddy blocks and `IMGPROXY_ALLOWED_SOURCES=s3://<bucket>/` in `deploy/Caddyfile.prod.example` and `.env.example`.
- A4. Add a `Content-Security-Policy` header for `@snc/web` HTML responses (configured in `deploy/Caddyfile.prod.example` and/or Nitro response headers) that restricts `default-src`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, and allows only first-party scripts/styles/fonts/media/images (including TanStack Start's required hydration script compatibility without breaking SSR or E2E, plus configured media/imgproxy/Stripe origins). Verify existing web unit tests and SSR rendering remain green.
- A5. Expand Pino redaction in `apps/api/src/logging/logger.ts` to redact `password`, `secret`, `req.query.secret`, `accessToken`, `refreshToken`, `*.password`, `*.secret`, `*.accessToken`, `*.refreshToken`, and add a matching `redact` configuration to `apps/web/src/lib/logger.ts`.
- A6. Unit tests cover `parseConfig` production guards (`TEST_CONTROL_PROFILE=e2e`, localhost `CORS_ORIGIN`/`BETTER_AUTH_URL`, `LAUNCH_MODE`), `LAUNCH_MODE=minimal` route gating in `app.ts`, and Pino log redaction on both API and Web loggers.

## Boundaries

- Default `LAUNCH_MODE` stays `"full"` so Demo, dev, and existing E2E suites remain unaffected unless `LAUNCH_MODE=minimal` is set.
- Do not break TanStack Start SSR hydration or Vite dev HMR with an overly strict CSP.
