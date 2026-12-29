---
id: "sew0wa30-publish-standing-external-routing-and-attack-surface-map"
title: "Publish standing external routing and attack-surface map"
created: "2026-12-29T16:23:07Z"
updated: "2026-12-29T16:23:07Z"
workflow: "dev"
tags: ["review"]
surfaces: ["docs"]
stage: "implementing"
kind: "story"
domain: ["ops"]
---
## Intent

Give the operator a standing, code-grounded external routing and attack-surface map (`docs/external-surface-map.md`) paired with `docs/architecture.md` so every Internet-facing hostname, Caddy path rule, mounted API route subtree, caller trust tier, rate limit, `LAUNCH_MODE=minimal` gate, and blocked internal control plane can be inspected before every release.

## Acceptance

- A1. Publish `docs/external-surface-map.md` as a standing current-state document (zero `.work/` paths or work-item IDs) containing:
  - A Mermaid external edge-routing diagram covering `s-nc.org`, `s-nc.tv`, `storage.s-nc.org`, `imgproxy`, `tusd`, SRS RTMP/HLS, and blocked internal planes.
  - A complete **Public Edge Routing Table** verified directly against `deploy/Caddyfile.prod.example` (every hostname, path matcher, upstream target, body-size limit, CORS/header policy, IP canonicalization, and `404`/`405` hard blocks including `/api/tusd/*` and optional `minimal_launch_api_gates`).
  - A complete **Mounted API Route Surface Table** verified directly against `apps/api/src/app.ts` and `apps/api/src/routes/*.routes.ts`, grouping every mounted prefix by caller trust tier (Public unauthenticated · Signed token/webhook/machine callback · Authenticated user · Creator member/owner · Admin / `REQUIRE_ADMIN_MFA` · Feature-flag / `LAUNCH_MODE` gated · Non-production only), noting auth middleware, rate limits, and minimal-launch behavior.
  - A **Private / Non-Routable Control Planes** table (Garage Admin `:3903`, SRS Raw API `:1985`, Liquidsoap Harbor `:8888`, PostgreSQL `:5432`, Photo Worker LAN bridge, internal `clamd` `:3310`, direct API `:3000` / Web `:3001` origins) and a short **Pre-Release Inspection Checklist**.
- A2. Link `docs/external-surface-map.md` from `docs/architecture.md` and `README.md` (and note the pre-release review pairing of `docs/architecture.md` + `docs/external-surface-map.md`).
- A3. `python3 scripts/check-doc-links.py` and `git diff --check` pass cleanly, and every cited hostname, path, middleware, rate limit, and flag matches the live source files.
