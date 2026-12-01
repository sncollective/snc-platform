---
id: "b2nwthdt-changelog-and-version-numbers-have-fallen-behind-the-code"
title: "Changelog and version numbers have fallen behind the code"
created: "2026-12-01T15:17:11Z"
updated: "2026-12-01T15:17:11Z"
workflow: "dev"
stage: "backlog"
kind: "story"
domain: ["ops"]
---
## Intent

`CHANGELOG.md` stops at 0.4.0 (2026-08-06) with more than 480 commits since; the package manifests say 0.2.0; the only tag is `v0.1.0`. What the next release is for is listed as undecided in `docs/direction.md`, so this waits on that decision for its numbers but not for the record of what shipped.

Source: the 2026-11-30 repository evaluation. Measured from the repository. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `CHANGELOG.md`: last release entry 0.4.0; the Unreleased section covers the substrate change and the tusd hook repair only.
- `package.json`, `apps/api/package.json`, `apps/web/package.json`: version `0.2.0`.
- `git tag`: `v0.1.0` only.

## Acceptance

- A1. The changelog records what shipped since 0.4.0, and manifests and tags agree with it, under whatever release naming the operator settles.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
