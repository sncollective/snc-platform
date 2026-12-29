# Host Hardening and Log Shipping

Standing production baseline for S/NC's Proxmox VE host and unprivileged LXC guests, the logically
separate Loki/rsyslog audit log sink, and the migration away from process-local API rate limiting.
Apply the baseline at provisioning, verify it after material changes, and record drift rather than
silently treating an example configuration as deployed proof.

CIS Controls v8.1 Implementation Group 1 (IG1) supplies the control baseline; it is not a
Proxmox-specific compliance certification. The host checklist operationalizes its secure
configuration, account/access, vulnerability, audit-log, and network safeguards for S/NC. Exceptions
enter the [risk register](data-and-log-inventory.md#risk-register) with an owner, compensating
control, and expiry.

## Deployment and evidence record

Create one restricted infrastructure record per Proxmox host and LXC with these fields. IP addresses,
credentials, and actual usernames stay in the password manager, not in this repository.

| Field | Entry |
|---|---|
| Hostname / Proxmox node / VMID or CTID / internal VLAN address | *record* |
| Role (edge, application, database, storage, streaming, log sink) | *record* |
| OS and Proxmox versions / kernel / container image or template | *record* |
| `unprivileged: 1` evidence and any granted capability/device/nesting exception | *record* |
| Service owner / access reviewer / last CIS v8.1 IG1 review | *record* |
| Firewall policy revision and last external/private reachability test | *record* |
| Package/image update channel and last/next patch window | *record* |
| Log source id, Promtail/rsyslog identity, last heartbeat and tamper test | *record* |
| Open exceptions and risk-register references | *record* |

## Proxmox VE and LXC CIS v8.1 IG1 checklist

### Identity, SSH, and privilege

- [ ] Use named Proxmox users and API tokens with MFA for interactive administration; reserve
  `root@pam` for break-glass work. Review `pveum user list` and `pveum token list` at the
  [quarterly access review](access-and-vendor-register.md#quarterly-access-review).
- [ ] Restrict Proxmox web management (`:8006`) and SSH to the management VLAN or a bounded
  administrative VPN. Neither is Internet-facing.
- [ ] On the host and every LXC, use individual SSH keys and disable password and keyboard-interactive
  authentication: `PasswordAuthentication no`, `KbdInteractiveAuthentication no`,
  `PermitEmptyPasswords no`, and `PermitRootLogin prohibit-password` (or `no` where root has no
  operational need). Root password authentication is never permitted. Validate a second
  administrative session before reloading SSH.
- [ ] Remove stale keys and disable unused/local accounts. Keep the deploy user's sudo limited to the
  existing unit-restart commands. Treat membership in `docker` as root-equivalent; the current tusd
  unit requires it, so no unrelated account receives that group.
- [ ] Create every LXC as unprivileged and retain `unprivileged: 1`. Do not add nesting, `keyctl`,
  capabilities, host devices, or host-path bind mounts without a documented need and risk exception.
  Run application processes as `snc`, not container root; do not install an SSH server in a guest
  whose only administration path is the Proxmox console.

### Software, updates, and service minimization

- [ ] Install only the role's required repositories and packages. Remove unused daemons, compilers,
  debugging agents, sample applications, and development credentials. List listening processes with
  `ss -tlnp` and reconcile each one with the approved role.
- [ ] Enable distribution unattended **security** updates on Debian-based LXC guests. Proxmox and host
  kernel updates follow the tested monthly maintenance window, with a snapshot/backup and explicit
  reboot decision; unattended package installation must not cause an unscheduled production reboot.
- [ ] Apply advisories within the [vulnerability remediation SLA](data-and-log-inventory.md#vulnerability-remediation-sla).
  Reboot or restart when the updated kernel/library requires it, and record completion rather than
  assuming a package install made the running process safe.
- [ ] Pin production container images to the explicit versions in their deployment definitions and
  record the resolved immutable digest at deployment. Never use `latest` or silently replace a pinned
  tag. The current source pins include PostgreSQL 16, SRS 6, Garage v2, tusd v2, imgproxy v3, and
  Caddy 2; review each update and roll back to the prior verified digest when necessary.
- [ ] Keep `APP_DIR/.env` root/service-user only at mode `0600`, Caddy and unit configuration
  root-owned, and secrets out of shell history, logs, image layers, and the repository. Development
  seed users, deterministic compose credentials, Mailpit, and e2e profiles are forbidden in
  production.
- [ ] Enable time synchronization on every host and verify it during review; authentication and log
  correlation depend on a common clock. Use persistent journald with the approved 90-day time limit
  in addition to the remote sink below.

### Network boundary

Use the Proxmox firewall and a guest firewall (`nftables`, or `ufw` where supported) with default-deny
inbound policy and explicit outbound flows. Assign one configuration owner per boundary; do not layer
unmanaged Proxmox, nftables, Docker, and ufw rules that contradict one another. Test from an actual
untrusted source, not only from the host itself.

| Source → destination | Allowed production flow |
|---|---|
| Internet → public edge | TCP 80/443 for Caddy; RTMP TCP 1935 only on the SRS ingest edge. Administrative and database ports are never public |
| Caddy edge → application LXC | `APP_IP:3000` (API) and `APP_IP:3001` (web SSR); tusd's published `:8070` for `/uploads/*` |
| Caddy edge → SRS LXC | TCP 8080 for HLS `/live/*.m3u8` playlists and `/live/*.ts` segments on `s-nc.tv` |
| Authorized internal callers → `APP_IP:3000` | Web SSR, tusd hooks, SRS callbacks, and Liquidsoap callbacks only. No direct public route |
| Application LXC / database administrator → PostgreSQL | TCP 5432 only from the API and the designated backup/admin source |
| Application LXC (API, tusd, imgproxy, Liquidsoap) → Garage S3 | TCP 3900 for the S3 API |
| Caddy edge → Garage S3 | TCP 3900 only for `storage.s-nc.org` raw-media GET/HEAD proxying; Garage remains otherwise internal |
| Application LXC → ClamAV LXC/container | TCP 3310 only from API upload workers; `clamd` is internal VLAN only and never public |
| Application LXC + admin VLAN → Garage admin | TCP 3903 only where the API's multipart cleanup or an administrator requires it; never through public Caddy |
| Application LXC → SRS API | TCP 1985 from the API only; public RTMP/HLS reachability does not imply API reachability |
| Liquidsoap → SRS | TCP 1935 for RTMP ingest |
| Application LXC → Liquidsoap Harbor | TCP 8888 from the API only |
| Admin VLAN → log-sink Grafana | TCP 3000 on the **log-sink** address only; this is unrelated to the API's port 3000 |
| Approved log sources → log sink | Loki push gateway TCP 443 (or internal 3100 behind that gateway) and mutually authenticated rsyslog TCP 6514 only from registered source addresses |

The production Caddy example overwrites API forwarding headers with its observed peer, but that does
not authenticate a caller that can bypass Caddy. If an external scan or review can reach
`APP_IP:3000`, Garage `:3903`, SRS `:1985`, or Grafana `:3000` from the Internet, close the network
path first and follow the exposure playbook in [incident-response.md](incident-response.md#garage-or-database-exposure).

### ClamAV and isolated raw-media origin enablement

The repository integration is opt-in; production activation requires both the daemon and the isolated
origin. Complete and record this checklist before opening public creator uploads:

- [ ] Run `clamd` in a dedicated unprivileged LXC or constrained container with **1–1.5 GB RAM**
  reserved for the engine and current signature database. Keep TCP 3310 on the internal VLAN and
  allow it only from the application LXC. Configure signature refresh without exposing the daemon's
  command socket to browsers or other tenants.
- [ ] Set `clamd.conf` `StreamMaxLength` to at least `CLAMAV_MAX_SCAN_BYTES` (the application default
  is 25 MiB), then set `CLAMAV_HOST`, `CLAMAV_PORT`, and a bounded `CLAMAV_TIMEOUT_MS`. Restart the
  API and exercise a clean and EICAR test upload. `upload_malware_scan_limit_misconfigured` means the
  daemon limit is too small; do not resolve it by silently allowing unscanned files. Files above the
  application limit remain deliberately ClamAV-skipped and rely on `ffmpeg` transcoding.
- [ ] Point `storage.s-nc.org` DNS at the public Caddy edge, replace `GARAGE_IP` in
  `deploy/Caddyfile.prod.example`, and enable the storage site block. Set the API and Web SSR
  `MEDIA_ORIGIN_URL=https://storage.s-nc.org` and a bounded `MEDIA_ORIGIN_SIGNED_TTL_SECONDS`.
  Keep Garage's admin API and direct S3 endpoint private; only Caddy's read-only GET/HEAD/OPTIONS
  path is public unless browser direct-to-S3 PUT is deliberately enabled with its documented CORS
  additions.
- [ ] Validate with `caddy validate --config deploy/Caddyfile.prod.example --adapter caddyfile`,
  then verify a private URL requires the API authorization gate and returns a short-lived `302`,
  anonymous media/caption fetches work from both `s-nc.org` and `s-nc.tv`, mutations return `405`,
  and access logs contain neither `Location` values nor live `X-Amz-*` credentials.

### Audit cadence

- **Monthly:** security-update status, running kernel, listening services, package/image versions and
  digests, disk capacity, journal persistence, and failed-login review.
- **Quarterly:** repeat this IG1 checklist, firewall ingress/egress tests from each relevant VLAN,
  privileged account/token reconciliation, exception expiry, and log-sink tamper/recovery tests.
  Record the reviewer and evidence locations in the access/compliance register.
- **On every material change:** review new ports, packages, capabilities, image tags/digests, secrets,
  log sources, and firewall rules before release. Any unexpected public administrative/origin port is
  a same-day finding, not an item deferred to the next quarterly review.
- **Annually:** restore/rebuild one representative unprivileged LXC from the approved template and
  verify that the documented baseline—not an undocumented live-host change—is sufficient.

## Separate log-sink architecture

The production logging baseline uses a **dedicated, unprivileged log-sink LXC**, logically separate
from the application, edge, and database LXCs. It runs Loki, Grafana on the internal VLAN, an
authenticated Loki push gateway, and optionally rsyslog as an independent append-only copy. Promtail
runs on each source host and ships over the internal VLAN using a source-specific identity.

```text
edge LXC       /var/log/caddy/access.log ─┐
app LXC        snc-api / snc-web /       │
               snc-tusd journals          ├─ Promtail + per-host push credential ─┐
database LXC   PostgreSQL journal/log ───┘                                      │
Proxmox/other  approved audit journals ─ rsyslog TLS (independent copy) ────────┤
                                                                                ▼
                                                   dedicated unprivileged log-sink LXC
                                                   ├─ authenticated push receiver
                                                   ├─ Loki (query only through Grafana/reader)
                                                   ├─ internal-only Grafana with MFA
                                                   ├─ rsyslog append-only spool
                                                   └─ append-only off-host/WORM archive
```

### Separation and immutability requirements

1. **Push-only source credentials.** An application or edge credential can submit logs to its own
   stream but cannot query other streams, change retention, delete logs, administer Grafana, or read
   the archive. Open-source Loki is not an authorization boundary by itself: place its push and query
   paths behind an authenticated gateway and firewall query access to Grafana/approved readers.
2. **Separate administrative credentials.** Log-sink OS, Loki storage, Grafana, and archive
   credentials are distinct from `APP_DIR/.env`, Garage application keys, and deploy credentials.
   Named reviewers use MFA. Destructive archive operations require a separate break-glass identity
   and a recorded two-person approval whenever two operators are available.
3. **Actual append-only storage.** Loki retention, file permissions, and Grafana roles alone are not
   immutability. Store Loki chunks and the rsyslog copy on a backend with tested object-lock/WORM or
   equivalent write-only retention, and send an append-only copy off-host under credentials absent
   from both the app and log-sink LXCs. If the selected object store cannot enforce that property,
   use a different archive target rather than claiming immutability.
4. **Contain the hypervisor risk.** Proxmox root can alter or destroy every local guest and disk.
   Off-host, separately credentialed retention is therefore required to survive Proxmox compromise;
   a second LXC alone protects against app-LXC compromise, not host compromise.
5. **Retain with purpose.** The normal log and immutable-copy window is 90 days unless the approved
   inventory records a shorter need. An incident hold extends only the relevant records; its release
   and eventual destruction are logged. Follow forensic capture and chain of custody in
   [incident-response.md](incident-response.md#forensic-preservation) before changing or restoring a
   source.
6. **Test the property.** Quarterly, prove that a source push credential cannot query or delete,
   ordinary log-sink administrators cannot rewrite the archived object, retention is enforced, and a
   stored record can be read back with its hash. An untested object-lock setting is not evidence.

### Source preparation and privacy

The sink receives personal data and must be in the log inventory and access review. Do not solve an
ingestion problem by collecting more content.

- Caddy writes JSON to `/var/log/caddy/access.log` with 100 MiB rotation and five retained files.
  The repository's `deploy/Caddyfile.prod.example` already configures Caddy's `format filter`
  encoder to delete `request>headers>Cookie`, `request>headers>Authorization`,
  `request>headers>X-Api-Key`, `resp_headers>Set-Cookie`, and `resp_headers>Location`, and to replace
  the `token`, `secret`, `code`, `X-Amz-Signature`, `X-Amz-Credential`, and
  `X-Amz-Security-Token` query parameters with `REDACTED`. Verify that this filtered Caddyfile is live on the
  edge host before enabling shipping. Non-redacted query parameters remain logged, so the file
  **and every shipped copy** still require TLS, push-only credentials, and tightly restricted read
  access. Never send it to a public debugging endpoint.
- API and web journals already use structured Pino redaction. Keep request query strings, raw Stripe
  payloads, passwords, session tokens, MFA secrets/codes, email content, and upstream response bodies
  out of logs. Do not lower SRS's `warn` level: its callback URL carries a secret.
- PostgreSQL uses no statement logging or audit extension. Ship its server error/connection/lock log,
  not queries or query parameters. Constraint messages can contain row values, so database-log read
  access remains restricted.
- A local Promtail positions file and bounded rsyslog disk queue cover a temporary outage; they do
  not make an uncompromised source trustworthy. Run Promtail with only the journal/file read groups
  it needs, protect positions and credentials from other users, and monitor local queue growth.

### Promtail configuration pattern

Deploy configuration through root-owned files and pin a supported Promtail release. Replace the host
names and credential paths per source. The following fragments illustrate the three required source
classes; the `journal` scraper requires Promtail's journal support and access to the systemd journal.

```yaml
# Edge LXC: Caddy JSON access file
clients:
  - url: https://logs.internal/loki/api/v1/push
    basic_auth:
      username: promtail-edge
      password_file: /etc/promtail/push-password
    tls_config:
      ca_file: /etc/promtail/internal-ca.crt
positions:
  filename: /var/lib/promtail/positions.yaml
scrape_configs:
  - job_name: caddy
    static_configs:
      - targets: [localhost]
        labels:
          job: caddy
          host: edge
          __path__: /var/log/caddy/access.log
```

```yaml
# Application LXC: only the production S/NC units
clients:
  - url: https://logs.internal/loki/api/v1/push
    basic_auth:
      username: promtail-app
      password_file: /etc/promtail/push-password
    tls_config:
      ca_file: /etc/promtail/internal-ca.crt
positions:
  filename: /var/lib/promtail/positions.yaml
scrape_configs:
  - job_name: systemd-snc
    journal:
      json: false
      max_age: 12h
      labels:
        job: systemd
        host: app
    relabel_configs:
      - source_labels: [__journal__systemd_unit]
        regex: (snc-api|snc-web|snc-tusd)\.service
        action: keep
      - source_labels: [__journal__systemd_unit]
        target_label: unit
```

With `json: false`, Promtail passes each raw Pino JSON journal `MESSAGE` to Loki. The
`AuthAndMfaFailureSpike` rule's `| json` stage then parses the `event` field directly.

```yaml
# Database LXC running PostgreSQL under systemd
scrape_configs:
  - job_name: postgresql
    journal:
      json: false
      max_age: 12h
      labels:
        job: postgresql
        host: database
    relabel_configs:
      - source_labels: [__journal__systemd_unit]
        regex: postgresql.*\.service
        action: keep
      - source_labels: [__journal__systemd_unit]
        target_label: unit
```

For PostgreSQL in a container, ship that container's PostgreSQL stderr through the container runtime's
journal source, or deliberately configure PostgreSQL's logging collector and scrape only its
`/var/log/postgresql/` text files. Do not enable statement logging, and do not scrape both paths
without a deduplication rule. Validate that Caddy rotation preserves the current-file tail and that
no compressed archive is repeatedly re-ingested.

Where rsyslog is used, enable `imjournal` with a persistent state file, the same unit allowlist, a
bounded persistent queue, and `omfwd` over TLS 6514 with server-certificate verification and a
source client certificate. The receiving rules write by source/date to append-only files and export
them to the separate archive. Keep its credentials independent of Promtail so one client compromise
cannot suppress both paths.

### Alerts and response

Run these as Loki/Grafana alert rules with a notification path tested quarterly. Thresholds are the
initial production baseline; tune only with a written reason and retained comparison, never by
silencing an unresolved gap. `host` and `unit` are approved low-cardinality labels. Keep user ids and
IP addresses as parsed log fields, not permanent Loki stream labels.

```yaml
groups:
  - name: snc-log-integrity
    rules:
      # A heartbeat unit emits one harmless record per minute on each source host.
      - alert: LogHeartbeatMissing
        expr: absent_over_time({host="app", unit="snc-log-heartbeat.service"}[5m])
        for: 5m

      # Prometheus scrapes Promtail's own metrics as well as Loki receiving logs.
      - alert: PromtailDroppedEntries
        expr: sum by (instance) (increase(promtail_dropped_entries_total[5m])) > 0
        for: 5m

      # The log-sink audit gateway emits JSON action fields for administrative operations.
      - alert: AuditLogDestructiveAction
        expr: sum(count_over_time({job="log-sink-audit"} | json | action=~"delete|retention_change|config_change"[1m])) > 0

      # Initial aggregate burst threshold for auth and MFA failures.
      - alert: AuthAndMfaFailureSpike
        expr: sum(count_over_time({unit="snc-api.service"} | json | event=~"auth_failure|auth_login_failed|mfa_failed"[5m])) > 50
        for: 5m
```

Deploy one heartbeat rule per source host, plus `up{job="promtail"} == 0` for scrape failure and an
alert when rsyslog/Loki disk queues approach capacity. Add a Caddy/API 5xx spike rule only after
measuring the normal baseline; it complements rather than replaces ingestion monitoring.

- A missing heartbeat, dropped entries, or repeated timestamp gap triggers investigation within 30
  minutes. Check source health, Promtail/rsyslog service state, positions/queue growth, VLAN and TLS
  connectivity, gateway rejection, sink capacity, and clock synchronization. Preserve the local
  journal before restarting a suspicious source.
- An unexpected delete/retention/configuration action, use of a source credential for query/delete,
  or simultaneous multi-host gap is at least SEV-2. Declare through the incident runbook, revoke the
  affected push identity, preserve the off-host copy, and rebuild a compromised source instead of
  trusting its denial.
- Auth/MFA bursts are correlated by path, account/user id where legitimately logged, canonical client
  address, user agent, and Caddy source. Rotate/revoke only after evidence capture and identity
  verification; do not publish the raw alert externally.
- Close the event only after a canary record is visible in Loki and the append-only archive, delayed
  records have drained without duplication, and the gap is annotated in the audit timeline.

## Shared or edge rate-limiter migration

The current `rateLimiter()` in `apps/api/src/middleware/rate-limit.ts` uses a per-process `Map` of
per-IP counters, fixed reset windows, and periodic cleanup. Buckets disappear on restart, and each
API replica owns a separate full allowance. The strict, scoped, upload, OAuth, chat, invite, and SRS
limits therefore describe one process—not a global deployment budget. Headerless internal callers
share the deliberate `unknown` bucket as described in [auth.md](../auth.md#client-ip-proxies-and-the-ssr-boundary).

### Mandatory migration triggers

- **Before a second API replica or load-balanced rollout.** Do not scale first: N processes can give
  a client approximately N times the intended allowance and inconsistent `Retry-After` behavior.
- **Before adding a CDN, another edge, or another proxy hop**, unless its client-IP trust chain and
  rate-limit ownership have been explicitly redesigned. Never switch to attacker-controlled
  forwarding headers to make buckets look consistent.
- **On observed distributed abuse**, IP rotation, restart evasion, materially different counts across
  processes, or repeated exhaustion of shared NAT/`unknown` buckets. A shared per-IP store helps
  consistency but does not by itself stop a botnet; add edge/global and account-level controls.
- **When SLOs require counters to survive deploys/restarts**, per-account limits are needed, or an
  incident shows process-local limits are not an enforceable abuse boundary.

### Target architecture and rollout

1. **Absorb volumetric abuse at the edge.** Use a vetted, pinned Caddy module or the selected
   CDN/WAF's rate-limiting capability for connection/request floods and broad global/IP rules. The
   stock production Caddyfile shown in this repository has no rate-limit directive; do not assume
   core Caddy supplies one. Edge keys derive from Caddy's observed peer, not a client-supplied
   header, and private origin firewalling remains mandatory.
2. **Keep application semantics in a shared atomic store.** Prefer Redis with an atomic script for
   counter increment, window expiry, and `Retry-After`; a transactional PostgreSQL fixed-window
   upsert is an acceptable evaluated alternative that avoids new infrastructure but must not let an
   attack exhaust the primary database. Key by route class + canonical IP, plus authenticated user
   id for account-specific limits. Never key on email or raw session tokens.
3. **Define availability behavior.** Use a bounded timeout, metric, and alert on store failure.
   Strict authentication/MFA and sensitive mutations fail closed; a low-risk read may use a
   documented conservative fallback. Never respond to a Redis/PostgreSQL outage by silently allowing
   unlimited auth attempts. Time and expiry use the shared service's consistent clock.
4. **Preserve the existing route policies.** Migrate strict auth, general auth, OAuth start/callback,
   invite, unsubscribe, upload, chat, Studio, SSE, and SRS limits, together with mailing-list
   subscribe/confirm (`mailing-list.routes.ts`), public join (`join.routes.ts`), press PDF
   (`press.routes.ts`), Bandsintown save/sync (`bandsintown.routes.ts`), and photo-treatment
   dispatch (`photo-treatment.routes.ts`), with their current production/e2e separation. Production
   must continue to reject the e2e profile. Authorized SRS callbacks and direct SSR calls need
   explicit machine/internal budgets rather than being mistaken for public clients.
5. **Prove before enforcement.** Run shared counters in shadow mode and compare against local
   decisions, then test two API replicas against the same limit, restart persistence, expiry,
   `Retry-After`, store outage, NAT behavior, `unknown` internal calls, and distributed IPs. Retire
   the local counter only after the shared/edge decision is consistently enforced and logged.

Record the selected owner (edge, shared application store, or both), limits, failure mode, metrics,
and review date in the infrastructure record. Edge limiting and shared application limiting are
complementary: the former drops cheap floods; the latter preserves authentication and business-rule
semantics.

## Control evidence

| Control | Evidence produced by this runbook |
|---|---|
| CTL-CFG-01/06 | Per-host approved baseline, unprivileged-LXC proof, package/service inventory, pinned tags/digests, patch and drift records |
| CTL-CFG-05 | Default-deny authorized-flow table and quarterly public/private reachability tests |
| CTL-LOG-01/04 | Source catalogue, 90-day schedule, per-source push identities, separate administration, WORM/archive verification, and tamper tests |
| CTL-LOG-05 | Heartbeat/drop/destructive-action/auth-MFA alert rules, quarterly notification tests, and incident links |
| CTL-CHG-02/05 | Change-driven hardening review, vulnerability remediation, exceptions, and rollback evidence |
| CTL-AC-01/04 | Named host/log-sink access, root-equivalent group control, source-specific credentials, and quarterly review |
