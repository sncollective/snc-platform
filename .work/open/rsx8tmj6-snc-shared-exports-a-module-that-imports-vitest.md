---
id: "rsx8tmj6-snc-shared-exports-a-module-that-imports-vitest"
title: "`@snc/shared` exports a module that imports vitest"
created: "2026-12-01T15:17:09Z"
updated: "2026-12-01T15:36:59Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["ops"]
surfaces: ["code"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

The shared package's public entry re-exports from a file that imports the test runner, putting test code on the production import path.

Source: the 2026-11-30 repository evaluation. Found by one reviewer and confirmed by a second read of the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `packages/shared/src/index.ts:41`: re-exports `textToStream` and `streamToText` from `storage-contract.ts`, whose first line imports from `vitest`.

## Acceptance

- A1. Nothing reachable from the package's production entry imports `vitest`; tests import the helpers from a testing entry.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
