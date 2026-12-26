---
id: "6dzcbvtq-isolate-bandsintown-upcoming-events-integration-test-from-pre-existing-seeded-calendar-rows"
title: "Isolate bandsintown upcoming-events integration test from pre-existing seeded calendar rows"
created: "2026-12-26T15:03:22Z"
updated: "2026-12-26T15:09:32Z"
tags: ["bug"]
surfaces: ["api"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["calendar"]
---
## Intent

`apps/api/tests/integration/bandsintown.test.ts:962` fails whenever the local dev database already contains seeded demo calendar events (`seed:demo`), because the test asserts `expect(all.items).toHaveLength(2)` globally on `GET /api/events/upcoming` instead of isolating assertions to its own test creator's rows.

## Acceptance

- A1. Update `apps/api/tests/integration/bandsintown.test.ts` (`merges calendar events and active creators' shows chronologically up to the limit`) to isolate assertions to rows belonging to the test `creatorId` (and verify global chronological ordering + `limit=1` behavior without assuming an empty `calendar_events` table).
- A2. `bun run --filter @snc/api test:integration -- tests/integration/bandsintown.test.ts` passes cleanly against a `seed:demo`-populated database without deleting seeded demo rows.

## Boundaries

- Test file only (`apps/api/tests/integration/bandsintown.test.ts`); do not alter production API behavior or delete dev database seed data.
