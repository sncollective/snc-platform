---
id: "j9v6pjq7-resolve-child-3-photo-treatment-design-review-round-limit-hold-on-unread-body-409"
title: "Resolve Child 3 photo-treatment design review round-limit hold on unread-body 409"
created: "2026-12-16T23:20:25Z"
updated: "2026-12-17T12:04:27Z"
workflow: "operator"
stage: "done"
kind: "decision"
---
## Question

*Photo-treatment pg-boss queues, LAN worker bridge, Garage S3 layer storage, and API routes* (`8e7gpgvk`) reached its 3-round `review:design` limit after Round 3 confirmed all 7 Round 1 blockers, all 3 Round 2 blockers, and all 9 Round 2 notes are fixed, and surfaced one remaining A1 bridge defect (unread-body HTTP `409` causing `EPIPE` in Node/undici `fetch`). Should we patch that single fix + the 5 minor Round 3 notes into `## Design` and:

1. **Waive `review:design` and enter `implementing`** (letting the cold cross-family `review:closing` audit the real code, migration, and unread-body-409 probe test), **or**
2. **Unhold and run a 4th narrow `review:design` round** (explicitly authorizing a 4th Claude Sonnet check)?

## Context

- **Round 1 (`claude-sonnet-5-5-high`, FAIL):** 7 blockers (mutual HMAC + production `https:`, single-slot bridge lock + non-counting busy reschedule, dead-letter queue + exhaustive error table, derived `expireInSeconds`, exact Child 2 artifact ABI, global `isOwnedPressKey` denial, canonical shared cache isolation).
- **Round 2 (`claude-sonnet-5-5-high`, FAIL):** Verified all 7 Round 1 blockers fixed; found 3 timing/admission blockers (blocking gate inside `expireInSeconds`, `createQueue` `ON CONFLICT DO NOTHING` + unused `/v1/health`, slot acquired before auth) + 9 non-blocking notes.
- **Round 3 (`claude-sonnet-5-5-high`, FAIL — triggered `round_limit = 3` hold):** Verified all 3 Round 2 blockers and all 9 Round 2 notes fixed. Found **one new blocking A1 runtime defect** via a live Node/undici probe:
  - Returning HTTP `409` with `Connection: close` without reading a 32 MiB `FormData` body caused Node/undici `fetch` (used by `apps/api` under Node/`tsx`) to fail `10/10` times with `EPIPE` instead of receiving `409`, turning a cross-process busy worker (e.g., API restart mid-job) into retry exhaustion (`retryLimit = 2`) and dead-lettering instead of a non-counting reschedule.
  - Also listed 5 minor non-blocking notes: (a) derive `MAX_BUSY_RESCHEDULES` from `PHOTO_WORKER_WALL_SECONDS` (e.g., `Math.ceil((WALL * 3) / 15)`), (b) protect nonce replay-cache check+insert with a lock, (c) bound `/v1/health` probe with a 5 s timeout, (d) create `photo/dead-letter` before `photo/segment` and `photo/treat` (FK constraint), and (e) update `bossJobId` on the DB row when rescheduling.
- **Proposed concrete patch to `## Design` (§1.3, §1.4, §5):**
  1. Perform a fast non-cached `GET /v1/health` precheck (5 s timeout) before `POST /v1/jobs` — if `busy: true`, immediately reschedule non-counting without uploading the 32 MiB body at all.
  2. If `POST /v1/jobs` still races a busy slot and hits `EPIPE`/`ECONNRESET` during upload, treat it as ambiguous, immediately probe `GET /v1/health` (5 s timeout), and if `busy: true`, take the non-counting reschedule path (and on `bridge.py`, also drain authenticated busy bodies up to the 30 s body deadline or close cleanly).
  3. Add a dedicated Node/undici stub-bridge test that returns `409` without reading a large multipart request body, proving the client recovers into a non-counting reschedule.
  4. Fold in all 5 Round 3 non-blocking notes above.

## Options

1. **Patch `## Design`, waive `review:design`, and move directly to `implementing` (Recommended).** Saves a 4th Claude review call (`N > 3` gatekeeper budget), avoids rubber-stamping a single well-bounded fix, and still puts the full implementation, live Postgres/Garage integration tests, and unread-body-409 Node/undici test through a cold cross-family `review:closing` gate (Gemini 4 auditing Kimi's code).
2. **Patch `## Design`, unhold, and run a 4th narrow `review:design` pass on Claude Sonnet 5.5.** Authorizes 1 additional `review:design` round (4th Claude call on this item) before entering `implementing`.
3. **Hold / adjust scope or bridge transport design** before continuing.

## Recommendation

**Option 1 (Patch `## Design` + waive `review:design` + proceed straight to `implementing`).** Every architectural, schema, security, S3, and ABI seam already passed 3 rigorous Claude Sonnet rounds; the sole remaining issue has an exact mechanical fix that will be verified with a live Node/undici test and audited in the cold cross-family closing review.

## Answer

Operator selected Option 1: patch the single A1 unread-body `409` / `EPIPE` recovery fix and the 5 minor Round 3 notes into `## Design`, waive `review:design`, and proceed directly to `implementing` (with the live Node/undici unread-body-409 probe test and cold cross-family Gemini 4 `review:closing` auditing the implementation).
