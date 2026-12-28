---
id: "npw6hzvb-uat-release-0-5-0-on-demo-and-ship-v0-5-0-to-production"
title: "UAT release/0.5.0 on Demo and ship v0.5.0 to Production"
created: "2026-12-19T20:38:02Z"
updated: "2026-12-28T03:53:01Z"
workflow: "operator"
stage: "waiting"
kind: "task"
hold: "Operator placed 0.5.0 release on hold while triaging and executing high-impact / low-hanging controls from the unified compliance & security catalogue."
---
## What

Run UAT against the frozen `release/0.5.0` candidate (superseding `release/0.4.1` and rolling all security hardening, January soft-launch features, Studio intake, Bandsintown sync, List-Unsubscribe, Photo Studio, and Tier B S/NC TV stabilization into `0.5.0`), then tag and deploy `v0.5.0` to Production.

### 1. Pre-deploy secrets & host checklist (Forgejo + Production host)

Confirm required and optional secrets are populated in Forgejo (`PROD_<KEY>` or shared `<KEY>` fallback, since Forgejo 17.0.3 has no Deployment Environments) before dispatching:

- **Deploy & SSH plumbing (Prod):**
  - `PROD_SSH_HOST`, `PROD_SSH_USER`, `PROD_SSH_PRIVATE_KEY` (dedicated deploy keypair authorized in Prod `~/.ssh/authorized_keys`), and `PROD_APP_DIR` (if not `/opt/snc`).
  - Prod host git remote / `~/.ssh/config` can `git fetch origin` over SSH from the standalone `sncollective/snc-platform` repo (avoiding LAN→WAN HTTPS `:443` hairpinning if on the same network).
- **Required secrets (API refuses to start in `production` without them):**
  - `PROD_BETTER_AUTH_SECRET` — verify Prod `.env` / Forgejo secret has a real `openssl rand -base64 32` value (not the `GENERATE_WITH_...` placeholder).
  - `TUSD_HOOK_SECRET` / `PROD_TUSD_HOOK_SECRET` (min 32 chars; also append `?secret=<value>` to tusd's `-hooks-http` URL per `deploy/snc-tusd.service.example`) — API refuses all tusd hooks in production when unset.
  - `SRS_CALLBACK_SECRET` / `PROD_SRS_CALLBACK_SECRET` (min 32 chars; must match Prod SRS callback URLs) — API refuses to start outside `development` when unset.
  - `PLAYOUT_CALLBACK_SECRET` / `PROD_PLAYOUT_CALLBACK_SECRET` (min 32 chars) — required in `production`.
  - `GARAGE_ADMIN_TOKEN` / `PROD_GARAGE_ADMIN_TOKEN` — required in `production`.
  - `SIMULCAST_ENCRYPTION_KEY` / `PROD_SIMULCAST_ENCRYPTION_KEY` (exactly 32 bytes: 64 hex chars, e.g. `openssl rand -hex 32`, or canonical base64/base64url) — required in `production`.
  - `IMGPROXY_KEY` + `IMGPROXY_SALT` (`PROD_*`) — required in `production` whenever `IMGPROXY_URL` is set.
- **Optional (feature-specific):**
  - `BANDSINTOWN_APP_ID` (platform fallback key) and `BANDSINTOWN_ENCRYPTION_KEY` (32 bytes; falls back to key derived from `SIMULCAST_ENCRYPTION_KEY`).
  - `STUDIO_INQUIRY_EMAIL` (stakeholder recipient for `/studio/inquire`; defaults to `EMAIL_FROM`).
  - Soft-launch feature flags (`PROD_FEATURE_*` default `false` in `deploy-prod.yml`; opt in explicitly as needed).
  - Note: Better Auth 1.7 (`0040_jazzy_zarek.sql`) migrates to `@better-auth/oauth-provider` — Seafile OAuth users will re-authenticate once after deploy.
- **Production host checks (lessons learned on Demo):**
  - **Systemd `EnvironmentFile=` alignment & stale per-app `.env` cleanup:** check `systemctl cat snc-api` and `systemctl cat snc-web` on Prod and confirm both load the monorepo root `/opt/snc/.env` (chmod `600`, which `Deploy Production`, `db:migrate`, and `db:encrypt-simulcast-keys` update/read) rather than stale `/opt/snc/apps/api/.env` or `/opt/snc/apps/web/.env.local`. Preserve any unique keys (`API_INTERNAL_URL`, `VITE_API_URL`, etc.) into `/opt/snc/.env`, move/remove the stale per-app `.env*` files so `src/env.ts` cannot silently load old `STORAGE_TYPE=local` values ahead of `../../.env`, confirm `snc-web.service` sets `Environment=PORT=3001 NITRO_PORT=3001`, and run `sudo systemctl daemon-reload`.
  - **S3 / Garage reachability without LAN hairpinning:** verify `S3_ENDPOINT` is directly reachable from the Prod host (e.g. internal `http://<garage-lan-ip>:3900`, or split-DNS `/etc/hosts` if using `https://storage.s-nc.org`) so media streaming and uploads don't hang on router NAT loopback.
  - **Memory headroom for `vite build`:** verify Prod has **≥ 4 GiB RAM** (or ≥ 2 GiB RAM + ≥ 2 GiB swap) before dispatching `Deploy Production`, since `@snc/web` `vite build` + Nitro peaks around ~2.6 GiB RSS (unless deploy workflows are first switched to ship CI-built `.output` artifacts).
  - **Forgejo runner hygiene:** verify `capacity:` in `forgejo-runner`'s `config.yaml` (e.g. `1` or `2` on a shared Forgejo+runner host) so concurrent builds don't starve the Forgejo web UI.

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

- Production host pre-deploy checks (systemd `EnvironmentFile=/opt/snc/.env`, `PROD_*` secrets including non-placeholder `BETTER_AUTH_SECRET`, and ≥ 4 GiB RAM / swap for build) are verified.
- `release/0.5.0` has passed UAT on Demo (including Studio intake + site-wide copy sign-offs).
- `CHANGELOG.md` is cut for `0.5.0`, tag `v0.5.0` is pushed, and `Deploy Production` has succeeded on `v0.5.0`.
- `db:encrypt-simulcast-keys -- --apply` and `--check` (exit 0) have completed on production.
- `release/0.5.0` branch is cleaned up.
