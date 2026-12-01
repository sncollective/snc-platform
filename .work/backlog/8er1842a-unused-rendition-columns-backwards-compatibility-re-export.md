---
id: "8er1842a-unused-rendition-columns-backwards-compatibility-re-export"
title: "Unused `RENDITION_COLUMNS` backwards-compatibility re-export"
created: "2026-12-01T01:07:50Z"
updated: "2026-12-01T01:07:50Z"
workflow: "dev"
stage: "backlog"
kind: "story"
domain: ["ops"]
---
## Severity
Low

## Debris type
compat-shim

## Location
`apps/api/src/services/playout.ts:158`

## Evidence
```ts
// Re-export for backwards compatibility with existing callers (ingest handler, etc.)
export { RENDITION_COLUMNS_FROM_UTILS as RENDITION_COLUMNS };
```

### Migration provenance

- Legacy gate origin: cruft
- Origin: 0.4.0 gate debt; retained as evidence rather than binding this backlog item to the shipped release.
## Why it's debris (verified)
`git grep -n -w RENDITION_COLUMNS`: no callers import this compatibility re-export; hits are only the source constant in `playout-utils.ts`, the import alias, and this re-export.

## Remediation direction
Delete the compatibility re-export and import alias from `playout.ts`.
