---
id: "0t1d965g-prod-verification-s-nc-tv-composition-editorial-engine-and-liquidsoap-2-4-5"
title: "Prod verification: S/NC TV composition, editorial engine, and Liquidsoap 2.4.5"
created: "2026-12-01T01:06:15Z"
updated: "2026-12-01T01:06:15Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

Walk the staged/live S/NC TV composition and editorial pipeline with real airing content, then ship-and-watch Liquidsoap 2.4.5 with an explicit revert path.

### Editorial engine on the production pipeline

1. Exercise `mode` and `manual` after a regenerate-restart cycle.
2. Exercise `arm` and `take` while live.
3. Confirm LRP pool rotation.
4. Repeat regenerate-restart and account for the expected approximately 10–30 second per-channel output gap while SRS releases the prior publish session.

### Liquidsoap 2.4.5 ship-and-watch

- Deploy and observe Liquidsoap 2.4.5 on the production pipeline as mitigation for thin automated regression coverage.
- If the ship-and-watch fails, re-pin `v2.4.2` and rebuild as the revert plan.

### Staged S/NC TV composition walk

The complete legacy operator walk is retained below.

`unified-channel-model-snctv-composition` shipped to `done` (2026-06-18) with the machine-checkable
close gate verified on the dev pipeline (config/render equivalence, harbor now-playing shape,
input-switch telemetry round-trip — all green). The remaining checks need airing content + real RTMP
+ simulcast, so they're operator-at-station — relocate into the **Prod verification** section of
whatever release ships this work (the editorial-engine precedent, `release-0.4.0.md §Prod
verification`).

### Operator walk (run on the live/staged pipeline)

1. **Content-airing now-playing.** With real media on S/NC Classics (the carried source), confirm
   S/NC TV's now-playing (`/channels/<broadcast-id>/now-playing`) reports the carried track's
   `uri`/`title` — not blank. (This is the BLOCKER-1 fix's runtime behavior; dev couldn't show it
   because Classics was airing `mksafe(blank())` with no seeded media.)
2. **Creator takeover.** Push a real RTMP creator stream to the broadcast `:1936` input → confirm
   S/NC TV switches to it (priority-0 live tier preempts), and the input-switch telemetry posts
   `source=live` to the live-state holder.
3. **Fall-back.** Stop the creator stream → confirm S/NC TV falls back to the S/NC TV queue, then to
   carried Classics, then silence — and the telemetry posts the corresponding source name on each
   switch. (Validates the `fallback(transitions=[…])` firing semantics — the SPIKE NOTE; if
   transitions prove unreliable, the `thread.run is_ready()` poller is the documented fallback.)
4. **Viewer + simulcast.** Confirm the viewer HLS at `/live` shows the takeover + fall-back, and that
   any configured Twitch/YouTube simulcast destinations mirror what S/NC TV airs (simulcast sits on
   the `snc-tv` output — the generated `output.url` was verified to target `snc-tv`).

Origin: `snctv-composition` feature close gate (the staged walk named in its §Design decisions).
Machine-checkable parts already verified — see the feature's staging-walk record in git history
(archived stub `git_ref`).

## Done when

- Mode/manual, arm/take, LRP rotation, and regenerate-restart all behave correctly on the production pipeline, with the restart output gap observed and understood.
- Liquidsoap 2.4.5 remains healthy during the production watch period, or the `v2.4.2` re-pin/rebuild revert is completed and recorded.
- S/NC TV now-playing reports the carried S/NC Classics track `uri` and `title` with real media.
- Real creator RTMP takes over S/NC TV, input-switch telemetry reports `source=live`, and viewer HLS shows the takeover.
- Stopping the creator stream produces queue -> carried Classics -> silence fallback with corresponding source telemetry and viewer HLS behavior.
- Configured Twitch/YouTube outputs mirror the S/NC TV air path during takeover and fallback.

## Evidence

Consolidated from `.work.legacy-staging/backlog/snctv-composition-operator-staged-walk.md` and `.work.legacy-staging/active/release-0.4.0.md` §Prod verification (`Editorial engine on prod pipeline` and `Liquidsoap 2.4.5 prod ship-and-watch`).
