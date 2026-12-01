---
id: "qktf80nm-subscriptions-and-merch-operations"
title: "Subscriptions and merch operations"
created: "2026-12-01T07:34:53Z"
updated: "2026-12-01T07:34:53Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["community"]
---
## Intent

S/NC intends to take subscriptions for early and exclusive content access, and eventually for other features; the platform is also wired up for merch (`docs/direction.md`). Neither can operate until there is a bank account, which waits on incorporation.

Horizon: **Later**. This item is parked direction, not a commitment to build. It
replaces 2 separate backlog ideas so the direction is kept in one place.

## State today

Subscription and merch plumbing exists behind feature flags. These ideas are about how subscriptions behave once they can be switched on.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Subscriber-chosen subscription amount with band / S/NC revenue split** (`62efqt64`; built so far: no; first recorded 2026-06-13). When subscribing (e.g. from the at-show follower flow's subscribe CTA), the user chooses a subscription amount AND how the money splits between the band and S/NC — with a floor for S/NC platform operational costs. - Suggested …
- **Subscription Lifecycle Emails** (`rhfmb0p3`; built so far: no). Transactional emails for key subscription lifecycle events: welcome (on first subscription), renewal reminder (before next billing cycle), and cancellation confirmation. Depends on the Stripe webhook flow being fully wired — …

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
