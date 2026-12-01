---
id: "9z6pc8yq-slug-generation-loops-forever-when-the-base-slug-is-already-at-maximum-length"
title: "Slug generation loops forever when the base slug is already at maximum length"
created: "2026-12-01T15:16:59Z"
updated: "2026-12-01T15:36:56Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["content","identity"]
surfaces: ["api"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

Saving content, or accepting an invite, whose name produces a slug at the length limit that is already taken hangs the single API process for every user.

Source: the 2026-11-30 repository evaluation. Found by one reviewer and confirmed by a second read of the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/slug.ts:68-71`: each candidate is `` `${base}-${i}`.slice(0, maxLength) ``. When `base` is already `maxLength` long, every candidate truncates back to `base`, which is taken, so the `for (;;)` loop never exits. Content titles may be 200 characters (`packages/shared/src/content.ts:15`) against an 80-character slug; handles use `maxLength: 30` (`apps/api/src/services/invites.ts:170`).
- `generateUniqueSlug` has no tests.

## Acceptance

- A1. A second item whose slug base equals an existing slug at the maximum length gets a distinct slug within the limit, proven by a test that hangs or fails on the current code.
- A2. The loop has a bound and fails with a typed error if it is exhausted.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
