---
id: "bwah6wkr-schedule-production-backups-enable-encrypted-off-host-copies-and-complete-first-restore-drill"
title: "Schedule production backups, enable encrypted off-host copies, and complete first restore drill"
created: "2026-12-29T15:47:20Z"
updated: "2026-12-29T15:47:20Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Before relying on production data (`CTL-AVL-02`, `CTL-AVL-03`, `CTL-AVL-07` in `docs/ops/compliance-control-register.md`), follow `docs/ops/backup-and-recovery.md` to wire the live cron/systemd schedule for `scripts/ops/backup.sh`, enable encrypted off-host backup replication, and execute and log the first isolated restore drill including privacy deletion-ledger replay and measured recovery time.

## Done when

- Daily automated backup schedule and encrypted off-host replication are active in production.
- First isolated restore drill (with deletion-ledger replay and measured RTO/RPO) passes and is logged in the operations evidence store.
- `CTL-AVL-02`, `CTL-AVL-03`, and `CTL-AVL-07` in `docs/ops/compliance-control-register.md` are updated from `Partial — Operator Pending`.
