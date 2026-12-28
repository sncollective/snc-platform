---
id: "7dt77kbh-filter-caddy-access-log-secrets-pin-demo-workflow-images-and-add-opt-in-hibp-breached-password-check"
title: "Filter Caddy access-log secrets, pin demo workflow images, and add opt-in HIBP breached-password check"
created: "2026-12-28T20:32:22Z"
updated: "2026-12-28T20:56:25Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["api","docs"]
stage: "done"
parent: "m82kqq72-wave-2-gate-d-separate-log-sink-shared-rate-limiter-proxmox-cis-baseline-and-dpia-triggers"
kind: "story"
domain: ["ops","identity"]
---
## Intent

Harden edge logging and credential intake: strip session cookies, authorization headers, and signed query tokens from Caddy JSON access logs (`deploy/Caddyfile.prod.example`), pin mutable container image tags in `.forgejo/workflows/deploy-demo.yml`, and implement an opt-in HIBP k-anonymity breached-password check (`HIBP_PASSWORD_CHECK_ENABLED`, default `false`, `CTL-AUTH-04` L2) on signup, password change, and password reset.

## Acceptance

- A1. Update `deploy/Caddyfile.prod.example` `(access_log)` snippet to use Caddy's `format filter { wrap json; ... }` encoder to delete `Cookie`, `Authorization`, and `X-Api-Key` request headers and redact sensitive query parameters (`token`, `secret`, `code`), verified with `caddy adapt`.
- A2. Pin mutable `node:24` (`node:24.24`) and `alpine:latest` (`alpine:3.25`) container tags in `.forgejo/workflows/deploy-demo.yml` to match `deploy-prod.yml`.
- A3. Add `HIBP_PASSWORD_CHECK_ENABLED` env flag (default `false`, documented in `.env.example` and `docs/auth.md`) and `apps/api/src/lib/hibp.ts` implementing k-anonymity SHA-1 5-char prefix lookup against `https://api.pwnedpasswords.com/range/<prefix>` with `Add-Padding: true`, identifying `User-Agent`, 3-second timeout, zero password/full-hash logging, and graceful fail-open (`hibp_check_unavailable` warn log on timeout/network/5xx). Wire into Better Auth `hooks.before` (as a clean plugin/guard) on `/sign-up/email`, `/change-password`, and `/email-otp/reset-password` rejecting compromised passwords with HTTP 400 `PASSWORD_COMPROMISED`.
- A4. Hermetic unit tests (injected `fetch`, zero live network calls) cover breached-password refusal, clean-password allow, disabled flag skip, timeout/5xx fail-open, and zero secret logging; `tests`, `platform-lint`, and `doc-links` pass.
