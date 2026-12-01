---
id: "62efqt64-subscriber-chosen-subscription-amount-with-band-s-nc-revenue-split"
title: "Subscriber-chosen subscription amount with band / S/NC revenue split"
created: "2026-12-01T01:07:58Z"
updated: "2026-12-01T07:34:54Z"
workflow: "dev"
stage: "withdrawn"
domain: ["community"]
---
When subscribing (e.g. from the at-show follower flow's subscribe CTA), the user chooses
a subscription amount AND how the money splits between the band and S/NC — with a floor
for S/NC platform operational costs.

- Suggested amounts and tiers at selection.
- If the creator has defined tiers, their rewards are outlined clearly when choosing.
- S/NC manages its own subscription tiers separately.

Context: surfaced 2026-06-13 while enriching the email-capture-at-shows feature (its
subscribe CTA is the natural entry point). Touches the existing Stripe subscription rails
(`apps/api/src/routes/subscription.routes.ts`, `apps/api/src/services/stripe.ts`,
`apps/api/src/services/revenue.ts`); likely overlaps backlog items
`community-subscription-lifecycle-emails` and `studio-subscriptions-retainers`.
