---
id: "axb5sd2g-clear-the-critical-and-high-dependency-advisories"
title: "Clear the critical and high dependency advisories"
created: "2026-12-01T15:17:10Z"
updated: "2026-12-01T15:17:10Z"
workflow: "dev"
tags: ["security"]
stage: "backlog"
kind: "feature"
domain: ["ops"]
---
## Intent

The lockfile has not changed since 2026-09-07 and `bun audit` reports 77 advisories, 3 critical and 19 high. The CI workflow's own audit step fails on them. Several fixes are coordinated upgrades, so the order needs working out.

Source: the 2026-11-30 repository evaluation. Measured by running `bun audit`. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `bun audit` on 2026-11-30: 77 vulnerabilities (3 critical, 19 high, 45 moderate, 10 low).
- 29 direct dependencies are a major version behind; `nitro` is pinned to an alpha.
- Related open items: the `@tanstack/start-server-core` advisory, and the dependency-currency strategy decision.

## Acceptance

- A1. `bun audit --audit-level=high` passes, with the unit, integration and e2e suites green after the upgrades.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
