---
id: "qs4b8159-promote-standing-system-architecture-and-pii-data-flow-maps-into-docs-architecture-md"
title: "Promote standing system architecture and PII data-flow maps into docs/architecture.md"
created: "2026-12-26T13:40:46Z"
updated: "2026-12-26T17:58:47Z"
tags: ["review"]
surfaces: ["docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["ops"]
---
## Intent

Provide a single standing, current-state architectural reference (`docs/architecture.md`) with Mermaid diagrams of S/NC's system trust boundaries and PII data flows so operators and contributors can inspect the full platform topology without hunting across scattered per-domain docs.

## Acceptance

- A1. Create `docs/architecture.md` containing: (a) a Mermaid system architecture & trust-boundary diagram covering Caddy edge, `@snc/web`, `@snc/api`, `tusd`, PostgreSQL, Garage S3, imgproxy, SRS, Liquidsoap, Photo Worker, and outbound services; (b) a Mermaid PII & privacy data-flow diagram covering entry points, PostgreSQL tables, retention/cleanup jobs, and egress; (c) concise current-state security boundary invariants reflecting the hardened 0.5.0 posture (`fetchApiServer` origin/path validation, `TUSD_HOOK_SECRET` + Caddy `/api/tusd/*` block, `LAUNCH_MODE`, Web CSP, log redaction, and private VLAN firewall assumptions); and (d) file-relative links to the detailed per-domain docs (`auth.md`, `streaming.md`, `content.md`, `email.md`, `logging.md`, `admin.md`, `feature-flags.md`).
- A2. Link `docs/architecture.md` from `README.md` (and `AGENTS.md` if appropriate) with valid file-relative links and zero `.work/` references.
- A3. `doc-links` check (`python3 scripts/check-doc-links.py`) passes cleanly.

## Boundaries

- Standing current-state wording only: no historical audit findings, no work-item IDs, and no `.work/` links.
