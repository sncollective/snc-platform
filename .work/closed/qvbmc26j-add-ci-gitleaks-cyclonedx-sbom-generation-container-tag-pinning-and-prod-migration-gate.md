---
id: "qvbmc26j-add-ci-gitleaks-cyclonedx-sbom-generation-container-tag-pinning-and-prod-migration-gate"
title: "Add CI gitleaks, CycloneDX SBOM generation, container tag pinning, and prod migration gate"
created: "2026-12-28T05:30:38Z"
updated: "2026-12-28T06:16:17Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["code","docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["ops"]
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
---
## Intent

Close CI/CD supply-chain, secret-scanning, SBOM, container-pinning, and production-deploy gate gaps (`CTL-INV-05`, `CTL-CRY-05`, `CTL-CHG-02`, `CTL-CHG-03`, `CTL-CHG-05`).

## Acceptance

- A1. Add an enforced `gitleaks` secret-scanning job to `.forgejo/workflows/test-and-build.yml` (pinned `zricethezav/gitleaks:v8.18.4` or matching binary version from `.pre-commit-config.yaml`) scanning repository commits/tree on push & PR.
- A2. Add a zero-external-network CycloneDX 1.5 JSON SBOM generator script (`scripts/ci/generate-sbom.mjs` or `.ts`) that reads `bun.lock` + workspace `package.json` files (and Python worker `pyproject.toml`/`requirements*.txt` if present) and emits a valid CycloneDX JSON SBOM (`sbom.cdx.json`) with deterministic component list, versions, and PURLs; add unit tests in `scripts/tests/generate-sbom.test.ts` (run under `bun run test:scripts`) and wire an SBOM generation step into `.forgejo/workflows/test-and-build.yml` (and `.forgejo/workflows/deploy-prod.yml` build job).
- A3. Pin mutable container image tags to explicit minor/patch version tags in `docker-compose.yml` (e.g., `postgres:16.x`, `caddy:2.x-alpine`, `axllent/mailpit:v1.x`) and `.forgejo/workflows/{test-and-build,deploy-prod}.yml` (e.g., `node:24.x`, `alpine:3.x` — keeping exact compatible versions already in use / verified available on Docker Hub).
- A4. Add the missing `validate-migrations` gate to `.forgejo/workflows/deploy-prod.yml` (matching `.forgejo/workflows/test-and-build.yml`) so production deploys cannot proceed with unvalidated Drizzle migrations.
- A5. `bun run test:scripts`, `bun run test:unit`, and `python3 scripts/check-doc-links.py` pass cleanly.
