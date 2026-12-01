---
id: "rnyw7pkb-end-to-end-coverage-for-the-flows-that-have-none"
title: "End-to-end coverage for the flows that have none"
created: "2026-12-01T07:41:38Z"
updated: "2026-12-01T07:41:38Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["ops"]
---
## Intent

The golden-path e2e suite has no spec for several shipped flows. They were filed as one batch and eight single-line stubs; this item is the deduplicated list. The landing page and audience capture are current priorities (`docs/direction.md`), so the follow, invite and notification flows matter most.

Source: the April 2026 e2e coverage batch (`65zp01bq`) and the eight coverage stubs merged into it. Re-checked on 2026-11-30 by reading the spec tree; the suite was not run. The batch item is withdrawn with this item named as its successor and keeps its full text under `.work/closed/`.

## Flows with no spec

- Creator follow and unfollow.
- Invite flow, including the invite accept page.
- Notification bell and inbox.
- Manage-area membership gating.
- Creator lifecycle, including the admin creators table.
- Chat send and receive round trip; patron badges in chat.
- tus resumable upload round trip.
- Simulcast destination management (unit-covered today).
- Creator profile `<title>` assertion.
- Event-form visibility on edit (a unit test: `apps/web/tests/unit/components/event-form.test.tsx` has no visibility case).

## Not e2e

- Go-live notification dispatch is an API integration test, not a browser test.
- Streaming account connect needs real Twitch and YouTube credentials; it is covered by an operator production-verification task.
- The landing hero flake could not be judged without running the suite.

## Acceptance

- A1. Each flow above has a deterministic spec at the lowest tier that can prove it, or is explicitly declined here with the reason.
- A2. No spec is added with a conditional skip that hides the flow it covers.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
