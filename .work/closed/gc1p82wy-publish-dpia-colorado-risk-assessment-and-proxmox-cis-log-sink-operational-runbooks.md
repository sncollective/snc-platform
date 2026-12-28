---
id: "gc1p82wy-publish-dpia-colorado-risk-assessment-and-proxmox-cis-log-sink-operational-runbooks"
title: "Publish DPIA/Colorado risk-assessment and Proxmox CIS/log-sink operational runbooks"
created: "2026-12-28T20:32:29Z"
updated: "2026-12-28T21:04:46Z"
workflow: "dev"
surfaces: ["docs"]
stage: "done"
parent: "m82kqq72-wave-2-gate-d-separate-log-sink-shared-rate-limiter-proxmox-cis-baseline-and-dpia-triggers"
kind: "story"
domain: ["ops"]
---
## Intent

Publish standing operational and privacy governance runbooks for Wave 2 Gate D (`CTL-CFG-01, 06`, `CTL-LOG-04, 05`, `CTL-CHG-07`, `CTL-GOV-04`): DPIA / Colorado CPA Risk Assessment & Minors DPA triggers, plus Proxmox/LXC CIS v8.1 IG1 host hardening, logically separate immutable Loki/syslog log-sink shipping & tamper alerts, and shared/edge rate-limiter migration triggers.

## Acceptance

- A1. Publish `docs/ops/dpia-and-risk-assessments.md` covering GDPR Art. 35 DPIA and Colorado CPA Data Protection Assessment triggers, a concrete Minors DPA checklist required before ever relaxing the 18+ account policy to 13+, and review/sign-off retention.
- A2. Publish `docs/ops/host-hardening-and-log-shipping.md` covering the Proxmox/LXC CIS v8.1 IG1 baseline checklist, logically separate immutable Loki/syslog LXC architecture (Promtail config over Caddy/API/Postgres logs + tamper/drop alerting), and explicit triggers/architecture for moving rate limiting to a shared or edge store.
- A3. Link both runbooks from `README.md` and `docs/ops/access-and-vendor-register.md`, verify zero `.work/` references, and pass `doc-links`.
