# Backup and Recovery

Standing procedure for backing up the S/NC platform — PostgreSQL, Garage S3, and the
configuration and secrets the services run from — and for restoring them without bringing
deleted personal data back. The platform's service topology is in
[architecture.md](../architecture.md); this runbook covers only backup and restore.

## Recovery objectives

| Asset | Backup | Frequency | RPO | RTO |
|---|---|---|---|---|
| PostgreSQL (application tables + `pgboss` schema) | Compressed custom-format dump plus checksum, `scripts/ops/backup-postgres.sh` | Daily | 24 hours | 4 hours |
| Garage `snc-storage` bucket (uploads, media, playout renditions, photo artifacts) | Object sync with a read-only key to off-host storage | Daily | 24 hours | 8 hours |
| Garage metadata (`/var/lib/garage/meta`) and `garage.toml` | Filesystem snapshot of the Garage node | Daily | 24 hours | 8 hours |
| Application configuration and secrets (`APP_DIR/.env`, Caddyfile, systemd units, `srs.conf`) | Encrypted copy in the password manager | On every change | 0 (change-driven) | 2 hours |
| Forgejo (repositories, Actions secrets, runner registration) | Forgejo's own dump, plus every secret mirrored in the password manager | Weekly | 7 days | 8 hours |
| Proxmox host configuration (`/etc/pve`) and LXC/VM images | Proxmox backup (`vzdump`) to the backup storage | Per the host's schedule, at least daily | 24 hours | 8 hours |
| External services (Stripe, Shopify, OAuth applications, DNS, SMTP relay) | Exports and configuration records in the password manager | Quarterly | — | 2 hours |

Two properties of these targets are load-bearing:

- **There is no continuous WAL archiving or point-in-time recovery.** A dump is a
  consistent snapshot of one instant; restoring it discards every write made after that
  instant, so the PostgreSQL RPO equals the dump interval. Point-in-time recovery is a
  rejected alternative for now: it needs a WAL archive store and a replication slot that
  fills the disk when the archiver stops, which is a worse failure mode for a single-node
  deployment than a daily dump.
- **Stripe is the system of record for payments.** Subscription and contribution rows can
  be rebuilt from Stripe after a restore (see [Restore procedures](#restore-procedures));
  content, accounts, consent records and Studio inquiries cannot be rebuilt from anywhere
  but the dump.

The objectives are reviewed annually and after any incident that used them.

## What is backed up, and what is not

| Store | Backed up | Not backed up | Why |
|---|---|---|---|
| PostgreSQL | Every table in every schema, roles' ownership and ACLs, including `pgboss.job` | Nothing | `pg_dump --format=custom` of the whole database |
| Garage | Every object in the `snc-storage` bucket: `content/`, `playout/`, photo artifacts, creator images, the transient `tus/` prefix | imgproxy derivatives | Derivatives are rendered on request from bucket objects and carry a one-year cache header; they are regenerated, not restored |
| Liquidsoap | Nothing | `playout.liq` | The API regenerates it from database state on every structural change and restarts the container to load it |
| Logs | Nothing operationally required | Caddy, journald, PM2 logs | Logs are evidence, not state; preserve them per [incident-response.md](incident-response.md) when an incident is declared |
| Local media temp dir (`MEDIA_TEMP_DIR`, default `/tmp/snc-media`) | Nothing | In-flight transcode files | Deleted by the job's `finally` block; a restore re-runs failed jobs |

## PostgreSQL backups

`scripts/ops/backup-postgres.sh` writes one dump and one checksum sidecar into its
output directory and verifies both before it exits 0:

1. `pg_dump --format=custom` — a compressed, selectively restorable archive — into a
  `.partial` file that is renamed only when `pg_dump` succeeds.
2. A `.sha256` sidecar holding the digest and the bare file name, so the pair keeps
  verifying after it is copied elsewhere.
3. `sha256sum --check` against the sidecar, then `pg_restore --list`, which parses the
   archive's table of contents. A dump that fails either step is deleted; an unverified
   file is never left behind.
4. With `--retain-days N`, dumps and sidecars older than `N` whole days are removed.

Files are created `0600` under `umask 077` and the output directory is created `0700`,
because a dump holds every table: password hashes, session and OAuth tokens, email
addresses, free-text inquiries and chat. `--dry-run` prints the connection method, the
target paths and the prune list, and writes nothing. The script never prints `DATABASE_URL`
or `PGPASSWORD`; on success its only standard output is the path of the dump.

### Connection

The script takes the database from `DATABASE_URL` (passed to `pg_dump` as `--dbname`) or
from the standard `PG*` variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`,
`PGDATABASE`, `PGSERVICE`, `PGSERVICEFILE`). `DATABASE_URL` wins when both are set. A
`--dbname` argument is visible in the process list to every local user while the dump runs,
so on a shared host use `PG*` variables or `~/.pgpass` with a dedicated least-privilege
role rather than the application's connection string:

```sql
-- PostgreSQL 14+: read-only access to every table and schema, which is all pg_dump needs.
CREATE ROLE snc_backup LOGIN PASSWORD '<generated>';
GRANT pg_read_all_data TO snc_backup;
```

### Running it

On the application host, loading the environment the same way the deploy workflow does:

```bash
set -a; . /opt/snc/platform/.env; set +a
bash scripts/ops/backup-postgres.sh --output-dir /var/backups/snc/postgres --retain-days 14
```

Or from a scheduled unit, with the backup role above in `~/.pgpass`:

```ini
# /etc/systemd/system/snc-backup-postgres.service
[Service]
Type=oneshot
User=snc-backup
Environment=PGHOST=<db host> PGUSER=snc_backup PGDATABASE=<database>
ExecStart=/usr/bin/bash /opt/snc/platform/scripts/ops/backup-postgres.sh \
  --output-dir /var/backups/snc/postgres --retain-days 14
```

```ini
# /etc/systemd/system/snc-backup-postgres.timer — daily, outside the 03:00/04:00 maintenance jobs
[Timer]
OnCalendar=*-*-* 05:00:00
Persistent=true
[Install]
WantedBy=timers.target
```

Retention: dumps stay 14 days on the host where they were taken; one encrypted copy of each
day's dump goes off-host and is destroyed after 90 days. Both windows are deliberate — a
dump is a complete copy of the personal data at that instant, so every retained dump is a
liability with an expiry, and the [deletion ledger](#post-restore-deletion-re-application)
is what keeps an old dump from undoing an erasure when it is restored.

## Garage S3 backups

The platform bucket is `snc-storage` in development and in the API's repository defaults;
the deployed name is the `S3_BUCKET` secret. Service-specific fallbacks are not uniform — the
compose tusd service falls back to `snc-uploads` — so confirm every writer's effective bucket
before backing it up. Object data and Garage's own metadata are separate backups; both are
needed to restore the storage service.

- **Objects.** Sync the bucket with a dedicated read-only key
  (`garage key create snc-backup`, then `garage bucket allow --read snc-storage --key
  snc-backup`), never the application's read-write key:

  ```bash
  AWS_ACCESS_KEY_ID=<backup key id> AWS_SECRET_ACCESS_KEY=<backup secret> \
    aws --endpoint-url http://<garage host>:3900 s3 sync s3://snc-storage \
    /var/backups/snc/garage/snc-storage --delete
  ```

  Record `garage bucket info snc-storage` (object count and bytes) beside the sync and
  compare it with the destination (`aws s3 ls --recursive --summarize` or `du`) before the
  copy is accepted; a sample of objects is compared by `ETag`/checksum each quarter.
- **Metadata.** The bucket sync does not contain the cluster layout, bucket and key
  definitions, or block index: those live in `/var/lib/garage/meta` (LMDB in the
  development `garage.toml`). Copy the directory with Garage stopped, or from a
  crash-consistent filesystem snapshot, together with `garage.toml` — its `rpc_secret` and
  `admin_token` are part of the node's identity and must come back unchanged. After a
  metadata restore, run `garage repair` and confirm `garage status`, `garage bucket list`
  and `garage key list` show the expected entries before the API is pointed at the node.

## Configuration and secrets backup

The application host's `APP_DIR/.env` (default `/opt/snc/platform/.env`) is the live
secret store for the running services: the deploy workflow merges its environment patch
into it and every systemd unit reads it through `EnvironmentFile`. It holds
`DATABASE_URL`, `BETTER_AUTH_SECRET`, the S3 and Garage admin credentials, the imgproxy
signing pair, the Stripe, Shopify, SMTP and OAuth credentials, and every service-to-service
shared secret. Copy it — encrypted, into the password manager — on every change, together
with:

- the host's Caddyfile, `snc-api.service`, `snc-web.service`, `snc-tusd.service` units and
  any sudoers entries the deploy user depends on (the unit templates are in `deploy/`);
- `srs.conf` and the SRS stream key; `garage.toml`; the Liquidsoap environment
  (`PLAYOUT_STREAM_KEY`, `PLAYOUT_CALLBACK_SECRET`, the S3 credentials it reads playout
  media with);
- the Forgejo repository and environment secrets and variables the deploy workflows read
  (`.forgejo/workflows/deploy-prod.yml` and `deploy-demo.yml` name every one of them), the
  runner registration token, and the Forgejo instance's own backup;
- the Proxmox host: `/etc/pve`, the backup job definitions, and the storage definitions;
- the external dashboards: Stripe webhook endpoint and API keys, Shopify Storefront token,
  the Google, Apple, Twitch, YouTube and (if enabled) Mastodon applications, the DNS
  records, the SMTP relay account, and the Bandsintown application key.

Rejected alternative: a plain copy of `.env` on the same host or in a git repository. The
pre-commit gitleaks hook would catch a committed secret, but the file's whole content is
secret, so its only resting place is an encrypted store.

## Credential protection

- Dumps and Garage syncs contain personal data at rest and are not encrypted by the
  script: they rely on the `0700`/`0600` modes and on the host's disk protection. Encrypt
  before anything leaves the host (`age -r <recipient>`, `gpg -e`, or an encrypted
  volume), and store the decryption key separately from the backups.
- A backup host is a privileged position: it holds every secret the dump contains and the
  read-only Garage key. Grant it to named operators only, and review it in the
  [quarterly access review](access-and-vendor-register.md#quarterly-access-review).
- The encryption keys that protect data *inside* the dump must be backed up with it, or the
  restored rows are unreadable: `SIMULCAST_ENCRYPTION_KEY` seals every simulcast stream
  key, `BANDSINTOWN_ENCRYPTION_KEY` (or its derivation from `SIMULCAST_ENCRYPTION_KEY`)
  seals every stored Bandsintown key, and `BETTER_AUTH_SECRET` signs sessions and derives
  the unsubscribe and confirmation-token keys. The [cryptographic inventory](data-and-log-inventory.md#cryptographic-and-key-inventory)
  lists each one with its rotation impact.
- Never restore a dump onto a host that can reach the production SMTP relay, Stripe
  webhook secret, or Garage with the application's read-write key; see the drill rules
  below.

## Restore procedures

### PostgreSQL

1. **Stop the writers.** `sudo systemctl stop snc-api` stops the API and, with it, every
   pg-boss worker. Stop `snc-web` as well so the site fails cleanly rather than serving
   errors from a half-restored database; put up the maintenance response if the outage
   will be long. tusd may keep running: its hooks fail harmlessly while the API is down.
2. **Verify the dump before use.** `sha256sum --check <dump>.sha256`, then
   `pg_restore --list <dump> > /dev/null`. Do not skip this because the backup script
   already did it at write time; storage bits rot.
3. **Restore into a new database**, never over the live one:
   ```bash
   createdb --owner=<app role> snc_restore
   pg_restore --exit-on-error --jobs=4 --dbname=snc_restore <dump>
   ```
   The dump carries ownership and ACLs for the application's role, so the restore target
   must have that role. If it does not, add `--no-owner --no-privileges` and re-grant
   afterwards.
4. **Apply migrations newer than the dump.** Drizzle records applied migrations in the
   database, so this applies only what is missing:
   `DATABASE_URL=<url of snc_restore> bun run --filter @snc/api db:migrate`.
5. **Swap names with no connections open.** `ALTER DATABASE <live> RENAME TO
   snc_pre_restore_<stamp>; ALTER DATABASE snc_restore RENAME TO <live>;` keeps the
   pre-restore database for comparison until the restore is validated.
6. **Re-apply erasures made after the dump** — see the next section — then start
   `snc-api` and `snc-web` (`sudo systemctl start snc-api snc-web`).
7. **Validate.** `GET /health` and `/api/health` are liveness probes that return
   `{"status":"ok"}` without touching the database, so prove the database with real reads:
   sign in, load `/admin`, open a creator page with media, and compare row counts of the
   principal tables with the pre-restore database. Reconcile `user_subscriptions` and
   `founder_contributions` with Stripe: re-send the webhooks for the gap window from the
   Stripe dashboard (the handler deduplicates by `payment_events.id`, so a re-sent event
   is applied once).
8. **Close out.** Drop `snc_pre_restore_<stamp>` and the dumps older than the retention
   window once validation is signed off; both are copies of personal data with an expiry.

### Garage

Restore `garage.toml` and `/var/lib/garage/meta` first, run `garage repair`, confirm the
layout, buckets and keys, then sync the object copy back into `snc-storage` with the
application's key. The database's `media_key`, `thumbnail_key` and rendition keys are
only meaningful with the objects in place; a restore of the two from different instants
leaves rows that point at missing objects, which surface as failed media reads rather than
errors at restore time.

### Configuration

Restore `.env` and the host files from the password manager to the same paths, restart the
units, and run a deploy of the current release: the workflow re-merges its environment
patch, which brings any key it manages back to the value in Forgejo.

## Post-restore deletion re-application

A backup is a snapshot from before every erasure that followed it. Restoring one — in a
drill or for real — brings back every account, mailing-list subscriber, Studio inquiry and
queued `notification/send` payload that was deleted since, and rolls back every unsubscribe
and consent withdrawal. Restored data must therefore never serve traffic or send mail until
the deletions after the dump's timestamp have been re-applied to it. The
[deletion ledger](data-and-log-inventory.md#deletion-ledger) in the data inventory is the
record that makes this possible; it is kept outside the database for exactly this reason.

For every ledger entry dated after the dump's timestamp, in order:

1. **Account erasures** — confirm the `users.id` is absent again; if the row is back,
   repeat the account-deletion steps of the privacy deletion runbook in
   [admin.md](../admin.md#privacy-deletion-and-export-runbook): resolve
   `content_asset_grants.granted_by_user_id`, drain or delete matching `pgboss.job` rows,
   then delete the user. `founder_contributions.user_id` returns to `NULL` only if the
   ledger records the contribution ids that were anonymized; otherwise re-null them by
   Stripe reference.
2. **Studio inquiry and mailing-list deletions** — delete the rows by the ledger's ids
   (`DELETE FROM studio_inquiries WHERE id = …`, `DELETE FROM mailing_list_subscribers
   WHERE id = …`; the latter cascades to its consent events).
3. **Unsubscribes and consent withdrawals** — re-run each one so the restored database does
   not email someone who opted out: `notification_preferences.enabled = false` for every
   event type on the `email` channel for each account, `mailing_list_subscribers.status =
   'unsubscribed'` with `unsubscribed_at`, and the matching `consent_log` and
   `mailing_list_consent_events` rows. The ledger records the user or subscriber id and
   the instant; the signed token itself is never kept.
4. **Revoked credentials** — stream keys (`stream_keys.revoked_at`), revoked sessions and
   OIDC tokens, and removed creator members that the ledger records come back valid in a
   restored dump. Re-revoke each one.

Verify with counts, not by eye: every ledger id must return zero live rows (or the
expected tombstone), and the drill log records the number of entries replayed per
category. A restore whose replay cannot be completed — the ledger is incomplete, or an
entry's id cannot be resolved — is a data-protection incident and goes through
[incident-response.md](incident-response.md) before the database is used.

## Isolated restore-test log

A restore drill proves the procedure, not just the dump. Run it quarterly at minimum, after
any migration that changes a cascade or a `NO ACTION` foreign key, and after any change to
the backup script. It restores into an isolated PostgreSQL — an LXC or VM on an admin
workstation, or a throwaway container — that cannot reach the production SMTP relay,
Stripe, or Garage with a read-write key. By default validate with SQL only. If the API is
booted against the restored copy to exercise real reads, it must run with `SMTP_HOST`
unset, `TEST_CONTROL_PROFILE=e2e` and `E2E_DISABLE_WORKERS=true` (the switch that keeps
pg-boss workers and playout startup off, which production refuses by construction), and no
service secrets.

Copy this template into the operations log, one row set per drill:

| Field | Value |
|---|---|
| Drill date / operator | |
| Dump file and SHA-256 | |
| Dump taken at (UTC) / PostgreSQL version of source and target | |
| `sha256sum --check` / `pg_restore --list` | pass / fail |
| Restore duration (RTO measured) and target | |
| Migrations applied after restore | count, names |
| Row counts: `users`, `sessions`, `creator_profiles`, `content`, `studio_inquiries`, `mailing_list_subscribers`, `payment_events`, `pgboss.job` | source vs restored |
| Reads verified (SQL, or booted API under the drill rules above) | |
| Deletion-ledger entries after the dump: accounts / inquiries / subscribers / withdrawals / revocations | count of each, and count re-applied |
| Ledger replay verification | every ledger id returns zero live rows: yes / no |
| Stripe reconciliation performed (drill: dry comparison only) | |
| Problems found and corrective actions (owner, due date) | |
| Sign-off | name, date |

A drill is complete only when every ledger entry was replayed and verified; a restore
that works but resurrects deleted rows has failed the drill.

## Control evidence

| Control | Evidence this runbook produces |
|---|---|
| CTL-AVL-02 (protected, maintained, tested backups) | The backup inventory and schedule above, dump file modes, the systemd timer, encrypted off-host copies |
| CTL-AVL-03 (restoration integrity) | `sha256sum --check` and `pg_restore --list` before use; the completed restore-test log |
| CTL-AVL-04 (contingency plan and recovery objectives) | The RPO/RTO table and the restore procedures |
| CTL-AVL-05 (recovery execution and closure) | The step-ordered restore procedure with its validation and close-out criteria |
| CTL-AVL-07 (timely restoration of personal data) | Measured restore duration in the drill log, the Garage object sync |
| CTL-LOG-07 (forensic integrity) | Checksummed dumps and the pre-restore database retained for comparison |
