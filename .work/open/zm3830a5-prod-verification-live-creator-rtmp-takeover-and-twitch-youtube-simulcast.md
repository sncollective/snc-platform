---
id: "zm3830a5-prod-verification-live-creator-rtmp-takeover-and-twitch-youtube-simulcast"
title: "Prod verification: Live creator RTMP takeover and Twitch/YouTube simulcast"
created: "2026-12-01T01:06:15Z"
updated: "2026-12-01T01:06:15Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

Deploy the `restartPlayoutForward()` correction and run both the original Twitch forwarding check and the 0.4.0 real-creator RTMP/session-classifier verification.

### Twitch forwarding while playout is running

1. Add a Twitch destination while playout is running.
2. Confirm the stream appears on Twitch.
3. If Twitch remains stuck on `determining quality`, inspect the keyframe interval (`g=60` requires `r=30` for two-second keyframes) and test a direct ffmpeg push to isolate the forwarding path.

### Real creator RTMP, dual simulcast, and S/NC TV takeover

1. Configure active Twitch and YouTube simulcast destinations for a real creator.
2. Push the creator's real RTMP stream so `on-forward-session-first-classifier` handles the session.
3. Confirm both Twitch and YouTube go live.
4. Confirm S/NC TV takes over simultaneously and carries the creator stream.

## Done when

- Adding Twitch during active playout results in a visible Twitch stream; any quality-detection issue is diagnosed with the recorded keyframe/ffmpeg checks.
- One real creator RTMP session drives live output on both external simulcast platforms and an S/NC TV takeover at the same time.
- Results identify the creator session and external destinations without retaining stream keys or other secrets in the item.

## Evidence

Consolidated from `.work.legacy-staging/backlog/twitch-simulcast-prod-test.md` and `.work.legacy-staging/active/release-0.4.0.md` §Prod verification (`on-forward-session-first-classifier`).
