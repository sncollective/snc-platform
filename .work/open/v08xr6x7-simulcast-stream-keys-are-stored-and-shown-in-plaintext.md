---
id: "v08xr6x7-simulcast-stream-keys-are-stored-and-shown-in-plaintext"
title: "Simulcast stream keys are stored and shown in plaintext"
created: "2026-12-01T07:41:30Z"
updated: "2026-12-15T21:59:13Z"
workflow: "dev"
tags: ["security", "design-review"]
stage: "designing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "feature"
domain: ["streaming"]
surfaces: ["api", "ui", "code"]
---
## Intent

Third-party stream keys (Twitch, YouTube and custom RTMP destinations) are credentials for someone else's channel. They are stored unencrypted and one is shown inside a displayed URL. The mechanism (encryption at rest, key management, what the UI may reveal) has to be chosen before coding.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/services/simulcast.ts:95,195,288-293`: stream keys stored in plaintext.
- `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx:235`: the creator's own stream key is embedded in the displayed RTMP URL.
- The `on_forward` callback returns third-party keys to SRS in its response body. The earlier audit established the response is not logged; the exposure that remains is the plaintext at rest above (folded in from `2v44mw7y`).

## Acceptance

- A1. Third-party simulcast stream keys (`simulcast_destinations.stream_key`) are encrypted at rest with authenticated encryption (AES-256-GCM versioned envelope, zero plaintext persisted on create/update/OAuth-auto-create, decrypted only when constructing the `on_forward` target URLs, and safe migration/legacy-read handling decided explicitly in `## Design`), with unit tests failing on plaintext persistence and covering tampered/malformed ciphertext and prefix derivation without leaking the full key.
- A2. `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx` no longer embeds the creator's stream key plaintext inside the displayed RTMP URL (re-checked against live code: either keeps the base RTMP URL separate from the stream key or masks/hides the key behind explicit reveal/copy semantics decided in `## Design`), with web unit tests proving the displayed URL does not expose the raw stream key.
- A3. Each finding listed above is re-checked against live code before designing; any required deploy/environment variable notes are documented cleanly in `docs/` and `.env.example` (and `CHANGELOG.md` Deploy notes if a new required env var is introduced).

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
