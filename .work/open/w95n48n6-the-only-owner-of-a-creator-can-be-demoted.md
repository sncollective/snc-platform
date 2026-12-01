---
id: "w95n48n6-the-only-owner-of-a-creator-can-be-demoted"
title: "The only owner of a creator can be demoted"
created: "2026-12-01T15:17:01Z"
updated: "2026-12-01T15:36:57Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["creators","identity"]
surfaces: ["api"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

Changing a member's role has no last-owner check, so a creator can be left with no owner. Removing a member does have the check.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/routes/creator-members.routes.ts:211-244`: PATCH role has no last-owner guard; DELETE has one at `:291-305`. The UI guard covers only the current user's own row (`apps/web/src/components/creator/team-section.tsx:464-467`).

## Acceptance

- A1. Demoting the last owner is refused with a typed error, proven by a route test; demoting an owner when another exists still works.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
