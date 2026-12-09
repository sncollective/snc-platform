---
id: "hr357hhy-small-duplication-and-dead-code-from-the-refactor-scan-and-the-0-4-0-list"
title: "Small duplication and dead code from the refactor scan and the 0.4.0 list"
created: "2026-12-01T07:41:36Z"
updated: "2026-12-09T19:28:49Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["ops"]
surfaces: ["code","api","ui"]
---
## Intent

Low-risk cleanups that were filed as a list. None changes behaviour.

Source: the April 2026 refactor-scan findings batch (`n7d9caav`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

Duplication:
- `packages/shared/src/admin.ts:49`: `HANDLE_REGEX` inlined.
- `packages/shared/src/content.ts:102-109`: `getContentStatus` ignores two parameters.
- Paragraph split duplicated (`written-detail.tsx:47`, `written-detail-view.tsx:35`); SSR pathname guard duplicated (`audio-detail-view.tsx:78`, `video-detail-view.tsx:63`).
- `apps/api/src/services/channels.ts:411,464`: `ensureBroadcast` / `ensurePlayout`.
- `apps/api/src/services/streaming-connect.ts:85-97,240-252`: Twitch and YouTube state validation.
- Project wrapper files and project CRUD route duplication; `manage/settings.tsx:84` refetches the creator.
- `apps/api/src/services/playout/auto-fill.ts:27,123`: queue-depth count duplicated.
- `apps/web/src/lib/playout-channels.ts` and `creator-playout-channels.ts`: duplicated admin and creator playout API clients.
- E2E playback precondition sequence still repeated in two specs (helpers exist in `apps/e2e/tests/helpers/playback-probes.ts`).
- Missing explicit return types on the three auth forms and three email formatters.

Dead code:
- `apps/api/src/services/playout/queue-control.ts:68-69,213`: redundant threshold helper before `autoFill`.
- `apps/api/src/services/playout/queue-projections.ts:71`: orphaned `toChannelContent`.
- `apps/web/src/components/playout/editorial-surface.tsx:285`: leftover "(Unit 1)" comment.
- Five exported playout logger types with no external consumers.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
