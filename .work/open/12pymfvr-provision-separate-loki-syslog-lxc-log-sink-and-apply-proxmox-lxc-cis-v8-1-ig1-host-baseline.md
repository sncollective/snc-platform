---
id: "12pymfvr-provision-separate-loki-syslog-lxc-log-sink-and-apply-proxmox-lxc-cis-v8-1-ig1-host-baseline"
title: "Provision separate Loki/syslog LXC log sink and apply Proxmox/LXC CIS v8.1 IG1 host baseline"
created: "2026-12-28T20:32:49Z"
updated: "2026-12-28T20:32:49Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Follow `docs/ops/host-hardening-and-log-shipping.md` on the production Proxmox host and LXCs to provision a logically separate append-only Loki/syslog LXC receiving Caddy/API/PostgreSQL logs via Promtail with drop/tamper alerts, and complete the CIS v8.1 IG1 host hardening checklist.

## Done when

- Separate log-sink LXC receives live Caddy, API, and PostgreSQL logs with alert rule tested.
- CIS v8.1 IG1 host hardening pass is completed and dated in `docs/ops/access-and-vendor-register.md`.
