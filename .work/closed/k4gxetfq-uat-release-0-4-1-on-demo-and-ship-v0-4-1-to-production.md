---
id: "k4gxetfq-uat-release-0-4-1-on-demo-and-ship-v0-4-1-to-production"
title: "UAT release/0.4.1 on Demo and ship v0.4.1 to Production"
created: "2026-12-16T15:47:03Z"
updated: "2026-12-19T20:37:16Z"
workflow: "operator"
stage: "withdrawn"
kind: "task"
---
## What

Run UAT against the frozen `release/0.4.1` candidate (cut at `54f4b4c8`, containing Waves 1–7 including 17/18 *Security hardening* items and the exact-SHA Forgejo deploy fix), then tag and deploy `v0.4.1` to Production.

### 1. Pre-deploy secrets checklist (Forgejo repository secrets)

Confirm all three production/demo secrets are populated in Forgejo before dispatching:

- `TUSD_HOOK_SECRET` (min 32 chars; also append `?secret=<value>` to tusd's `-hooks-http` URL per `deploy/snc-tusd.service.example`) — API refuses all tusd hooks in production when unset.
- `SRS_CALLBACK_SECRET` (min 32 chars; must match SRS callback URLs) — API refuses to start outside `development` when unset.
- `SIMULCAST_ENCRYPTION_KEY` (exactly 32 bytes: 64 hex chars, e.g. `openssl rand -hex 32`, or canonical base64/base64url) — API refuses to start in `production` when unset.

### 2. Deploy `release/0.4.1` to Demo for UAT

1. In Forgejo: **Actions → Deploy Demo → Run workflow → Branch: `release/0.4.1`**.
   - CI tests `release/0.4.1`, checks out that exact SHA (`github.sha`) on Demo, runs `db:migrate` (including `0036_spicy_piledriver.sql`), restarts `snc-api` / `snc-web`, and runs `seed:demo` + `seed:demo --check`.
2. *(Optional if `main` has moved far ahead before you begin UAT)*: you may advance the single candidate branch forward (`git branch -f release/0.4.1 main && git push --force-with-lease origin release/0.4.1`) before deploying Demo. Never keep more than one `release/*` branch active.

### 3. High-signal UAT paths (Waves 1–7)

- **Creator Streaming manage page:** create a stream key and verify the one-time banner keeps Server (`rtmp://stream.s-nc.tv/live`) separate from the masked OBS Stream Key (`Reveal` / `Copy OBS Stream Key`), and verify simulcast destinations list/create/edit cleanly.
- **Creator Manage nav & Projects:** as a creator owner/editor with no org `stakeholder` role, create/view creator projects and verify Streaming + Programming nav visibility.
- **Calendar Timeline view:** toggle task checkboxes on/off and delete an event in timeline view; confirm live updates without a page refresh.
- **`/creators` view mode:** toggle Grid ↔ List and hard-reload; confirm zero grid-to-list hydration flash.
- **Join (`/join/<handle>`) & Notify-when-live:** confirm shared consent checkbox copy renders and submits cleanly.
- **Event cards & Admin Playout pickers:** click an event location map link, and open/close playout search/pool pickers via Escape / click-outside / selection to verify focus returns to the trigger.

### 4. Handling UAT fixes (if any)

- Commit UAT fixes onto `release/0.4.1`, cherry-pick them back to `main`, push both, and re-run **Deploy Demo** on `release/0.4.1`.

### 5. Ship `v0.4.1` to Production

1. On `release/0.4.1`, roll `## Unreleased` in `CHANGELOG.md` into `## 0.4.1` (cherry-pick that changelog commit to `main`).
2. Tag the final `release/0.4.1` commit:
   ```sh
   git tag -a v0.4.1 release/0.4.1 -m "Release 0.4.1 — Security Hardening & Stability Sweep"
   git push origin release/0.4.1 main v0.4.1
   ```
3. *(Optional first-time check on prod host)*: verify what SHA prod is currently running (`git -C /opt/snc/platform rev-parse HEAD`) if you want to confirm `v0.4.0`.
4. In Forgejo: **Actions → Deploy Production → Run workflow → Tag: `v0.4.1`**.
5. Immediately after `Deploy Production` passes health check, run the simulcast key backfill on the production host (with the same `SIMULCAST_ENCRYPTION_KEY` as the running API):
   ```sh
   bun run --filter @snc/api db:encrypt-simulcast-keys -- --apply
   bun run --filter @snc/api db:encrypt-simulcast-keys -- --check
   ```
   *(Caveat: do not run old and new API binaries side-by-side once encryption begins; an older binary cannot decrypt `enc:v1:` rows.)*
6. Delete the short-lived `release/0.4.1` branch once `v0.4.1` is live (`git push origin --delete release/0.4.1 && git branch -d release/0.4.1`). Note that deploying with `TUSD_HOOK_SECRET` set also satisfies the open tusd hook proxy task.

## Done when

- `release/0.4.1` has passed UAT on Demo (or local dev).
- `CHANGELOG.md` is cut for `0.4.1`, tag `v0.4.1` is pushed, and `Deploy Production` has succeeded on `v0.4.1`.
- `db:encrypt-simulcast-keys -- --apply` and `--check` (exit 0) have completed on production.
- `release/0.4.1` branch is cleaned up.
