---
id: "kwxggyvw-unused-editorial-config-delete-helper"
title: "Unused editorial config delete helper"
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
dead-code

## Location
`apps/api/src/services/editorial-config.ts:369`

## Evidence
```ts
export const deleteEditorialConfig = async (
  channelId: string,
): Promise<Result<void>> => {
```

### Migration provenance

- Legacy gate origin: cruft
- Origin: 0.4.0 gate debt; retained as evidence rather than binding this backlog item to the shipped release.
## Why it's debris (verified)
`git grep -n -w deleteEditorialConfig -- apps/api/src apps/web/src packages/shared/src scripts`: no production caller exists; only the definition is present.

## Remediation direction
Remove it, or expose a deliberate operator/admin path that uses it.
