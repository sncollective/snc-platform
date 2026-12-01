---
id: "qgybmem8-multi-step-writes-with-no-transaction-or-conflict-handling"
title: "Multi-step writes with no transaction or conflict handling"
created: "2026-12-01T15:17:01Z"
updated: "2026-12-01T15:17:01Z"
workflow: "dev"
tags: ["bug"]
stage: "backlog"
kind: "feature"
domain: ["identity","community","press"]
---
## Intent

The API has two database transactions in 39,000 lines and handles a unique-constraint conflict in one place. Several operations write more than one row in sequence, so a failure or a concurrent request part-way through leaves the data wrong. Each needs its mechanism chosen (transaction, constraint, idempotency key).

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/routes/webhook.routes.ts:192-226`: the Stripe idempotency row is inserted before the handler runs and outside a transaction. If the handler throws, Stripe's retry is answered 200 as a duplicate and the paid subscription is never recorded. Behind the subscription feature flag.
- `apps/api/src/services/invites.ts:144-219`: validate, create profile, create member and mark accepted are four separate statements. Two concurrent accepts of an owner invite create two creator profiles; a failure after the profile insert leaves an ownerless profile and a still-valid token.
- `apps/api/src/routes/creator-members.routes.ts:161-180`: check-then-insert against a composite primary key; a double-submitted add raises a unique violation that nothing maps, so the client gets a 500. The same shape applies to slug uniqueness.
- `apps/api/src/services/chat.ts:210-222`: `ensureChannelRoom` is select-then-insert with no unique index on open rooms per channel; two first joiners can create two rooms, and `getActiveRooms` has no ordering.
- `apps/api/src/services/press.ts:125-147`: `upsertPressConfig` reads the draft, merges and writes without a transaction; concurrent saves from two tabs lose one patch (inferred).
- `apps/api/src/services/channels.ts:220-282`: `ensureCreatorChannel` is select-then-insert with self-healing dedup instead of a partial unique index.

## Acceptance

- A1. Each finding is repaired with a test that fails on the unrepaired code, or explicitly declined here with the reason.
- A2. Concurrency cases are proven against the real database, synchronised by rendezvous rather than sleeps.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
