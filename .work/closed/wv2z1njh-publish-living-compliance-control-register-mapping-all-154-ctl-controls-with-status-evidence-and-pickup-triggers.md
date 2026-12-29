---
id: "wv2z1njh-publish-living-compliance-control-register-mapping-all-154-ctl-controls-with-status-evidence-and-pickup-triggers"
title: "Publish living compliance control register mapping all 154 CTL-* controls with status, evidence, and pickup triggers"
created: "2026-12-29T00:21:42Z"
updated: "2026-12-29T00:38:53Z"
workflow: "dev"
tags: ["review"]
surfaces: ["docs"]
stage: "done"
kind: "story"
domain: ["governance"]
---
## Intent

Publish a standing, living repository control register at `docs/ops/compliance-control-register.md` that operationalizes Phase 2 of `.research/studies/unified-compliance-and-security-control-catalogue.md` for S/NC: mapping every single one of the 154 deduplicated `CTL-*` controls (Domains 01–16) to its live implementation status, concrete repository evidence (code, migrations, tests, CI workflows, standing runbooks), operator-ratified N/A dispositions (all 26 controls: 9 COPPA under-13 controls under the 18+ policy + 17 operator-confirmed N/A controls), and explicit pickup/reopen triggers or ongoing operational cadences.

## Acceptance

- A1. Create `docs/ops/compliance-control-register.md` containing an exact 1:1 mapping of all 154 `CTL-*` control IDs from `.research/studies/unified-compliance-and-security-control-catalogue.md` (zero omitted, zero duplicated, zero invented IDs) organized by all 16 domains, plus an executive summary scorecard by status and a quick-reference "What's Still Open" roll-up (Deferred engineering slices, Pending operator production actions, and Confirmed N/A reopen triggers).
- A2. Every row carries: `Control ID`, `Control Name` (matching the Phase 1 catalogue), `Status` (strictly one of `Enforced`, `Implemented`, `Partial — Operator Pending`, `Partial — Deferred`, `N/A (Confirmed)`), `S/NC Evidence / Implementation` (verified real repo paths/endpoints/runbooks — no stale or nonexistent paths), and `Pickup / Reopen Trigger or Ongoing Cadence` (explicit trigger for every deferred, pending, or N/A control, and explicit maintenance/review cadence for active controls).
- A3. Accurately reflect all shipped Wave 1 and Wave 2 work on `main` (including CAN-SPAM postal footer, edge headers/`security.txt`, CI gitleaks/SBOM/pinned tags, `@axe-core/playwright` WCAG sweep + `/accessibility`, session revocation/PKCE/audit events, `/terms` + 18+ registration gate + `/privacy` retention & reset, TOTP MFA + `REQUIRE_ADMIN_MFA`, `docs/ops/` runbooks + `backup-postgres.sh`, Caddy log filter + HIBP check, daily retention purges, self-service DSAR export/deletion + `privacy_requests`, WebVTT captions + Vidstack `<Track>`, and `/dmca` + DMCA §512 takedown/counter-notice/strike workflow), while honestly marking remaining gaps (`Partial — Deferred` for ClamAV `tusd` malware scan + isolated `storage.s-nc.org` media origin, shared multi-host rate limiter, audio transcripts; `Partial — Operator Pending` for live Copyright Office DMCA registration, PCI ASV onboarding + Stripe SAQ A/AOC archival, live Proxmox/Loki LXC provisioning, production env configuration, and live restore drills).
- A4. Link `docs/ops/compliance-control-register.md` from `README.md` (Operations Runbooks table) and `docs/ops/data-and-log-inventory.md`; keep zero `.work/` item paths or NextUp item IDs anywhere in standing docs; pass `python3 scripts/check-doc-links.py` and an automated 154-ID bijection verification script.
