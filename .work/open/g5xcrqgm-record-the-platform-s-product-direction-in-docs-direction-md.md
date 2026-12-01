---
id: "g5xcrqgm-record-the-platform-s-product-direction-in-docs-direction-md"
title: "Record the platform's product direction in docs/direction.md"
created: "2026-12-01T07:32:36Z"
updated: "2026-12-01T07:32:36Z"
workflow: "dev"
surfaces: ["docs"]
stage: "implementing"
kind: "story"
---
## Intent

The platform has no document stating what it is for, who uses it or what comes first, so
the backlog's roughly ninety feature ideas could not be triaged without risking the loss of
intended direction. The operator stated the direction in conversation on 2026-11-30 and
2026-12-01 and approved a Now / Next / Later reading of it. Record it as a standing
document that scoping and triage work against.

Caller: operator, 2026-12-01 ("Approve of this broadly with some tweaks": visitors can
self-register and log in to follow an artist; S/NC wants to start converting live-show
attendees and website visitors into a contact list).

## Acceptance

- A1. `docs/direction.md` states, in current-state wording and in the operator's terms:
  what S/NC is, what the platform is, who uses it, what each service needs from it, the
  standing intentions (interoperability, subscriptions, merch, co-op tools, emissions), the
  Now / Next / Later horizons, and what is undecided.
- A2. `README.md` lists the document in its documentation table and `AGENTS.md` points
  agents to it for scoping and triage.
- A3. The document cites no work items, and the doc-link check passes.

## Boundaries

- Organisation-level documents outside this repository are not sources for this document
  and are not referenced by it.
- No backlog item is changed by this item; folding feature ideas into themes is separate.
