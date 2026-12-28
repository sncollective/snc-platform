# Access and Vendor Register

Standing inventory of every privileged human and service account across the platform's
layers, the review and revocation procedures that keep it true, and the register of third
parties that receive personal data or run a critical function. Roles inside the
application are defined in [auth.md](../auth.md) and [admin.md](../admin.md); the
architecture's trust boundaries are in [architecture.md](../architecture.md).

The register is a living document: every row names where the secret lives and how the
access ends, so a reviewer can act on it without reading source. Values marked
*record* are to be filled at onboarding or at the next review; a row that still says
*record* after a quarterly review is a finding.

## Privileged access inventory

### Virtualization and hosts

| Access | Purpose | Holder | Credential and where it lives | Revocation path |
|---|---|---|---|---|
| Proxmox `root@pam` and any Proxmox user or API token (`pveum user list`, `pveum token list`) | LXC/VM lifecycle, storage, backups, host firewall | Operator; *record* any other | Password and tokens in the password manager. Container root on every LXC and VM console on every VM is reachable from here — this is the root of every other layer | `pveum token remove`, `pveum user delete`, remove the key from `/root/.ssh/authorized_keys` and `/etc/pve/priv/authorized_keys`, change the root password |
| Host SSH (Proxmox host and each LXC) | Shell on the host | *record* per host | SSH keys in the password manager; no passwords | Remove the key; `passwd -l` the account |
| Application host: `snc` (the `APP_USER` of the unit templates) | Owns `APP_DIR` and `.env`; runs `snc-api`, `snc-web`, `snc-tusd`; the deploy user over SSH (`PROD_DEPLOY_USER`, default `snc`); sudo limited to `systemctl restart snc-api` and `snc-web` through a `sudoers.d` entry; member of the `docker` group for the tusd unit | Operator (deploy key) | `PROD_SSH_PRIVATE_KEY` in the Forgejo repository secrets; the public half in the account's `authorized_keys` | Remove the key from `authorized_keys`, rotate the Forgejo key pair, re-issue to the replacement holder. `docker` group membership is root-equivalent on the host: grant it only because tusd runs as a Docker unit |
| Backup role on the database host (`snc_backup` in [backup-and-recovery.md](backup-and-recovery.md)) | Read-only dumps | The backup unit's service user | `~/.pgpass` of the service user; password in the password manager | `DROP ROLE snc_backup`; remove the file and the timer |
| Photo Worker host (isolated LAN LXC) | Runs the image-treatment worker behind the authenticated bridge | *record* | Host access in the password manager; the bridge secret is `PHOTO_WORKER_SECRET` | Revoke host access; rotate `PHOTO_WORKER_SECRET`; the API answers 503 while the URL is unset |

### Edge and application services

| Access | Purpose | Credential and where it lives | Revocation / rotation path |
|---|---|---|---|
| Caddy (systemd service on the edge host) | TLS termination, routing, security headers, client-IP canonicalization; admin API on `localhost:2019` reachable only by root on the host | Caddy's data directory holds the ACME account key and certificates; the Caddyfile is a root-owned file | Change the Caddyfile and `systemctl reload caddy`; revoke a leaked ACME key by recreating the account (new certificates are issued automatically) |
| `snc-api` process | Reads every secret in `APP_DIR/.env` | `EnvironmentFile=APP_DIR/.env` — kept mode `0600` and owned by `snc` | Restart after any change; rotate by editing `.env` and the matching Forgejo secret, then restarting |
| tusd (`snc-tusd.service`, Docker unit) | Writes `tus/` objects to Garage with the platform key; calls the API's hooks with `TUSD_HOOK_SECRET` on its command line | `S3_*` and `TUSD_HOOK_SECRET` from `.env`; the secret is visible in `docker inspect` and the unit's journal — keep both readable by `snc` and root only | Restart the unit; rotate `TUSD_HOOK_SECRET` (API refuses hooks without it in production) and the `S3_*` pair together |
| imgproxy | Renders derivatives from the platform bucket only; URLs signed in production | `GARAGE_IMGPROXY_*` (read-only bucket key) and `IMGPROXY_KEY`/`IMGPROXY_SALT` in the container environment | Rotate the signing pair (every previously signed URL dies); re-issue the read-only key with `garage key` |
| SRS | RTMP ingest on `1935` (public); HTTP API `:1985` and HLS `:8080` (internal only) | `SRS_CALLBACK_SECRET` in `srs.conf` and `.env`; `PLAYOUT_STREAM_KEY` for the playout publish | Rotate both secrets in `srs.conf` and `.env`, restart SRS and the API; keep `:1985` firewalled to the application host |
| Liquidsoap | Scheduled playout; Harbor control API on `:8888` | `PLAYOUT_CALLBACK_SECRET` (bearer), the platform `S3_*` key for playout media | Rotate in the container environment and `.env`, restart the container |

### Data stores

| Access | Purpose | Credential and where it lives | Review and revocation |
|---|---|---|---|
| PostgreSQL application role (the user in `DATABASE_URL`) | Owner of the application schema; the only role the API connects as | `DATABASE_URL` in `.env` on the application host and in `drizzle.config.ts` for migrations; *record* whether production uses a non-superuser owner (it should) | `ALTER ROLE … PASSWORD`, update `.env`, restart `snc-api`. Review: `SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolcanlogin FROM pg_roles;` and `pg_auth_members` — the application role must not be shared with any person |
| PostgreSQL superuser (`postgres`, or `snc` in the development compose stack) | Role management, restore targets, emergency queries | Password in the password manager; peer authentication on the database host | Rotate at the quarterly review; never in `DATABASE_URL` in production |
| Garage admin API (`:3903`) | Key and bucket management; the API uses it for multipart cleanup | `admin_token` in `garage.toml` and `GARAGE_ADMIN_TOKEN` in `.env` and the Forgejo secrets; `metrics_token` in `garage.toml` | Change both together and restart Garage. Review: `garage key list`, `garage bucket info <bucket>` for each key's permissions |
| Garage platform key (`S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`; `snc-dev-key` in development) | Read-write-owner on the platform bucket; used by the API, tusd and Liquidsoap | `.env`, the Forgejo `S3_*` secrets, the Liquidsoap and tusd environments | `garage key delete` then issue and allow a replacement; update every consumer; restart. Review: `garage key info <name>` shows the buckets a key can touch |
| Garage imgproxy key (`imgproxy-reader` in development) | Read-only on the platform bucket | `GARAGE_IMGPROXY_*` | Must stay read-only; re-issue if it was ever granted write |
| Garage backup key (`snc-backup`, if created) | Read-only sync to off-host storage | The backup unit's environment | `garage key delete` when the backup host is retired |
| Garage `rpc_secret` (`garage.toml`) | Cluster node identity; possession lets a node join the cluster | `garage.toml`, root-readable | Rotate only with a full cluster restart; back it up with the metadata |

### Source control and continuous deployment

| Access | Purpose | Credential and where it lives | Review and revocation |
|---|---|---|---|
| Forgejo instance administrator | User and runner management, Actions configuration, instance backups | Password + 2FA in the password manager; *record* holders | Forgejo admin panel → remove or disable the user |
| Repository owner and writers | Code and workflow changes on the platform repository | Per-user accounts with 2FA; *record* | Remove team membership; the deployment workflows are manual-dispatch, so write access is deploy access |
| Repository and organization secrets (`PROD_*` and shared names — `deploy-prod.yml` and `deploy-demo.yml` list every one) | Production and demo credentials: S3, Garage admin, imgproxy, SRS, playout, encryption keys, Stripe, Shopify, SMTP, OAuth, Seafile, photo worker | Forgejo → Settings → Actions → Secrets; mirrored in the password manager | Rotate in place; a secret deleted from Forgejo but not from `.env` keeps working until the next deploy |
| Actions variables (`vars.PROD_*`: app dir, launch mode, feature flags) | Deploy shape | Forgejo → Settings → Actions → Variables | Edit in place |
| Runner registration tokens | Letting a runner execute workflows, which have access to the secrets their job declares | Forgejo → Settings → Actions → Runners | Regenerate when a runner is retired or a token leaks |
| Forgejo personal access tokens | Scripts and agents reading the repository or run results | Per-user; *record* each token's scope and holder | Revoke in the user's settings |
| Forgejo Actions runner host | Runs `docker`-container jobs with the secrets of the job | Host access in the password manager | Retire the runner in Forgejo, then rebuild the host |

### Development only

| Access | Note |
|---|---|
| PM2 processes `api`, `web`, `web-staging` on the development host (`ecosystem.config.cjs`) | Development and e2e only; production runs systemd units. The PM2 environment pins `AUTH_RATE_LIMIT_PROFILE=e2e` and `TEST_CONTROL_PROFILE=e2e`, which production refuses at startup. The dev `TEST_CONTROL_SECRET` default in the ecosystem file is a known value |
| Demo seed accounts (`admin@snc.demo` and the other `seed:demo` users, password `password123`) | Development fixtures. Their presence in a deployed environment is a finding: `SELECT email FROM users WHERE email LIKE '%@snc.demo';` must return nothing |
| Mailpit (`localhost:8025` in the compose stack) | Stores every development email, including live unsubscribe tokens; localhost only, never deployed |
| Deterministic dev credentials in `.env.example` and `garage.toml` (`GKdeadbeef…`, `dev-admin-token`, the all-zero `rpc_secret`) | Safe only on a loopback-bound dev stack; their appearance in a deployed `.env` or `garage.toml` is a finding |

### External services

| Service | Access | Credential and where it lives | Review and revocation |
|---|---|---|---|
| Stripe | Account owner and team members in the dashboard; the API key and the webhook signing secret | `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `.env` and Forgejo; dashboard membership in the password manager | Dashboard → Team; roll the API key and add a new endpoint secret (see [incident-response.md](incident-response.md#stripe-webhook-compromise)) |
| Shopify | Store admin users; the Storefront API access token of a custom app | `SHOPIFY_STOREFRONT_TOKEN` in `.env` and Forgejo | Uninstall the app or roll the token; remove store users |
| Google, Apple, Twitch, YouTube OAuth applications; Mastodon (only with `FEATURE_SOCIAL_MASTODON=true`) | Developer-console owners and the client secrets | `*_CLIENT_ID`/`*_CLIENT_SECRET` in `.env` and Forgejo; Mastodon per-instance app registrations live in `mastodon_apps` | Roll the client secret in the console; remove departed console members. A Mastodon instance's registration is deleted by removing its row and re-running the start flow |
| Bandsintown | The platform application key and per-artist keys | `BANDSINTOWN_APP_ID` in `.env`; per-artist keys sealed with `BANDSINTOWN_ENCRYPTION_KEY` | Roll at Bandsintown; rotate the encryption key only with the re-encryption procedure in [streaming.md](../streaming.md) |
| Seafile (`files.s-nc.org`), an OIDC relying party of the platform | OIDC sign-in for Seafile; the platform is the identity provider | `SEAFILE_OIDC_CLIENT_ID` and `_SECRET` in `.env`; the hashed client record is upserted into `oauth_clients` on every API start | Unset the variables and restart, then revoke the client's rows in `oauth_provider_access_tokens` and `oauth_refresh_tokens` and set its persisted `oauth_clients.disabled = true` (or delete the client row after token revocation). Unsetting alone leaves the persisted client and grants in place |
| DNS registrar and zone hosting | Account holders for `s-nc.org`, `s-nc.tv`, `storage.s-nc.org`, `stream.s-nc.tv` | Registrar account with 2FA in the password manager | Remove departed holders; the CAA records must allow Let's Encrypt only |
| SMTP relay | The sending account | `SMTP_USER`/`SMTP_PASS` in `.env` and Forgejo | Roll the credential at the relay; unset `SMTP_HOST` to stop all sending without an outage |
| Photo Worker | Host access; the bridge is authenticated by `PHOTO_WORKER_SECRET` | `.env` and Forgejo | Rotate the secret; revoke host access |

### Inside the application

| Role | Granted by | Reach | Review |
|---|---|---|---|
| `admin` (`user_roles`) | Another admin, `POST /api/admin/users/:userId/roles`; audit event `role_assigned` | User list with email addresses, role assignment, `/admin/founders`, mailing-list export (a live unsubscribe link per recipient), subscriber erasure, Studio inquiry erasure, playout and simulcast administration | `SELECT u.email, r.role, r.created_at FROM user_roles r JOIN users u ON u.id = r.user_id ORDER BY r.created_at;` — every row must map to a named person who still needs it |
| `stakeholder` (`user_roles`) | An admin | Dashboard, calendar, bookings, emissions, Studio triage (no erasure) | Same query |
| Creator team `owner`, `editor`, `viewer` (`creator_members`) | The creator's owner; audit events `creator_member_added`, `creator_member_role_updated`, `creator_member_removed` | A creator's content, streaming, press and photo tools within `CREATOR_ROLE_PERMISSIONS` | `SELECT creator_id, user_id, role FROM creator_members ORDER BY created_at;` sampled against active creators |
| OIDC trusted client (Seafile) | `cachedTrustedClients` from `SEAFILE_OIDC_CLIENT_ID`; upserted at startup | Platform sign-in for the relying party, with `roles` in the user-info claim | `SELECT client_id, name, disabled FROM oauth_clients;` — only the configured client may be enabled |
| Service-to-service callers (tusd, SRS, Liquidsoap, Photo Worker, the web SSR server) | Shared secrets on each hop; network reachability to the origin | Narrow: hooks, callbacks, control calls | Confirm the origin is reachable only from these callers (host firewall), and each secret matches the one on its own hop |

## Access policy

1. **Named people, individual accounts.** No shared dashboard logins and no credentials in
   chat, tickets or the repository. A service account is named for its function
   (`snc-backup`), never for a person.
2. **Least privilege by construction.** The backup role is read-only; the imgproxy key is
   read-only; the deploy user can restart two units and nothing else. Any broadening is a
   recorded decision with a review date.
3. **Secrets have one home.** Each secret lives in the password manager and, where a
   service needs it, in that service's environment (`.env`, a unit, a container). The
   Forgejo copy exists so deploys can reproduce the environment; rotating one without the
   other is the most common way a retired credential comes back.
4. **MFA on every external dashboard** (Stripe, Shopify, the OAuth consoles, the
   registrar, Forgejo, the relay). The application supports opt-in authenticator-app TOTP
   and single-use backup codes for every account. Set `REQUIRE_ADMIN_MFA=true` to require
   verified enrollment before admin-only authorization; keep it `false` only while the
   initial admin rollout is incomplete. Session security, strict auth rate limits and the
   [account-takeover playbook](incident-response.md#account-takeover) remain necessary in
   either mode. Social OAuth sign-in relies on the upstream identity provider's MFA rather
   than a per-session S/NC TOTP check.
5. **Network reachability is part of access.** Only Caddy and the authorized machine
   callers may reach the API origin; Garage admin, the SRS API, Harbor, imgproxy and the
   Photo Worker are private-network only. A review that finds one of these reachable from
   the Internet is a SEV-2 finding regardless of whether it was used.

## Lost MFA and admin lockout recovery

Use this procedure only when the account holder has lost both the authenticator and every
backup code, including when a sole admin is blocked by `REQUIRE_ADMIN_MFA=true`. Database
access is not identity proof. **Before running SQL, verify the person's identity through a
separate, pre-established out-of-band channel** (for example, a live call to a known contact
plus a challenge whose answer is not available in email). Record the verifier, target user
id, reason and completion time in the access ticket. Never accept a verification link,
password reset, or emailed backup code supplied during the same request as proof.

If the account still has its authenticator and is only temporarily locked after repeated
failures, wait 15 minutes: Better Auth lazily clears the expired lock on the next attempt.
To clear the lock immediately while retaining MFA enrollment, run this bounded update
instead of the full recovery below:

```sql
BEGIN;
UPDATE two_factor
SET failed_verification_count = 0, locked_until = NULL
WHERE user_id = :'userId';
COMMIT;
```

Repeated or unexpected lockouts are evidence of possible password compromise: rotate the
account password immediately and revoke its sessions rather than repeatedly clearing the
lock.

For full lost-MFA recovery, start `psql` with the verified target id bound as `userId` (for
example, `psql "$DATABASE_URL" -v userId="<verified-user-id>"`), then run one transaction:

```sql
BEGIN;
DELETE FROM two_factor
WHERE user_id = :'userId';

UPDATE users
SET two_factor_enabled = false, updated_at = NOW()
WHERE id = :'userId';

DELETE FROM verifications
WHERE value = :'userId'
  AND (identifier LIKE '2fa-%' OR identifier LIKE 'trust-device-%');

DELETE FROM sessions
WHERE user_id = :'userId';
COMMIT;
```

Every mutation names the verified target. In particular, verification deletion requires
`value = :'userId'` as well as the MFA identifier prefixes; never run an unscoped delete or
use an email address as the deletion key. The person must authenticate again and re-enroll
in Settings. The transaction intentionally clears all sessions so no other device retains
access or trusted-device state from the lost factor.

As a short-lived break-glass option when another verified sign-in path still works, set
`REQUIRE_ADMIN_MFA=false` and restart the API, perform only the required recovery, then
restore `true` and restart again. This disables the admin-enrollment gate; it does not
recover a lost authenticator or re-enable email-OTP sign-in for an MFA-enabled account, so
it is not a substitute for identity verification and the scoped transaction.

## Quarterly access review

Run once a quarter and after any departure, with the inventory above as the checklist.
The reviewer is someone other than the holder of most of the access where the team
allows it.

1. **Enumerate each layer** with the commands in the inventory: `pveum user list` and
   `pveum token list`; `authorized_keys` on every host; `pg_roles`; `garage key list` and
   `garage bucket info`; Forgejo users, teams, secrets, runners and tokens; Stripe team
   and API keys; Shopify users; each OAuth console; the registrar; the relay; the
   `user_roles`, `creator_members` and `oauth_clients` queries.
2. **Confirm each holder**: still a member or still needed for the function; the minimum
   privilege still holds (no key gained write, no role gained superuser, no admin gained
   a second holder's account).
3. **Remove or narrow** what the review found, the same day: delete the account, the
   token, the key or the row, and record the time. Rotation is required wherever a
   credential was shared or its holder left.
4. **Verify the development-only list is absent** from production: no `@snc.demo` users,
   no deterministic dev keys in the deployed `.env` or `garage.toml`, no e2e profile
   variables in the production environment.
5. **Record the review** (template below) and file it with the compliance evidence. A
   finding that cannot be closed the same day becomes a row in the
   [risk register](data-and-log-inventory.md#risk-register) with an owner and a date.

### Access review record

| Field | Value |
|---|---|
| Review date / reviewer | |
| Layers reviewed (each row of the inventory ticked) | |
| Holders confirmed / removed (name or account, layer, action, time) | |
| Credentials rotated (which, why) | |
| Application roles: admins, stakeholders, creator members, OIDC clients — changes made | |
| Development-only items found in production (none / details) | |
| Findings carried to the risk register (ids) | |
| Signed off by / date | |

### Related compliance and infrastructure cadence

The same compliance evidence store holds these reviews. Each entry records the reviewer, completion
date, evidence location, findings, and next due date; the linked runbook is the procedure of record.

| Control / evidence | Cadence | Procedure |
|---|---|---|
| External ASV scan of every merchant payment redirect hostname, with remediation and passing rescan | Before live monetization, at least every three months, and after a material payment-edge change | [PCI SAQ A compliance](pci-saq-a-compliance.md#quarterly-external-asv-scanning) |
| S/NC merchant SAQ A/AOC and Stripe's service-provider AOC; dates and offline evidence references | Initially before live monetization, annually, and whenever the payment integration changes; Stripe's relied-on assessment must remain within 12 months | [Annual Stripe SAQ A and AOC procedure](pci-saq-a-compliance.md#annual-stripe-saq-a-and-aoc-procedure) |
| Proxmox/LXC CIS v8.1 IG1 baseline, firewall reachability, account reconciliation, and exception review | Monthly patch/service checks; quarterly full review; on material change; annual rebuild test | [Host hardening checklist](host-hardening-and-log-shipping.md#proxmox-ve-and-lxc-cis-v81-ig1-checklist) |
| Loki/rsyslog source credentials, ingestion heartbeat, alert delivery, append-only archive and read-back test | Continuous alerting; quarterly access, tamper, notification and archive tests | [Separate log-sink architecture](host-hardening-and-log-shipping.md#separate-log-sink-architecture) |
| DPIA/Colorado/minors assessment register, DPO applicability, open conditions and destruction dates | At design intake, at least annually while active, on material risk/processing change, and after a relevant incident | [DPIAs and data protection risk assessments](dpia-and-risk-assessments.md#required-workflow) |

## Offboarding and immediate revocation

On a departure, or the moment a person's credential is suspected compromised. The
ordered list is the checklist; each line records its completion time in the ticket.

| Order | Action | Within |
|---|---|---|
| 1 | Proxmox: remove the user and every token; remove the key from the host and container `authorized_keys` | Involuntary or compromise: immediately. Planned departure: before the last day ends |
| 2 | Forgejo: remove team and organization membership, revoke personal access tokens, regenerate runner tokens the person could see | Same window |
| 3 | Password manager: remove the user from the shared vaults; rotate every secret the person had read access to that is not otherwise known to be uncompromised (`BETTER_AUTH_SECRET` last — it signs every session and every unsubscribe link) | Same window; the rotation list is the vault's history for that user |
| 4 | External dashboards: Stripe, Shopify, the OAuth consoles, the registrar, the relay, Bandsintown | Same window |
| 5 | Application roles: another admin removes `admin` and `stakeholder` (`DELETE /api/admin/users/:userId/roles`); the person's `creator_members` rows are reassigned or removed | Same window |
| 6 | Sessions and tokens: `DELETE FROM sessions WHERE user_id = '<id>';` and the same for `oauth_provider_access_tokens`, `oauth_refresh_tokens` and `oauth_access_tokens` by `user_id` | Same window — before any farewell communication is sent |
| 7 | Service credentials the person could read from a host: the platform S3 key, the Garage admin token, `DATABASE_URL` (rotate the database password), `SMTP_PASS`, the shared callback secrets — rotate, redeploy, restart | Within 24 hours |
| 8 | Physical: return badges and keys; update the physical access list below | Before the last day ends |
| 9 | Record: who did each step and when; attach to the person's offboarding record | On completion |

A departure with no record of steps 1–6 is an open finding until the access review proves
the access is gone.

## Physical access

- **Where:** the Proxmox host's site, and any other location holding a copy of backups,
  is recorded in the password manager's infrastructure entry, not in the repository.
- **Who:** the physical access list — the people who can reach the host's console — is
  the same short list as the Proxmox `root@pam` holders, kept beside that entry. Console
  access (keyboard and monitor, or the Proxmox web UI on the management network) bypasses
  every logical control in this document, so physical access is treated as root.
- **Controls:** the host is in a locked room, rack or enclosure; no shared badges or keys;
  visitors who enter are logged (name, host, time in and out) and never left alone with
  the equipment; the management network is not reachable from guest or public networks.
- **Media:** a disk that leaves the site is encrypted or securely erased before it does;
  `vzdump` images and database dumps stored off-site are encrypted at rest.
- **Review:** the physical access list is confirmed at every quarterly access review and
  whenever a holder departs; the confirmation (date, who checked the list against the
  issued keys and badges) is recorded with the review.

## Third-party and Subprocessor Register

Every party outside the platform's trust boundary that runs a critical function or
receives personal data. *Role* is the party's legal position for the data it receives;
*Criticality* is the platform's dependence — **high** means its loss or breach stops a
core function or exposes personal data at scale, **medium** degrades a function, **low**
has no material impact. Onboarding a new vendor without adding its row here is a
process failure; the row is created before the first byte of personal data is sent.

### Vendors that receive personal data

| Vendor | Service | Role | Criticality | Personal data received | Contract / DPA status | Security evidence (type, date obtained) | Incident contact | Offboarding path |
|---|---|---|---|---|---|---|---|---|
| Production SMTP relay *(name: record)* | Transactional and marketing email delivery (`SMTP_HOST`/`SMTP_USER` in `.env`; Mailpit is development only and never deployed) | Processor | High — sign-in, password-reset and confirmation mail stop without it | Recipient name and address, rendered message content (titles, creator names, signed unsubscribe and confirmation links), sender address; the relay's own delivery logs | *record* — the relay's service terms and data-processing terms, acceptance date | *record* — the relay's most recent security report or trust page, date | *record* — abuse and security addresses | Unset `SMTP_HOST` (sending stops, the site stays up), export nothing, request log deletion per contract, close the account |
| Stripe | Checkout, subscriptions, Founder contributions, webhooks | Processor for end-customer transaction data; independent controller for the merchant account and its own legal and fraud purposes; the platform never stores card numbers | High — billing | Name, email, billing details, payment instruments entered on Stripe-hosted pages; customer, subscription, checkout-session and invoice identifiers stored locally; webhook payloads | *record* — Stripe Services Agreement and Data Processing Addendum, acceptance date | *record* — Stripe's current PCI DSS service-provider AOC (within 12 months; date obtained and offline evidence reference), plus its SOC 2 / ISO 27001 report; see [pci-saq-a-compliance.md](pci-saq-a-compliance.md#annual-stripe-saq-a-and-aoc-procedure) | Stripe support and the dashboard's incident notices; webhook delivery log | Disable the webhook endpoint, roll the API key, export customers and subscriptions, cancel active subscriptions, delete customers on erasure requests (a separate review from local account erasure); the anonymized `founder_contributions` ledger is retained |
| Shopify | Headless merch via the Storefront API; checkout happens on Shopify-hosted pages | Processor / service provider under its merchant terms; controller for its own purposes | Medium — merch only | The platform user id in `snc-creator:<userId>` product tags, storefront queries; customer checkout data goes to Shopify directly | *record* — Shopify's terms and DPA, acceptance date | *record* — Shopify's most recent SOC 2 / ISO report, date | Shopify Plus/support; app support | Remove the product tags (user ids), uninstall the custom app or roll `SHOPIFY_STOREFRONT_TOKEN`, export orders, close the store |
| Google (sign-in and YouTube connect) | OAuth identity; YouTube simulcast authorization | Independent controller | Medium — one of several sign-in options | Profile claims (email, name, picture), Google account identifier; the YouTube channel's stream key is stored sealed with `SIMULCAST_ENCRYPTION_KEY` | Google API Services — User Data Policy and the OAuth consent-screen verification; *record* the verification status | Google's SOC 2 / ISO reports (public); *record* date reviewed | Google Cloud support; API console incident notices | Revoke the OAuth grants, delete the app in the console, unset `GOOGLE_*` and `YOUTUBE_*`, restart |
| Apple (sign-in) | OAuth identity | Independent controller | Medium | Email (possibly relayed), name, Apple user identifier | Apple Developer Program License Agreement; *record* the app's review status | Apple's security and privacy certifications (public); *record* date reviewed | Apple developer support | Delete the app id, unset `APPLE_*`, restart |
| Twitch (sign-in and simulcast authorization) | OAuth identity; Twitch simulcast authorization | Independent controller | Medium | Display name, Twitch user id, email scope if requested; the channel's stream key is stored sealed | Twitch Developer Terms; *record* | *record* | Twitch developer support | Revoke the app, unset `TWITCH_*`, restart |
| Mastodon instances *(only while `FEATURE_SOCIAL_MASTODON=true`)* | Decentralized sign-in | Independent controllers (one per instance) | Low — flag off by default | Account handle, display name, instance host; the instance receives the user's requests and the platform's callback | The instance's own terms; *record* per instance | Not available for most instances; *record* the assessment that accepted the risk | The instance administrator | Remove the `mastodon_apps` row, set the flag off, rebuild and restart |
| Bandsintown | Artist show listings | Independent controller | Low — public event data | Artist identifiers and names; the platform's application key; no user data | Bandsintown API terms; *record* | *record* | Bandsintown for Artists support | Delete `creator_bandsintown_configs` rows (sealed keys included), unset `BANDSINTOWN_*`, restart |
| Seafile (`files.s-nc.org`) | File sync that signs in with platform accounts (the platform is the identity provider) | Relying party under the operator's control; a separate trust domain in the architecture | Medium | OIDC claims: subject, email, profile, and the user's platform `roles` | Internal: the operator's own hosting policy; *record* | Self-hosted; reviewed with the access review | The operator member who administers Seafile | Unset `SEAFILE_OIDC_*` and restart, revoke the client's `oauth_provider_access_tokens` and `oauth_refresh_tokens` rows, and disable or delete its persisted `oauth_clients` row (unsetting alone does not remove it); remove the client from Seafile |
| DNS registrar and zone host *(name: record)* | Domain registration and DNS for the platform's hostnames, including the CAA records that constrain certificate issuance | Independent controller (registrant contact data) | High — every service | Registrant and administrative contact details of the cooperative's members | Registrar terms; *record* | *record* | Registrar support | Transfer the domain or remove departed contacts; keep 2FA on the account |

### Parties that run a critical function without receiving personal data

| Party | Function | Criticality | What they see | Offboarding path |
|---|---|---|---|---|
| Let's Encrypt (through Caddy's ACME client) | TLS certificates for every public hostname | High | Hostnames and challenge requests | Switch CA in the Caddyfile; Caddy renews automatically |
| The site's connectivity provider and, if collocated, the facility operator | Power, rack, network for the Proxmox host | High | Traffic metadata; no content | Physical move; see [backup-and-recovery.md](backup-and-recovery.md) for the host-loss rebuild |
| PCI SSC-listed Approved Scanning Vendor *(name: record)* | Quarterly external vulnerability scans of S/NC's payment redirect pages | High — required payment validation | Public hostnames, scan configuration and findings; no end-user data is intentionally supplied | Close the scan account, remove scheduled scans and retained reports per contract; retain required compliance evidence offline |
| Container registries (Docker Hub, `ghcr.io`, Microsoft MCR) and the Bun and Node distribution hosts | Images and runtimes the compose stack and CI pull | Medium | Image pull requests (no personal data) | Pin to another registry mirror or self-host the images |
| The Photo Worker host | Image segmentation and treatment over the authenticated LAN bridge | Medium | Source images and masks — personal data only if the picture is of a person; kept in the operator's own LXC and deleted after the job | Revoke host access, rotate `PHOTO_WORKER_SECRET` |

### Self-hosted software suppliers

No data leaves the platform, but a vulnerability in any of them is a platform
vulnerability, so each is inventoried with its version and the channel its advisories are
watched on: Proxmox VE, PostgreSQL, Garage (Deuxfleurs), SRS, Liquidsoap, tusd, imgproxy,
Caddy, Forgejo and Forgejo Actions, Docker, Bun and Node.js. Versions are those pinned in
`docker-compose.yml`, `liquidsoap/Dockerfile`, the unit templates in `deploy/` and the CI
workflows; the dependency inventory is the CycloneDX SBOM the CI workflow generates from
the lockfile. Advisory monitoring and remediation windows are in the
[data and log inventory](data-and-log-inventory.md#vulnerability-remediation-sla).

### Register maintenance

- **Before engagement** (CTL-VND-02): a new vendor's row is drafted with its role, data
  received and criticality; due diligence records the security evidence reviewed and the
  decision, before the first integration ships.
- **Contract terms** (CTL-VND-03/04): the DPA or terms must cover processing only on
  instructions, confidentiality, security measures, assistance with rights requests and
  breach notification, deletion or return at the end of the service, and audit or
  equivalent assurance; subprocessors must flow the same terms down and be authorized or
  objectable. The status column records which of these is satisfied.
- **Monitoring** (CTL-VND-05): the security-evidence date is refreshed at least annually
  (a current SOC 2 or ISO report, or a documented review for vendors that publish none),
  and after any vendor incident. Stripe also requires the dated AOC and merchant-attestation
  procedure in [pci-saq-a-compliance.md](pci-saq-a-compliance.md); a relied-on TPSP assessment must
  be within the last 12 months.
- **Incidents and exit** (CTL-VND-06): the incident contact is tested at the annual
  exercise; the offboarding path is the sequence that returns or deletes the data and
  revokes the access, with proof kept (an export confirmation, a deletion receipt).

## Control evidence

| Control | Evidence this document produces |
|---|---|
| CTL-AC-01 (least privilege and separation) | The inventory with per-access purpose and scope; the review record of holders and narrowings |
| CTL-AC-04 (service accounts) | Named, function-scoped service credentials with rotation paths; the review that confirms none is shared with a person |
| CTL-AC-05 (physical access) | The physical access section and its quarterly confirmation |
| CTL-AC-06 (termination and transfer) | The ordered offboarding checklist with recorded completion times |
| CTL-INV-01, CTL-INV-06 (service inventory and ecosystem) | The vendor and software-supplier inventories |
| CTL-VND-01 to CTL-VND-06 | The register columns and the maintenance procedure |
| CTL-GOV-03 (roles and accountability) | Holder records per layer |
