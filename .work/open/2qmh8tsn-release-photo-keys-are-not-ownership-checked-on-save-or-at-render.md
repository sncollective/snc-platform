---
id: "2qmh8tsn-release-photo-keys-are-not-ownership-checked-on-save-or-at-render"
title: "Release photo keys are not ownership-checked on save or at render"
created: "2026-12-01T15:17:06Z"
updated: "2026-12-09T06:53:38Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["press"]
surfaces: ["api","press"]
---
## Intent

A press document's image references are checked for ownership when it is saved, except release photos. The PDF renderer then accepts any library key. Whether this is exploitable was inferred from the code, not demonstrated.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/press-images.ts:14-34`: the ownership walk never visits `releases[].photos[].key`.
- `apps/api/src/services/press-pdf.ts:355`: accepts any `library/…` key at render time.
- `press-images.ts` has no test file of its own.

## Acceptance

- A1. Saving a press document that references another creator's image in a release photo is refused, and rendering refuses a key the creator may not use, each proven per role.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
