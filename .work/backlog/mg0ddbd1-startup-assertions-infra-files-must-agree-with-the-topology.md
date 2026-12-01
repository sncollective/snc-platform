---
id: "mg0ddbd1-startup-assertions-infra-files-must-agree-with-the-topology"
title: "Startup assertions: infra files must agree with the topology"
created: "2026-12-01T01:06:35Z"
updated: "2026-12-01T01:06:35Z"
workflow: "dev"
surfaces: ["api","code"]
stage: "backlog"
parent: "6kvcdghg-the-channel-topology-is-data-not-a-side-effect"
kind: "feature"
domain: ["streaming","playout"]
---
## Brief
Fail-fast validation at API startup (and optionally a standalone check script for CI)
that the hand-maintained infra surfaces agree with the typed topology: `srs.conf`
callback URL/port, docker-compose published ports (1935, 1936, 8888, 3900, API port),
and env-configured endpoints. The infra files stay hand-maintained — this feature
validates, it does not generate.

Untagged (not `[refactor]`): replacing silent drift with explicit startup errors is a
behavior change per the tag rubric — routes through feature-design. Scope discipline:
assert only what the topology already knows; do not grow a parser for arbitrary config
formats (a few targeted greps/regexes over `srs.conf` and compose files are acceptable
and should say so in the design).

## Context

The following legacy prerequisites were already complete at migration. They are retained as historical context rather than live NextUp dependencies:
- `bold-channel-topology-model-render`
