---
id: "v6qen6yp-close-the-gaps-in-the-local-gates"
title: "Close the gaps in the local gates"
created: "2026-12-01T15:17:07Z"
updated: "2026-12-01T16:25:27Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["ops"]
surfaces: ["code"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

Three small gaps let problems through the checks that already exist.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- Root `package.json`: `test:unit` chains the three workspaces with `&&`, so one failing workspace stops the others from running. From 2026-09-03 to 2026-12-01 a web failure meant the API suite never ran under this command.
- `.pre-commit-config.yaml` configures gitleaks and the doc-link check, but no hook is installed in a fresh checkout; the dev bootstrap does not install them.
- `scripts/check-platform-invariants.ts`: the JSDoc rule sees only `function` declarations, 31 of the 281 exported functions the convention names.

## Acceptance

- A1. `test:unit` runs every workspace and fails if any failed.
- A2. The dev bootstrap installs the pre-commit hooks.
- A3. The JSDoc rule covers exported arrow functions, with the baseline adjusted in the same change.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
