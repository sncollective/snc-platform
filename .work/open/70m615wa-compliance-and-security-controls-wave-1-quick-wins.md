---
id: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
title: "Compliance and Security Controls — Wave 1 Quick Wins"
created: "2026-12-28T05:33:06Z"
updated: "2026-12-28T05:33:06Z"
workflow: "dev"
surfaces: ["api","ui","code","docs","e2e","schema"]
stage: "coordinating"
release: "0.5.0"
kind: "epic"
domain: ["ops","identity","community","design-system"]
---
## Intent

Deliver Wave 1 high-impact / low-hanging controls from the Phase 2 triage of the Unified Compliance and Security Control Catalogue (`.research/studies/unified-compliance-and-security-control-catalogue.md`), moving S/NC from 38 to 95 of 154 controls satisfied (with 26 confirmed N/A and 33 parked in Wave 2 feature-gated backlog items) while `0.5.0` release (`npw6hzvb`) is held.

## Operator Decisions Captured (2026-12-27)

- **Age policy:** **18+ for accounts now** (public browsing stays open; neutral 18+ confirmation at registration and 18+ eligibility in `/terms`), while preserving the architectural and policy path to relax to **13+ with parent/guardian supervision + Colorado Minors DPA** later without rework.
- **N/A baseline (26 controls retired with reopen triggers):** PCI embedded iframes (`CTL-PLT-03/04`, redirect-only Checkout), COPPA child-directed machinery (`CTL-MIN-02..09`, `CTL-VND-07`, contingent on 18+ policy), data sale/adtech/loyalty incentives (`CTL-TRAN-10`, `CTL-DATA-11/14`), non-essential cookie banners (`CTL-TRAN-07..09`), biometric templates & telecoms carrier breaches (`CTL-DATA-12`, `CTL-IR-08`), DMCA caching/search/higher-ed & indirect broker data (`CTL-PLT-12/18`, `CTL-TRAN-02`), WebRTC TURN (`CTL-INP-07`), and scale/B2B attestation gates (`CTL-GOV-04/07`, `CTL-DATA-13`).
- **CAN-SPAM postal address:** Wire configurable `ORGANIZATION_POSTAL_ADDRESS` into commercial email footers now (Wave 1).
- **Gate A (self-service DSAR JSON export & account deletion):** Deferred to Wave 2 backlog.

## Acceptance

- A1. All 8 Wave 1 children (`W1-1` through `W1-8`) close cleanly through NextUp checks and cross-family reviews:
  - `W1-1` (`by19m9mx`): CAN-SPAM postal address in commercial email footers.
  - `W1-2` (`san2bcj3`): Edge `COOP`/`CORP` headers, RFC 9116 `security.txt`, sanitized `/health/pdf`.
  - `W1-3` (`qvbmc26j`): CI `gitleaks`, CycloneDX SBOM, container tag pinning, prod deploy `validate-migrations`.
  - `W1-4`: Automated WCAG 2.2 AA `@axe-core/playwright` e2e sweep & `/accessibility` statement.
  - `W1-5`: Explicit password/session policy bounds, OAuth PKCE, auth audit events, `/settings` Sign-Out Everywhere.
  - `W1-6`: `/terms` (18+ policy + 13+ reserve path + DMCA repeat-infringer clause), neutral 18+ signup confirmation, `/privacy` retention/subprocessors/GPC polish + Reset Local Preferences.
  - `W1-7` (`kind=feature`): Opt-in TOTP MFA (`twoFactor`) with backup codes & optional admin enforcement (`design-review`, `security`, `integration`).
  - `W1-8` (`q87ft9bs`): Standing `docs/ops/` runbooks (backup/DR, IR, access/vendor register, data/log inventory) + `scripts/ops/backup-postgres.sh`.
- A2. Wave 2 Gates A–D are durably parked in `.work/backlog/` with explicit activation gates so any handoff session has the complete Phase 2 arc.
