---
id: "vf2v16dp-harden-planned-image-targets-before-exposing-new-callers"
title: "Harden planned image targets before exposing new callers"
created: "2026-12-01T01:07:56Z"
updated: "2026-12-09T21:03:27Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
domain: ["press"]
surfaces: ["api", "code"]
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
---
Astra's standard review of press-kit-template-registry (implementation
ae9ac44) found no material current-cycle blocker, but two follow-ups for
`apps/api/src/services/press-pdf.ts`:

- Planner and renderer separately repeat member/highlight caps and the EPK
  body-photo index. They agree today (the reviewer compared 313 pre/post
  fixtures); small shared selection helpers and cap/index boundary tests
  would prevent future drift without building a generic planning framework.
- `resolveCreatorOneSheetSlotGeometry` accepts creator context but can probe a
  foreign legacy member-image key before checking ownership. Astra reproduced
  a storage download. This inherits the current member renderer's behavior;
  the registry adds no public planner endpoint, so it is not a new reachable
  authorization regression. Before exposing planned targets, enforce the
  existing owned-press/library-key policy before I/O and make the validated
  content/actor precondition explicit. A library-key shape alone is not an
  authorization grant; retain the relevant existing library access rules.

Risk rationale: today these are internal declarations over unchanged public
render paths. The artifact-contract/programmatic consumer must not treat
internal planner availability as proof that it is safe for arbitrary input.
Parked unbound; not a blocker to closing the registry implementation.

Planned targets also remain distinct from delivery observations: unavailable
triptych assets can fall back to solo output, omitted assets may still appear
in a plan, and a triptych canvas is not a source-image raster request. The
contract's actual-render reporting owns those observed outcomes.

## Acceptance

- A1. Shared selection helpers in `apps/api/src/services/press-pdf.ts` own the member/highlight caps and EPK body-photo index shared by the planner and renderer, with unit tests covering cap and index boundaries so planner and renderer cannot drift.
- A2. `resolveCreatorOneSheetSlotGeometry` enforces the existing owned-press/library-key authorization policy before performing any storage download/I/O (preserving existing library access rules and making validated creator/content ownership explicit), with unit tests proving a foreign/unowned legacy member-image key is rejected without triggering storage I/O.
