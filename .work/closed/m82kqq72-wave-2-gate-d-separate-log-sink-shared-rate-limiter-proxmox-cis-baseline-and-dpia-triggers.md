---
id: "m82kqq72-wave-2-gate-d-separate-log-sink-shared-rate-limiter-proxmox-cis-baseline-and-dpia-triggers"
title: "Wave 2 Gate D: Separate log sink, shared rate limiter, Proxmox CIS baseline, and DPIA triggers"
created: "2026-12-28T05:35:12Z"
updated: "2026-12-28T21:04:59Z"
workflow: "dev"
surfaces: ["code","docs"]
stage: "done"
kind: "epic"
domain: ["ops"]
---
## Intent

Wave 2 Gate D (scale & host operational assurance) from `.research/studies/unified-compliance-and-security-control-catalogue.md` (`CTL-CFG-01, 06`, `CTL-LOG-04, 05`, `CTL-CHG-07`, `CTL-AUTH-04` L2): ship Caddy/API/Postgres logs to a logically separate immutable log sink (Loki/syslog LXC) with tamper alerts, move rate limiting to a shared or edge store, apply CIS v8.1 IG1 host baselines across Proxmox/LXCs, evaluate HIBP breached-password checks, and establish DPIA/Colorado risk-assessment triggers (including a Minors DPA if relaxing the 18+ account policy to 13+ later).

## Acceptance

- A1. Caddy access logs filter cookies, auth headers, and signed query tokens; `deploy-demo.yml` pins container image tags; opt-in HIBP k-anonymity breached-password check ships with hermetic unit tests.
- A2. Standing runbooks publish DPIA / Colorado risk-assessment & Minors DPA triggers and Proxmox/LXC CIS v8.1 IG1 + separate immutable Loki/syslog log-sink + shared rate-limiter architecture, with live host work tracked in a companion operator task.
