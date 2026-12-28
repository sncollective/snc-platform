---
id: "q87ft9bs-author-standing-security-and-operations-runbooks-in-docs-ops-with-postgres-backup-script"
title: "Author standing security and operations runbooks in docs/ops with Postgres backup script"
created: "2026-12-28T05:30:44Z"
updated: "2026-12-28T05:33:29Z"
workflow: "dev"
tags: ["review"]
surfaces: ["docs","code"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["ops"]
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
---
## Intent

Establish concise, S/NC-accurate standing security, governance, and operations runbooks under `docs/ops/` plus a tested PostgreSQL backup script (`scripts/ops/backup-postgres.sh`), closing the NIST CSF 2.0 / SP 800-53r5 / NIST Privacy Framework 1.1 / SOC 2 operational documentation and evidence-generation controls (`CTL-GOV-*`, `CTL-INV-*`, `CTL-AC-01/04/05/06`, `CTL-CRY-02`, `CTL-LOG-01/06/07`, `CTL-CHG-06`, `CTL-AVL-*`, `CTL-IR-*`, `CTL-VND-01..06`).

## Acceptance

- A1. Create four standing current-state operational documents under `docs/ops/` (zero `.work/` references or work-item IDs; accurate to S/NC's actual Proxmox/LXC, Caddy, PostgreSQL, Garage S3, SRS, Liquidsoap, Forgejo, Stripe, SMTP stack documented in `docs/architecture.md`):
  1. `docs/ops/backup-and-recovery.md` — explicit RPO/RTO targets, PostgreSQL + Garage S3 + config backup procedures, credential protection, pre-use backup integrity check, and a repeatable isolated restore-test log template (explicitly covering post-restore deletion re-application so restored backups never resurrect deleted PII).
  2. `docs/ops/incident-response.md` — named operational roles (Commander, Containment, Evidence/Forensics, Communications), severity classification (`SEV-1`..`SEV-4`), concrete playbooks (account takeover, malicious upload, Garage/DB exposure, Stripe webhook compromise, SMTP abuse, host loss), forensic preservation, breach-assessment & 72-hour notification evaluation tree (GDPR Art. 33/34, Colorado breach law C.R.S. § 6-1-716), and post-incident review template.
  3. `docs/ops/access-and-vendor-register.md` — inventory of privileged human & service accounts across all layers (Proxmox, LXCs, PostgreSQL, Garage, Forgejo/CI, PM2, Stripe, DNS, SMTP, app admin), quarterly access review & immediate offboarding/revocation checklist, physical access notes, and a structured Third-Party / Subprocessor Register (criticality, data received, DPA/contract status, AOC/security evidence date, incident contact, offboarding path).
  4. `docs/ops/data-and-log-inventory.md` — RoPA-ready personal-data inventory (category, purpose, lawful basis, storage table/location, retention period/criteria, deletion path, external recipients), per-layer log inventory (Caddy, `@snc/api`, `@snc/web`, PostgreSQL, Garage, SRS, Liquidsoap, PM2, Proxmox: events, format, location, access, retention, redaction), cryptographic/key rotation inventory, vulnerability remediation SLA windows (Critical/High/Medium/Low), risk register, DSAR request/appeal log template, and annual policy/control review cadence.
- A2. Create `scripts/ops/backup-postgres.sh` (safe `set -euo pipefail`, `umask 077`, supports `DATABASE_URL` or `PG*` env vars without printing credentials, writes compressed custom-format dump + `.sha256` checksum, verifies archive integrity via `pg_restore --list`, optional `--retain-days N` pruning, `--dry-run` mode) and add automated unit tests in `scripts/tests/backup-postgres.test.ts` (run via `bun run test:scripts`).
- A3. Link all four `docs/ops/*.md` runbooks from `README.md` with valid file-relative links; confirm `python3 scripts/check-doc-links.py` and `bun run test:scripts` pass cleanly.
