---
id: "xbwqr79b-remove-the-animalfuture-qr-destination-hardcode-once-sociallinks-carry-the-linktree"
title: "Remove the animalfuture QR-destination hardcode once socialLinks carry the linktree"
created: "2026-12-01T01:08:04Z"
updated: "2026-12-01T01:08:04Z"
workflow: "dev"
stage: "backlog"
kind: "story"
domain: ["press"]
---
`defaultDestinationUrl` in `apps/api/src/services/press-pdf.ts` special-cases
`creator.handle === "animalfuture"` → `https://linktr.ee/animalfutureofficial`.
A per-creator hardcode sits in generic platform code; it went live in shipped
press artifacts for the first time with the creator one-sheet fix (2026-09-02,
cycle-2 EPK/one-sheet set) — campaign confirmed it renders as intended, so no
urgency.

Clean shape: seed the animalfuture creator profile's `socialLinks` with the
linktree (the resolver already prefers a linktr.ee entry in socialLinks over
the hardcode), drop the special case, and keep the unit test asserting the
seeded profile resolves the same destination. Zero behavioral change to
shipped artifacts; removes a creator name from platform code.
