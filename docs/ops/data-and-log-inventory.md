# Data and Log Inventory

Standing record of what personal data the platform holds, where it goes, how long it
stays and how it is erased; every log source by layer; every key and secret with its
rotation; the remediation windows for vulnerabilities; the risk register; and the
privacy-request log. The records of processing are written to be produced to a
supervisory authority as they stand. Service topology and data flows are in
[architecture.md](../architecture.md); the erasure operations themselves are in the
[privacy deletion and export runbook](../admin.md#privacy-deletion-and-export-runbook).

"Control" identifiers below refer to the platform's unified compliance and security
control catalogue; [compliance-control-register.md](compliance-control-register.md) records
the live status, stack evidence, and pickup/reopen trigger for every control, and the final
section of each runbook names the evidence it produces.

## Data classification

| Class | Examples | Handling |
|---|---|---|
| **Public** | Published content, creator profiles, public events, HLS streams | No access restriction; deletion follows the content lifecycle |
| **Internal** | Playout queues, processing jobs, emission records, editorial config | Authenticated members only; not personal data by design, reviewed if free text turns out to name a person |
| **Confidential** | Every secret in the data and key inventories below, `.env`, unit files with embedded secrets, the JWKS private keys | Named holders only; never logged; rotation path recorded; a copy only in the password manager |
| **Restricted (personal)** | Accounts, sessions, inquiries, the mailing list, chat, payment references, logs with client addresses, backups, privacy-request records, incident evidence | Least-privilege access; retention limit; erasure on request; encrypted when it leaves the host; never shipped to a log aggregator without minimization |

No biometric identifiers are processed: the photo tools segment and treat images but
never use them to identify a person, which keeps photographs outside Colorado's biometric
definition. A feature that identifies people from images would change this classification
and require the biometric protocols before it ships.

## Personal-data inventory

Lawful bases are the platform's recorded position under GDPR Article 6 — **contract**
(6(1)(b)), **legitimate interests** (6(1)(f)), **consent** (6(1)(a)), **legal obligation**
(6(1)(c)) — reviewed annually with counsel. Colorado and California apply their own
notice-and-consent and opt-out regimes to the same rows; the columns that matter there
are the purpose, the retention and the deletion path.

| # | Purpose / activity | Data subjects | Personal data (tables) | Basis | Storage | Retention | Deletion path | Recipients |
|---|---|---|---|---|---|---|---|---|
| 1 | Accounts and sign-in | Registered users: creators' team members, admins, stakeholders, patrons, Founder Supporters | `users` (name, email, verification flag, picture); `accounts` (OAuth provider ids and tokens, password hash); `sessions` (token, client address, user agent, expiry); `verifications` (email identifier, hashed one-time codes); `user_roles`; the minimum-age and Terms attestation is in `consent_log`, with no birthdate collected | Contract; legitimate interests for the session address and user agent (security, abuse prevention) | PostgreSQL | Until account deletion; expired `sessions` and `verifications` are deleted daily at 04:00; one-time codes expire after 10 minutes | Account deletion per the runbook (cascades); no self-serve deletion yet | The OAuth providers a person signs in with (Google, Apple, Twitch, Mastodon when enabled); the SMTP relay for sign-in and reset codes; logs (client address) |
| 2 | Creator teams and public profiles | Creators and their members, followers | `creator_profiles` (display name, bio, avatar and banner keys, social links); `creator_members` (user, role); `creator_follows`; `channel_notify_subscriptions`; `creator_join_configs`; `creator_press_configs`; `creator_band_palettes` | Contract (publishing service); legitimate interests for follows and reminders; consent for join-page email contact (row 3) | PostgreSQL; Garage for images | Until the creator profile is deleted (cascades to members, follows and configs); a user's rows go with the account | Profile deletion; account deletion | Published to the public web; the Photo Worker (self-hosted) for image treatment |
| 3 | Consent records | Users, followers, subscribers | `consent_log` (user, consent type, policy and consent-text versions, source, time), including the email-signup minimum-age and Terms attestation (`source = signup:age-18-plus`); `mailing_list_consent_events` | Legal obligation (accountability); legitimate interests | PostgreSQL | Append-only until the account or subscriber is deleted | Cascade with the subject row | None |
| 4 | Mailing list | Subscribers (mostly non-users) | `mailing_list_subscribers` (email, name, status, timestamps) | Consent (double opt-in) | PostgreSQL | `pending` rows whose last confirmation send (or legacy creation timestamp) is over 48 hours old are deleted daily at 04:00; `unsubscribed` rows over 90 days after `unsubscribed_at` are deleted daily at 04:00; `active` rows until deletion | The 04:00 privacy job deletes due pending and unsubscribed rows; `DELETE /api/admin/mailing-list/:id` deletes on demand (both cascade to consent events); unsubscribe changes status and starts the 90-day window rather than erasing immediately | The SMTP relay; the operator's campaign tool when a CSV export is uploaded (a live opt-out link per recipient — the export is sensitive egress) |
| 5 | Studio inquiries | Prospective clients, usually without accounts | `studio_inquiries` (name, band or project name, email, phone, contact preference, music links, background, services, project details, availability, budget, demo interest, referral source, newsletter opt-in with consent versions, status, internal notes, last editor) | Pre-contractual steps at the person's request; consent for the newsletter opt-in | PostgreSQL | Non-archived rows until admin deletion; `archived` rows over 365 days after `updated_at` are deleted daily at 04:00 | The 04:00 privacy job for due archived rows; `DELETE /api/studio/inquiries/:id` on demand (admin only; audit event `studio_inquiry_deleted`) | SMTP relay (confirmation to the inquirer, alert to `STUDIO_INQUIRY_EMAIL`) |
| 6 | Bookings | Registered users | `booking_requests` (user, service, preferred dates, notes, reviewer, review note) | Contract | PostgreSQL | Until account deletion | Cascade with the account | None (stakeholders in-app) |
| 7 | Subscriptions and payments | Patrons, Founder Supporters | `user_subscriptions` (Stripe customer and subscription ids, status, period, custom price); `payment_events` (Stripe event ids); `founder_supporters` (Stripe customer id, preference, free-text "other"); `founder_contributions` (user id, Stripe ids, amount, currency, status) | Contract; legal obligation for the financial record | PostgreSQL; Stripe | Subscription and supporter rows until account deletion; the contribution ledger is kept with `user_id` set to `NULL` (anonymized financial history) | Account deletion nulls the ledger reference; Stripe-side deletion is a separate review | Stripe |
| 8 | Content and library | Creators; people depicted in or named by content | `content` (title, body, description, media keys, soft-delete time); `projects`; `content_blobs` (digests, storage keys); `content_assets` (original file name); `content_asset_grants` (granting user); `processing_jobs`; `photo_segmentations`, `photo_mask_overrides` (prompts), `photo_treatment_jobs` (creator, creator of the job); `playout_items`, `channel_content`, `playout_queue` | Contract (publishing and programming) | PostgreSQL; Garage | Rows until the creator profile is deleted; soft-deleted content rows are retained while their media is deleted at once — the retained rows are reviewed annually | `DELETE /api/content/:id` (soft delete, files removed); profile deletion cascades | Viewers (public or gated through the API proxy); imgproxy and the Photo Worker (self-hosted); simulcast destinations carry the live stream |
| 9 | Live streaming and chat | Creators; chat participants | `stream_keys` (hash, prefix, revocation); `stream_sessions` (SRS client id, stream name, times, peak viewers); `stream_events`; `channels`; `simulcast_destinations` (RTMP URL, sealed stream key); `chat_rooms`; `chat_messages` (user, display name, avatar, text); `chat_moderation_actions` (target, moderator, reason); `chat_message_reactions` | Contract; legitimate interests (operating and moderating chat) | PostgreSQL | Until the room, the account or the creator profile is deleted; no per-message retention limit | Cascade with the subject rows | SRS (self-hosted); Twitch and YouTube when simulcasting |
| 10 | Calendar, events, reminders | Members; attendees named in events | `calendar_events` (author, location, description); `custom_event_types`; `calendar_feed_tokens` (user, token); `event_reminders`; `bandsintown_events` (public show data); `creator_bandsintown_configs` (per-artist connection config) | Contract | PostgreSQL | Until deletion (events carry a soft-delete time) or account deletion | Cascade; event deletion | SMTP relay for reminders; Bandsintown is queried, it receives no personal data |
| 11 | Emissions tracking | The cooperative | `emissions` (free-text source and description) | Legitimate interests (operations) | PostgreSQL | Indefinite | Manual | None |
| 12 | Notifications | Users, followers, subscribers | `notification_jobs` (user, payload); `notification_preferences`; `inbox_notifications`; `pgboss.job` rows of `notification/send` carry `userId`, `email` and `name` in `data` | Contract (transactional); consent (marketing classes) | PostgreSQL | Until account deletion; completed `notification/send` jobs are deleted by pg-boss maintenance 30 days after completion; `photo/dead-letter` also uses 30 days, while the other configured queues use 7 days | Drain or delete matching `pgboss.job` rows, then account deletion | SMTP relay |
| 13 | Invitations | Invited members | `invite_tokens` (email, hashed token, payload, expiry, acceptance, inviter) | Contract; legitimate interests | PostgreSQL | Usable for 7 days; rows over 30 days after `expires_at` are deleted daily at 04:00, while unexpired and recently expired rows remain | The 04:00 privacy job; cascade with the inviting account | SMTP relay |
| 14 | Identity provider (OIDC) | Users who sign in to Seafile with a platform account | `oauth_clients`, `oauth_resources`, `oauth_client_resources`; `oauth_provider_access_tokens`, `oauth_refresh_tokens`, `oauth_provider_consents` (user, scopes); `oauth_client_assertions`; `jwks` (signing keys); legacy `oauth_applications`, `oauth_access_tokens`, `oauth_consents` | Contract (the user asked to sign in) | PostgreSQL | Tokens until expiry or revocation; consents until account deletion | Cascade; revoke tokens by deleting the rows | Seafile (subject, profile, and the user's platform roles) |
| 15 | Mastodon sign-in (flag off by default) | Users choosing it | `mastodon_apps` (instance, client id and secret); `accounts` with a reserved-domain placeholder identity | Contract | PostgreSQL | Until account deletion | Cascade | The chosen Mastodon instance |
| 16 | Security and operational logs | Users, visitors | Request metadata (client address, method, path, status, user id), audit events, job logs, Caddy access records — see the log inventory | Legitimate interests (security, integrity, troubleshooting); legal obligation (accountability) | Journald, Caddy's log files, Proxmox task logs | Per layer in the log inventory | By retention expiry; logs are not a PII archive and hold no free-form subject data by design | None (self-hosted); a log shipper, if added, must keep the redaction |
| 17 | Privacy requests | Requesters | The request log below: dates, request type, response, denial basis, appeal; identity-verification data | Legal obligation | The operations record (password manager or encrypted store), outside the database | Colorado: at least 24 months; GDPR: for the limitation period | Expiry; verification data deleted as soon as the request is handled | Counsel if engaged |
| 18 | Backups | Everyone above | Full database dumps and Garage syncs | As the source rows | Backup host and off-host encrypted storage | 14 days on-host, 90 days off-host | Expiry; the [deletion ledger](#deletion-ledger) replay on any restore | None |

Two retention properties deserve emphasis because they are easy to assume away:

- **Only three automatic deletions of personal data exist.** The 04:00 privacy job removes expired
  sessions and verifications, stale pending subscribers, unsubscribed rows over 90 days old,
  archived inquiries over 365 days old, and invites over 30 days past expiry; the 03:00 storage
  job aborts incomplete multipart uploads; pg-boss deletes completed jobs after 7 days in most
  queues and after 30 days in `notification/send` and `photo/dead-letter`. (The hourly
  playout-queue trim touches no personal data.) Other records persist until an account, subscriber,
  inquiry or content is deleted by hand, or until the annual review purges them.
- **A database dump is a complete copy of rows 1–15.** Access to a dump is access to all
  of them, which is why dumps are mode `0600`, encrypted off-host and on a retention
  clock, and why a restore must replay the deletion ledger.

## Deletion ledger

An append-only record, kept **outside PostgreSQL** so that restoring a database cannot
erase the record of what was erased. It lives in the encrypted operations store beside
the backups (a `deletion-ledger.jsonl` file with restricted access and its own backup),
and every erasure or withdrawal performed under the runbook appends one line before the
database transaction commits. The ledger holds identifiers and addresses, never tokens,
passwords or message content.

| Field | Content |
|---|---|
| `id` / `at` | Entry id; UTC timestamp of the action |
| `request` | Privacy-request log id, or the trigger (`account-deletion`, `admin-action`, `unsubscribe`) |
| `type` | `account` · `inquiry` · `subscriber` · `withdrawal` · `revocation` |
| `userId` / `subscriberId` / `inquiryId` | The ids acted on |
| `email` | Normalized lower-case address, needed to find queued `pgboss.job` payloads and same-address rows on replay |
| `anonymizedContributions` | Stripe checkout-session or invoice ids of `founder_contributions` rows whose `user_id` was nulled |
| `revoked` | Stream key ids, session or token ids, creator memberships removed |
| `by` | The operator who performed it |

The ledger is personal data: it is access-restricted, encrypted at rest, and retained as
long as the oldest backup it may have to replay against — at minimum the 90-day off-host
window, plus any incident hold.

## Log inventory

| Layer | What is logged | Format | Where it goes | Who can read | Retention | Redaction and minimization |
|---|---|---|---|---|---|---|
| **Caddy** (production edge, `s-nc.org` and `s-nc.tv`) | Every request: method, full URI (including the query string), status, client address, request headers, sizes, durations; TLS and proxy errors | JSON (`access_log` snippet in `deploy/Caddyfile.prod.example`) | `/var/log/caddy/access.log`, rotated at 100 MiB with five files kept; runtime errors in the journal | `root` and the Caddy service user on the edge host | By size (about 500 MiB), not by age | None at the proxy: the default format records headers — including `Cookie` and `Authorization` — and the URI, so session cookies and signed unsubscribe tokens appear here. Restrict the file to the Caddy user and see risk R-01 |
| **`@snc/api`** | One line per request (`requestId`, `method`, `path`, `statusCode`, `responseTime`, `userId` when signed in, `ip` as the proxy observed it); audit events with a fixed `event` key (the list is in [logging.md](../logging.md)); job logs with `jobId` and `queue`; startup, shutdown and errors | Pino JSON, level from `LOG_LEVEL` | Standard output → journald under `snc-api.service` (production); `~/.pm2/logs/api-*.log` (development) | `root`, the `snc` service user, members of `systemd-journal` | Journald policy — size-based by default; set a 90-day `MaxRetentionSec` on the hosts | `LOG_REDACTION_PATHS` replaces credential headers, password, secret and token fields with `[REDACTED]`; request logs omit the query string; audit events carry ids, not email or names. Redaction cannot see inside a string, so no secret is ever interpolated into a message |
| **`@snc/web`** (SSR) | Loader and server logs, errors | Pino JSON (`name: web-ssr`), same level and redaction list as the API | Journald under `snc-web.service`; `~/.pm2/logs/web-*.log` in development | As the API | As the API | As the API |
| **PostgreSQL** | Server errors, connection and lock problems, constraint violations | Text on standard error | journald of the database container or LXC | Database administrators | Journald policy | No audit extension, no statement logging. A constraint-violation message quotes the failing row's values, so the log can hold an email address; the same 90-day limit applies |
| **Garage** | Startup, RPC and S3 errors at warn level | Text on standard output | journald of the Garage container or LXC; metrics behind `metrics_token` | `root` on the node | Journald policy | No per-request access logging is enabled; object keys are not logged |
| **SRS** | Warnings and errors; callback and forward failures | Console log at `warn` | journald of the SRS container or LXC | `root` | Journald policy | `srs_log_level warn` is load-bearing: the callback URLs carry `SRS_CALLBACK_SECRET` in the query string, so `info` and `trace` would log the secret. Never lower it |
| **Liquidsoap** | Source switches, request and playlist errors, Harbor requests | Text on standard output; telemetry callbacks to the API | journald of the Liquidsoap container | `root` | Journald policy | Bearer-authenticated control calls are logged by the API, not in the URL |
| **tusd** | Upload lifecycle and hook deliveries | Text on standard output | journald under `snc-tusd.service` | `root`, `snc` | Journald policy | The hook secret is on the command line, so the unit's journal and `docker inspect` are readable by `snc` and `root` only |
| **imgproxy** | Each request with its image URL | Text on standard output | journald of the imgproxy container | `root` | Journald policy | Production URLs are signed; the log therefore shows storage keys and signatures, not end-user data |
| **PM2** (development and e2e only) | Process output of `api`, `web`, `web-staging` | Pino JSON, or pretty-printed in development, with the PM2 date prefix | `~/.pm2/logs/` on the development host | The development user | Manual | Development data only (fixtures, seed accounts, Mailpit); the development host is never a production copy |
| **Proxmox** | Every task (start, stop, snapshot, backup, console) with its user; `pveproxy` logins and failures | Text | `/var/log/pve/tasks/` and the journal | `root@pam` | Until pruned; set a limit | None needed — no end-user data |
| **Forgejo Actions** | Every job's output for every run, including the deploy steps | Text per run | Forgejo's storage | Repository readers | Forgejo's Actions log retention setting — *record* it | Forgejo masks registered secrets in job output; a value printed from `.env` on the host is not masked, so no deploy step may echo the environment |

Log access is itself logged where the layer allows it (Proxmox tasks, Forgejo runs);
reading Caddy's access log or the API journal on a host is an action of the person with
root there and is reviewed through the [access review](access-and-vendor-register.md#quarterly-access-review).
A log aggregator would be a new recipient of personal data and goes through the vendor
register before anything is shipped to it.

## Cryptographic and key inventory

| Key or secret | Protects | Construction | Stored in | Rotation | Rotation impact |
|---|---|---|---|---|---|
| `BETTER_AUTH_SECRET` | Session cookies (HMAC), the JWT plugin, and — through HKDF-SHA256 under distinct salts and info strings — the email unsubscribe tokens and the mailing-list confirmation tokens; outside production it is also the fallback source of the two envelope keys below | HMAC / HKDF | `.env`; Forgejo knows it only if the operator stored it there — it is not a deploy variable | Change and restart; coordinate with the envelope keys first | Every session ends; every unsubscribe link (90-day life) and confirmation link (48-hour life) already sent stops verifying; a deployed environment still on the derived fallback loses every sealed simulcast and Bandsintown key |
| `SIMULCAST_ENCRYPTION_KEY` | Creators' third-party stream keys in `simulcast_destinations.stream_key` | AES-256-GCM envelope `enc:v1:<iv>:<tag>:<ct>` bound to the row id; exactly 32 bytes as hex or base64 | `.env` and the Forgejo secret | There is one key and no key ring: rotate by decrypting with the old key and re-encrypting with the new, as a deliberate procedure; changing the variable alone makes every row unreadable | Until re-encryption completes, destinations show an empty prefix and are not forwarded. Back the key up with the database: without it the credentials must be re-entered |
| `BANDSINTOWN_ENCRYPTION_KEY` | Per-artist Bandsintown keys in `creator_bandsintown_configs.encrypted_api_key` | Same envelope | `.env` and Forgejo; unset, derived from `SIMULCAST_ENCRYPTION_KEY` (production) or `BETTER_AUTH_SECRET` | Rotate, then re-enter each artist's key — there is no re-encryption command for these | Stored keys become unreadable until re-entered (`bandsintown_key_unreadable` in the journal) |
| `IMGPROXY_KEY`, `IMGPROXY_SALT` | Signed derivative URLs | Hex-encoded HMAC pair | `.env`, Forgejo, the imgproxy container | Rotate together | Every previously signed URL dies; derivatives re-render on request |
| Garage platform key (`S3_*`) | Object read-write access to the platform bucket | S3 access-key pair | `.env`, Forgejo, tusd and Liquidsoap environments | `garage key delete`, issue, allow, update every consumer, restart | None beyond the restarts, if done in one pass |
| Garage imgproxy key (`GARAGE_IMGPROXY_*`) | Read-only bucket access for imgproxy | S3 access-key pair | `.env`, Forgejo, the imgproxy container | Re-issue; must stay read-only | Derivatives fail until the container restarts |
| Garage backup key | Read-only sync for backups | S3 access-key pair | The backup unit's environment | `garage key delete` | Backups stop until re-issued |
| Garage `admin_token`, `metrics_token` | Admin API on `:3903`; metrics | Static tokens in `garage.toml` | `garage.toml`, `.env` as `GARAGE_ADMIN_TOKEN`, Forgejo | Change together, restart Garage | The API's multipart cleanup fails until updated |
| Garage `rpc_secret` | Cluster node identity | Shared secret in `garage.toml` | `garage.toml` | Full cluster restart | Possession lets a node join the cluster; treat as root |
| PostgreSQL application password | The API's database connection | Password in `DATABASE_URL` | `.env` | `ALTER ROLE … PASSWORD`, update, restart | None if done in one pass |
| `snc_backup` password | Read-only dumps | Password in `~/.pgpass` | The backup host | Rotate with the quarterly review | Backups fail until updated |
| `TUSD_HOOK_SECRET` | Authenticates tusd to the API's hooks | Shared secret, at least 32 characters, compared in constant time | `.env` and on the tusd unit's command line | Rotate both places, restart both | Uploads refused until both match |
| `SRS_CALLBACK_SECRET` | Authenticates SRS publish, unpublish and forward callbacks | Shared secret in the callback URL | `srs.conf` and `.env` | Rotate both, restart | Live-state tracking fails until both match; keep SRS at `warn` so the URL is never logged |
| `PLAYOUT_CALLBACK_SECRET` | Bearer for Liquidsoap's callbacks and the API's Harbor control calls | Shared secret, at least 32 characters | `.env` and the Liquidsoap container | Rotate both, restart | Playout control fails until both match |
| `PLAYOUT_STREAM_KEY` | Liquidsoap's publish to SRS | Stream key | `srs.conf`/SRS auth and `.env` | Rotate both | Scheduled playout drops until both match |
| `PHOTO_WORKER_SECRET` | HMAC over each bridge request and response, with a nonce and body digest | Shared secret, at least 32 characters | `.env`, Forgejo, the worker host | Rotate both | Photo jobs fail (503 on dispatch) until both match |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe API access; webhook authenticity | Restricted or secret key; endpoint signing secret | `.env`, Forgejo | Roll in the dashboard, update both homes, restart | Old webhooks fail verification until updated |
| `SHOPIFY_STOREFRONT_TOKEN` | Storefront API access | Access token of a custom app | `.env`, Forgejo | Roll or re-issue in Shopify admin | Merch returns 503 until updated |
| `GOOGLE_*`, `APPLE_*`, `TWITCH_*`, `YOUTUBE_*`, `MASTODON_REDIRECT_URI` | OAuth client secrets for sign-in and connect flows | Provider-issued secrets | `.env`, Forgejo | Roll in each console | That provider's sign-in fails until updated |
| `SEAFILE_OIDC_CLIENT_SECRET` | The trusted OIDC client's secret | Secret, stored SHA-256-hashed in `oauth_clients` | `.env` | Rotate and restart (the client row is upserted at start) | Seafile logins fail until Seafile has the new secret |
| `mastodon_apps.client_secret` | Per-instance OAuth app registrations | Provider-issued | PostgreSQL | Re-run the start flow for the instance | — |
| `BANDSINTOWN_APP_ID` | Platform fallback API key | Provider-issued | `.env`, Forgejo | Roll at Bandsintown | Show syncs fail for artists without a per-artist key |
| `SMTP_PASS` | Relay authentication | Provider password | `.env`, Forgejo | Roll at the relay | Sending fails (503/502) until updated |
| `jwks` table | OIDC and JWT signing keys | RS256 key pairs; the private key is a column | PostgreSQL — so every dump holds it | Not automated: retire and add a key; clients fetch JWKS by URL | Old tokens verify until the key is removed; a leaked dump lets an attacker mint platform OIDC tokens until the keys change |
| `accounts.password` | Credential passwords | One-way hashes (Better Auth's scheme) | PostgreSQL | Reset through the password-reset flow | — |
| `sessions.token`, OAuth access and refresh tokens | Live sessions and provider grants | Random tokens, stored in plain text | PostgreSQL | Delete rows to revoke | A leaked dump is a set of live sessions until they expire or are deleted |
| `stream_keys.key_hash` / `key_prefix` | Creator RTMP keys | SHA-256 of the key; an 11-character prefix for display | PostgreSQL | Revoke and re-create | — |
| `invite_tokens.token_hash` | Invitation tokens | SHA-256 of a 256-bit random token; 7-day expiry | PostgreSQL | — | — |
| `verifications.value` | One-time codes and verification tokens | Hashed; 10-minute expiry | PostgreSQL | — | — |
| TLS certificates and the ACME account key | HTTPS on every public hostname | Caddy-managed | Caddy's data directory on the edge host | Automatic renewal; recreate the account to revoke | — |
| Proxmox passwords, API tokens, `/etc/pve` | Host and cluster control; storage credentials (backup targets) | Per-user credentials and secrets in the cluster file system | Proxmox | Quarterly review; rotate on departure | — |
| SSH host keys and the deploy key pair | Host access; Forgejo → host deploys | Ed25519/RSA keys | Hosts; `PROD_SSH_PRIVATE_KEY` in Forgejo | Rotate on departure or suspicion | Deploys fail until the public half is replaced |
| `TEST_CONTROL_SECRET` | The e2e test-control endpoints | Shared secret | Development and CI only | — | Production refuses the e2e profile at startup; its presence in a deployed environment is a finding |

Two rules follow from the table. First, the database is a key store: a dump holds
signing keys, session tokens and password hashes, so dump handling is key handling.
Second, every shared secret has exactly the two homes named in its row; rotating one
without the other is how a retired secret comes back at the next deploy.

## Vulnerability remediation SLA

| Severity | Window | Typical findings | Sources |
|---|---|---|---|
| **Critical** | Mitigate within 24 hours; fix within 7 days | Remote code execution, authentication bypass, secret exposure, an actively exploited path | Advisories for the pinned images and packages; host and Proxmox security notices; an incident that exposed the weakness |
| **High** | 30 days | Privilege escalation, injection, a vulnerable dependency with a known exploit | `bun audit --audit-level=high` — it runs in `test-and-build.yml` and in both deploy workflows and fails the build at high or above |
| **Medium** | 90 days | Denial of service, information disclosure with a precondition | Dependency and image advisories |
| **Low** | Next planned release, at most 180 days | Hardening findings, hygiene | Scans, reviews |

- **Secrets** are caught by gitleaks before commit (the pre-commit hook) and again in
  CI, which scans the full history and the working tree and gates the build; a secret that
  reached the repository is rotated first and then removed from history — removal alone
  changes nothing for anyone who already saw it.
- **Images and hosts.** Every service image in `docker-compose.yml` (PostgreSQL, SRS,
  Garage, Mailpit, imgproxy, tusd, Caddy) and the Liquidsoap base in `liquidsoap/Dockerfile`
  is pinned to an explicit version. A tag bump is a reviewed change like any other. Host
  packages, Proxmox and Forgejo are patched in a monthly maintenance window, and the
  month's image updates are reviewed in the same sitting.
- **An exception** is a row in the risk register: the asset, the advisory, the
  compensating control, an expiry no longer than the window it replaces, and the
  approver. It is re-evaluated at every review, and an expired exception is a finding.

## Risk register

Scored as likelihood × impact on 1–5 scales: 15 and above is high, 8–14 medium, 7 and
below low. Each row has an owner, a treatment (mitigate, accept, transfer, avoid) and a
review date; an accepted risk states who accepted it and why.

| Id | Risk | L | I | Score | Treatment | Owner / review |
|---|---|---|---|---|---|---|
| R-01 | The edge access log records request headers (including session cookies and `Authorization`) and full URIs with signed tokens, readable by root on the edge host and shippable by any future log shipper | 5 | 4 | 20 High | Mitigate: configure Caddy's filter encoder to drop `Cookie`, `Authorization` and the query string; restrict the file to the Caddy user; rotate by time. Until then, treat `/var/log/caddy/access.log` as a credential store | Operations / next deploy |
| R-02 | No point-in-time recovery: a restore loses up to 24 hours of writes | 3 | 4 | 12 Medium | Accept for a single-node deployment; revisit WAL archiving when a second node exists. Stripe state is rebuilt from Stripe | Operations / annual |
| R-03 | Logs have no time-based retention (journald is size-based; Caddy rotates by size) | 4 | 3 | 12 Medium | Mitigate: set a 90-day `MaxRetentionSec` on every host and a time limit in the Caddy log snippet | Operations / next maintenance window |
| R-04 | A single Proxmox host: its loss is a full outage (RTO 8 hours) | 2 | 5 | 10 Medium | Accept: off-site `vzdump`, daily dumps and Garage syncs; revisit with a second node | Operations / annual |
| R-05 | Untrusted uploads are decoded by FFmpeg on the application host | 2 | 4 | 8 Medium | Mitigate in depth: MIME allowlist at tus `pre-create` and completion, imgproxy source cap, rebuild-on-suspicion in the malicious-upload playbook; revisit isolating media jobs in their own LXC | Platform / annual |
| R-06 | Rate limiters and OAuth state are per-process memory: a restart clears every bucket and a second instance halves the limits | 3 | 3 | 9 Medium | Accept while the API runs as one instance; a load-balanced deployment requires a shared store first | Platform / on scaling |
| R-07 | Admin accounts have no second factor | 3 | 4 | 12 Medium | Mitigate by roadmap item; meanwhile session hygiene, strict auth limits and the account-takeover playbook | Platform / quarterly |
| R-08 | Every secret lives in one `.env` on the application host | 3 | 4 | 12 Medium | Mitigate: `0600`, owned by the service user, encrypted backup; revisit systemd credentials or a secret manager | Operations / annual |
| R-09 | Simulcast key rotation has no key ring; a wrong order makes every destination unreadable | 2 | 3 | 6 Low | Accept with the documented decrypt-re-encrypt procedure and the key backed up with the database | Platform / annual |
| R-10 | Soft-deleted content rows are never purged automatically | 4 | 2 | 8 Medium | Mitigate: review and purge soft-deleted content rows annually after their media is removed | Platform / annual |
| R-11 | Shared secrets have two homes (`.env` and Forgejo); rotating one restores the old value at the next deploy | 3 | 3 | 9 Medium | Mitigate: the rotation steps in this inventory name both; the access review checks they match | Operations / quarterly |
| R-12 | The mailing-list CSV export carries a live opt-out link per recipient | 3 | 3 | 9 Medium | Accept: required for campaigns; handled as sensitive egress, local copies deleted after upload | Operations / annual |
| R-13 | Two configuration files cite deployment guides that do not exist (the production Caddyfile example and the development Garage config point at `garage-deploy.md` and `srs-deploy.md` under `docs/ops`) | 5 | 2 | 10 Medium | Mitigate: write the guides or drop the references | Documentation / next release |
| R-14 | A log aggregator or CI log archive would become a new recipient of client addresses without the in-process redaction | 2 | 3 | 6 Low | Avoid: nothing ships logs off-host until it is in the vendor register with the redaction preserved | Operations / on change |

## Privacy request and appeal log

Requests arrive at `admin@s-nc.org` until a self-serve form exists. Each one is a row;
Colorado requires the six fields marked • for at least 24 months (4 CCR 904-3, Rule 6.11),
and the row also carries what the GDPR's one-month clock (extendable by two months for
complex requests) and Colorado's and California's 45-day clocks (each extendable once
with notice) need. Verification data collected to authenticate a requester is used for
that alone and deleted as soon as the request is handled.

| Field | Content |
|---|---|
| Request id / received at (UTC) / channel • | |
| Jurisdiction claimed (EEA/UK, Colorado, California, other) | |
| Request type (access, correction, deletion, portability, opt-out of sale/targeted advertising, appeal) • | |
| Verification: method, by whom, and confirmation that the verification data was deleted | |
| Processor notifications sent (Stripe, the relay, Shopify — with dates) | |
| Response sent at (UTC) • | |
| Nature of the response (what was exported, corrected, erased or refused) • | |
| Basis for refusing, in whole or in part (the statutory exception relied on) • | |
| Appeal received at / decided at / outcome • | |
| Deletion-ledger entry ids created by this request | |
| Closed by / at | |

An appeal is reviewed by someone other than the original decision-maker, within 45 days
of receipt, and its outcome is recorded on the same row. A complaint to a supervisory
authority or the Attorney General about a request is a new incident record, not a row
here.

## Review cadence

| Record | Cadence | Triggered early by |
|---|---|---|
| Personal-data inventory and deletion ledger format | Annual | A new table with personal data, a new recipient, a new purpose |
| Data classification | Annual | A new data class or a new processing purpose |
| Log inventory | Annual | A new service, a new log destination, a log shipper |
| Cryptographic and key inventory | Annual, and at every rotation | A new secret, a new key-derivation path |
| Vulnerability SLA and exceptions | Quarterly | A new scanner, a new dependency tier |
| Risk register | Quarterly | Any incident, any review finding, any change of topology |
| Privacy-request log | Reviewed quarterly; rows kept per the retention above | A complaint, a regulator inquiry |
| Access review | Quarterly — [access-and-vendor-register.md](access-and-vendor-register.md#quarterly-access-review) | A departure, a suspected compromise |
| Vendor register and security evidence | Annual, and at onboarding | A vendor incident, a new subprocessor |
| Backup restore drill | Quarterly — [backup-and-recovery.md](backup-and-recovery.md#isolated-restore-test-log) | A migration that changes cascades; a change to the backup script |
| Incident plan exercise | Annual — [incident-response.md](incident-response.md#post-incident-review) | A change of role holder |
| Policy documents as a whole (these runbooks and the rest of the documentation) | Annual, versioned in Git | A legal change, an audit finding, a post-incident review |

The annual review is one sitting: each record above is read against the code and the
hosts as they are, corrected in place (never annotated with history — the document states
the current state), and the review is recorded with date, reviewer and changes.

## Control evidence

| Control | Evidence this document produces |
|---|---|
| CTL-GOV-01, CTL-GOV-05 (policy lifecycle, oversight) | The review cadence and the in-place corrections in Git history |
| CTL-GOV-02 (risk strategy) | The scoring method and the risk register |
| CTL-INV-02 (data inventory and classification) | The classification table and the per-class handling |
| CTL-INV-03 (records of processing) | The personal-data inventory: purposes, subjects, categories, storage, retention, erasure limits, recipients |
| CTL-INV-04 (data-action and flow mapping) | The inventory's recipients column, read with the data-flow map in [architecture.md](../architecture.md) |
| CTL-INV-07 (lifecycle and disposal) | Retention and deletion columns, the deletion ledger, backup expiry |
| CTL-CRY-02 (key lifecycle) | The cryptographic inventory with rotation paths and impacts |
| CTL-LOG-01 (logging inventory and retention) | The per-layer log inventory |
| CTL-LOG-06 (privacy request records) | The request log with the six Colorado fields and 24-month retention |
| CTL-CHG-06 (evaluation, testing, exercises) | The drill, exercise and review cadence |
| CTL-IR-08 (Colorado biometric protocols) | The classification statement that no biometric identifiers are processed, with the trigger that would change it |
