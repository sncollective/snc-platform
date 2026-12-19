---
id: "npw6hzvb-uat-release-0-5-0-on-demo-and-ship-v0-5-0-to-production"
title: "UAT release/0.5.0 on Demo and ship v0.5.0 to Production"
created: "2026-12-19T20:38:02Z"
updated: "2026-12-19T20:38:02Z"
workflow: "operator"
stage: "waiting"
kind: "task"
---
## What

Run UAT against the frozen `release/0.5.0` candidate (superseding `release/0.4.1` and rolling all security hardening, January soft-launch features, Studio intake, Bandsintown sync, List-Unsubscribe, Photo Studio, and Tier B S/NC TV stabilization into `0.5.0`), then tag and deploy `v0.5.0` to Production.

### 1. Pre-deploy secrets checklist (Forgejo repository secrets)

Confirm required and optional secrets are populated in Forgejo before dispatching:

- **Required:**
  - `TUSD_HOOK_SECRET` (min 32 chars; also append `?secret=<value>` to tusd's `-hooks-http` URL per `deploy/snc-tusd.service.example`) — API refuses all tusd hooks in production when unset.
  - `SRS_CALLBACK_SECRET` (min 32 chars; must match SRS callback URLs) — API refuses to start outside `development` when unset.
  - `SIMULCAST_ENCRYPTION_KEY` (exactly 32 bytes: 64 hex chars, e.g. `openssl rand -hex 32`, or canonical base64/base64url) — API refuses to start in `production` when unset.
- **Optional (feature-specific):**
  - `BANDSINTOWN_APP_ID` (platform fallback key) and `BANDSINTOWN_ENCRYPTION_KEY` (32 bytes; falls back to key derived from `SIMULCAST_ENCRYPTION_KEY`).
  - `STUDIO_INQUIRY_EMAIL` (stakeholder recipient for `/studio/inquire`; defaults to `EMAIL_FROM`).
  - Note: Better Auth 1.7 (`0040_jazzy_zarek.sql`) migrates to `@better-auth/oauth-provider` — Seafile OAuth users will re-authenticate once after deploy.

### 2. Deploy `release/0.5.0` to Demo for UAT

1. In Forgejo: **Actions → Deploy Demo → Run workflow → Branch: `release/0.5.0`**.
   - CI tests `release/0.5.0`, checks out that exact SHA (`github.sha`) on Demo, runs `db:migrate` (through `0041_dapper_vulture.sql`), restarts `snc-api` / `snc-web`, and runs `seed:demo` + `seed:demo --check`.
2. Any copy-pass updates or UAT fixes commit onto `release/0.5.0`, cherry-pick back to `main`, push both, and re-run **Deploy Demo** on `release/0.5.0`.

### 3. High-signal UAT paths (`0.5.0` Soft Launch + S/NC TV)

- **S/NC Studio intake (`/studio` → `/studio/inquire` & `/studio/inquiries`):** verify preamble, validation, submission, confirmation + stakeholder email delivery, and triage inbox.
- **Creator Press Kit & Shows (`/creators/:handle`, `/creators/:handle/press`, `/creators/:handle/manage/calendar`):** verify `"Press Kit"` discovery link when enabled, PDF downloads, and Bandsintown show sync.
- **Fan capture & Unsubscribe (`/join/:handle`, `/unsubscribe`, `/settings/notifications`):** verify anonymous OTP join, returning-follower already-following state, one-tap consent copy, email-verification resend notice, RFC 8058 `List-Unsubscribe` headers, and zero-login `/unsubscribe`.
- **S/NC TV & Creator Streaming (`/live`, `/admin/playout`, `/creators/:handle/manage/streaming`):** verify honest 3-state `/live` playback (no reload flashes), opt-in broadcast carry selector + live lock/force-clear in `/admin/playout`, `"Live Now"` banner on creator profile, and separated Server + `creator-<id>?key=...` OBS stream key UI.
- **Creator Manage & Photo Studio (`/creators/:handle/manage/photos`):** verify Photo Studio, Press page editor, and hidden unused `Programming` tab.
- **Security & error handling:** verify SSR 403/404 status pages, anonymous creator profile zero 401/503 noise, and malformed JSON returning `400 VALIDATION_ERROR`.

### 4. Ship `v0.5.0` to Production

1. Complete pre-prod copy sign-offs (Studio intake + site-wide public copy pass) and land them on `release/0.5.0` (cherry-picked to `main`).
2. On `release/0.5.0`, roll `## Unreleased` in `CHANGELOG.md` into `## 0.5.0` (cherry-pick that changelog commit to `main`).
3. Tag the final `release/0.5.0` commit:
   ```sh
   git tag -a v0.5.0 release/0.5.0 -m "Release 0.5.0 — January Soft Launch & S/NC TV Stabilization"
   git push origin release/0.5.0 main v0.5.0
   ```
4. In Forgejo: **Actions → Deploy Production → Run workflow → Tag: `v0.5.0`**.
5. Immediately after `Deploy Production` passes health check, run the simulcast key backfill on the production host (with the same `SIMULCAST_ENCRYPTION_KEY` as the running API):
   ```sh
   bun run --filter @snc/api db:encrypt-simulcast-keys -- --apply
   bun run --filter @snc/api db:encrypt-simulcast-keys -- --check
   ```
6. Delete the short-lived `release/0.5.0` branch once `v0.5.0` is live (`git push origin --delete release/0.5.0 && git branch -d release/0.5.0`). Deploying with `TUSD_HOOK_SECRET` set also closes the open tusd hook proxy task.

## Done when

- `release/0.5.0` has passed UAT on Demo (including Studio intake + site-wide copy sign-offs).
- `CHANGELOG.md` is cut for `0.5.0`, tag `v0.5.0` is pushed, and `Deploy Production` has succeeded on `v0.5.0`.
- `db:encrypt-simulcast-keys -- --apply` and `--check` (exit 0) have completed on production.
- `release/0.5.0` branch is cleaned up.
