---
id: "x2cgnewc-e2e-determinism-helper-exports-unused-fixture-time-variants"
title: "E2E determinism helper exports unused fixture-time variants"
created: "2026-12-01T01:07:49Z"
updated: "2026-12-01T01:07:49Z"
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
`apps/e2e/tests/helpers/determinism.ts:75`

## Evidence
```ts
export const testSeededSuffix = (
  testInfo: TestInfo,
  ...parts: readonly string[]
): string => seededSuffix([...testInfoSeedParts(testInfo), ...parts]);
```

### Migration provenance

- Legacy gate origin: cruft
- Origin: 0.4.0 gate debt; retained as evidence rather than binding this backlog item to the shipped release.
## Why it's debris (verified)
`git grep -n -w testSeededSuffix` and `git grep -n -w fixedFixtureDate`: `testSeededSuffix` is only documented plus self-referenced, and `fixedFixtureDate` has no callers beyond its definition.

## Remediation direction
Drop the unused exports, or add tests/specs that actually use these helper variants if they are part of the intended e2e convention.
