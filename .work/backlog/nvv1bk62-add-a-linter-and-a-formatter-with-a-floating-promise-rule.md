---
id: "nvv1bk62-add-a-linter-and-a-formatter-with-a-floating-promise-rule"
title: "Add a linter and a formatter, with a floating-promise rule"
created: "2026-12-01T15:17:08Z"
updated: "2026-12-01T15:17:08Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["ops"]
---
## Intent

The repository has no ESLint, Biome, Prettier or editor config; `bun run lint` is the TypeScript compiler. Conventions the project states (no `.then()` chains, no floating promises) are enforced by nothing, and eight `eslint-disable` or `biome-ignore` comments suppress tools that are not installed. Which tool, and how to adopt it without a noisy first run, is a choice to make.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- No linter or formatter configuration in the repository; `lint` is `tsc --noEmit` in `apps/api` and `apps/web` and absent in `packages/shared` and `apps/e2e`.
- 47 `.then(` chains in source against the stated convention; the unhandled promise chains found in the same evaluation would be caught by a floating-promise rule.

## Acceptance

- A1. A linter runs in the `platform-lint` check or beside it, with a floating-promise rule on, and existing violations are either fixed or baselined shrink-only.
- A2. One formatter is configured and the stale suppression comments are removed.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
