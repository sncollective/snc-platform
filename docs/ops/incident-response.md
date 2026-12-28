# Incident Response

Standing procedure for security and privacy incidents on the S/NC platform: who decides
what, how severity is set, how evidence is preserved, which playbooks apply, and how a
breach notification decision is reached and recorded. Recovery mechanics live in
[backup-and-recovery.md](backup-and-recovery.md); the data referenced during impact
assessment lives in [data-and-log-inventory.md](data-and-log-inventory.md); vendor
contacts live in [access-and-vendor-register.md](access-and-vendor-register.md).

## Roles

One person may hold several roles on a small team, but Commander and Evidence are held by
different people whenever the team has two people available, because the person ordering
containment should not be the only one recording what containment changed.

| Role | Owns | Does not |
|---|---|---|
| **Commander** | Declares the incident and its severity, owns the timeline and the decision log, authorizes containment and recovery steps, decides when the incident closes, chairs the post-incident review | Run forensic capture single-handedly |
| **Containment** | Executes the technical response: isolating hosts, rotating credentials, stopping services, applying fixes | Change evidence-bearing state without logging the change and its time |
| **Evidence / Forensics** | Preserves snapshots, logs and database extracts before they rotate; maintains the chain of custody; establishes root cause and scope | Decide notifications |
| **Communications** | Member, creator, user and public messages; status updates; the breach register; liaison with vendors and, where required, regulators and the Attorney General | Commit to a notification before the Commander has signed the decision record |

The platform operator is Commander unless unavailable or implicated, in which case the
next-most-senior member takes it. Names, phone numbers and the vendor incident contacts are
kept in the password manager's incident contact entry and in the printed copy of this
runbook; the repository carries none, by design.

## Severity

| Severity | Definition | Examples on this platform | Engage | Escalate to |
|---|---|---|---|---|
| **SEV-1** | Confirmed or ongoing compromise of personal data, credentials or production integrity, or total loss of a production service | Database or Garage exposed with evidence of access; forged Stripe events recorded; ransomware on the application host; Proxmox host lost | Immediately, all roles | Every member the same day; a personal-data breach starts the notification clock below |
| **SEV-2** | A single account, creator or service compromised or contained exposure; a major feature down | Admin account takeover; a malicious file served to viewers; SMTP credential leak; Liquidsoap or SRS down | Within 4 hours | Operator the same day; members in the weekly summary |
| **SEV-3** | Security event with limited impact that needs a fix but put no data at risk | Sustained rate-limit exhaustion; a failed intrusion attempt that reached a service; a member violating this policy | Next business day | Weekly summary |
| **SEV-4** | Suspicion or hygiene finding without corroborated impact | A suspicious log line; a dependency advisory below the SLA window | Backlog | Monthly review |

Severity is set at declaration, can be raised by anyone on the response, and is lowered
only by the Commander with the reason in the decision log.

## Lifecycle

1. **Detect.** Sources: API audit events (`"event"` keys in the `snc-api` journal — see
   [logging.md](../logging.md)), Caddy's access log, Forgejo and Proxmox task logs, vendor
   notices (Stripe, the SMTP relay, OAuth providers), and reports to `admin@s-nc.org`.
2. **Triage and declare.** The Commander records the incident (template below) and sets
   severity. A SEV-1 or SEV-2 declaration timestamps "aware of a possible personal data
   breach", which is when the GDPR 72-hour clock starts — not the later moment the breach
   is confirmed.
3. **Preserve, then contain.** Evidence captures state; containment changes it. Preserve
   first whenever preserving does not extend the harm (a snapshot before a host is
   rebuilt, a journal export before a service is restarted). When it would — an attacker
   is active, mail is being sent — contain first and record exactly what was changed and
   when so the Evidence role can reconstruct the pre-containment state from what was
   already captured.
4. **Eradicate and recover.** Remove the cause, rotate what it touched, restore from
   [backup-and-recovery.md](backup-and-recovery.md) where data was lost, and validate
   before closing.
5. **Assess and decide notifications** (tree below). Every personal-data breach is
   recorded in the breach register whether or not it is notified.
6. **Review.** Within ten business days of closing a SEV-1 or SEV-2 incident, using the
   template at the end. Corrective actions get owners and dates in the
   [risk register](data-and-log-inventory.md#risk-register).

### Incident record (opened at declaration)

| Field | Value |
|---|---|
| Incident id (`INC-<yyyymmdd>-<n>`) / severity / Commander | |
| Detected at (UTC) / how / by whom | |
| Aware of possible personal-data breach at (UTC) | — or the timestamp that starts the clock |
| Systems, hosts, vendors involved | |
| Timeline (UTC, one line per event or action, who) | |
| Decision log (each containment step, its reason, its time) | |
| Evidence items (ids from the chain-of-custody log) | |
| Data and subjects affected (categories from the data inventory, counts, jurisdictions) | |
| Notification decision record | see the tree below |
| Closed at (UTC) / by | |

## Forensic preservation

Capture in this order, since later steps can change earlier evidence:

1. **Running state, read-only.** `pg_stat_activity` (`SELECT pid, usename, client_addr,
   state, query_start, left(query, 200) FROM pg_stat_activity;`), `ss -tlnp`, `ps auxww`,
   `docker ps` — each redirected to a file with its capture time in the name.
2. **Logs.** `journalctl -u snc-api -u snc-web --since <start> --until <end> -o
   short-iso`, the same for `snc-tusd`; copy `/var/log/caddy/access.log*` (JSON, rotated
   at 100 MiB with five kept); `docker logs --since <start> <container>` for SRS, Garage,
   imgproxy and Liquidsoap; the Proxmox task log under `/var/log/pve/tasks/`; Forgejo's
   Actions run logs for the window.
3. **Database.** `scripts/ops/backup-postgres.sh --output-dir <evidence dir>` for a full
   copy, or `pg_dump --format=custom --table=<name>` for the tables at issue. A full dump
   is the default: cascades and job payloads are evidence too.
4. **Host image.** `vzdump <vmid or ctid> --mode snapshot --storage <backup storage>` on
   Proxmox gives a bootable image of the container as it was; keep it until the incident
   closes.
5. **Hash and freeze.** `sha256sum * > SHA256SUMS` in the evidence directory, then
   `chmod a-w` the directory and copy it off-host to read-only storage. Record every item
   in the chain-of-custody log.

### Chain-of-custody log

| Item | Description | Source host | Collected by / at (UTC) | Method | SHA-256 | Location | Transfers (from → to, by, at) |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

Evidence containing personal data (a database dump, a journal with IP addresses) is
personal data: it is access-restricted to the response, kept only until the incident and
any notification obligation close, and its destruction is recorded in the incident record.

## Playbooks

Each playbook follows preserve → contain → eradicate → recover → assess. The `event` names
are the API's structured audit events, found with
`journalctl -u snc-api -o cat | jq 'select(.event == "<name>")'`.

### Account takeover

- **Signals:** `auth_failure` bursts against one account, `role_assigned` or
  `creator_member_added` the member did not make, a changed `users.email` or a new
  `accounts.provider_id`, an unfamiliar `ip_address` on `sessions`, a report from the
  account holder.
- **Preserve:** the user's `sessions`, `accounts`, `user_roles`, `creator_members`,
  `invite_tokens`, `stream_keys` and `simulcast_destinations` rows (ids, not the tokens),
  and the journal for the account's `userId`.
- **Contain:** sign the user out everywhere with `DELETE FROM sessions WHERE user_id =
  '<id>'`, and the OIDC provider's tokens (`oauth_provider_access_tokens`,
  `oauth_refresh_tokens`, `oauth_access_tokens` by `user_id`). Suspend sign-in for the
  account by resetting the credential through Better Auth's password-reset flow only after
  the holder's identity is verified on a trusted channel — never through the address on
  the account, which the attacker may control. An admin account taken over is SEV-1 when
  any role or grant changed, SEV-2 otherwise.
- **Eradicate:** remove `user_roles` and `creator_members` rows the holder did not
  authorize (another admin revokes `admin`: the API refuses self-revocation); revoke
  stream keys the holder does not recognize (`stream_keys.revoked_at`); delete simulcast
  destinations added during the window; re-verify the account's email.
- **Recover:** hand back the account with a fresh password and verified email; have the
  holder re-enter any third-party simulcast key that was exposed (they are write-only
  encrypted at rest and never returned in full).
- **Assess:** what the session could reach — admin exports (`mailing_list_exported`
  carries a live unsubscribe link per recipient), Studio inquiries, the user list with
  email addresses — decides severity and whether a breach occurred.

### Malicious upload

- **Signals:** a viewer or creator report, an unexpected `processing_jobs.error` pattern,
  a file whose stored type differs from its extension, an imgproxy or FFmpeg crash
  cluster.
- **Preserve:** the storage key and `content` row, the uploader's user id and session,
  `processing_jobs` for the content, the contents of `MEDIA_TEMP_DIR` (default
  `/tmp/snc-media`) before the job's cleanup removes them, and the Caddy access log lines
  for `/api/content/<id>/media`.
- **Contain:** soft-delete the content with `DELETE /api/content/:id` as an admin or the
  owning creator: it sets `deleted_at`, removes media and thumbnail from Garage on a
  best-effort basis, and a running job then fails on the missing file and cleans up.
  Storage deletion failures are logged as warnings — remove the object by key if one
  appears. If a decoder exploit is suspected, treat the application host as untrusted:
  stop `snc-api` and rebuild the LXC from its template and a deploy, rather than cleaning
  it in place.
- **Eradicate:** confirm every job for the content is `failed` or terminal; remove
  leftover temp files; suspend the uploader's account if the upload was deliberate.
- **Recover:** restart `snc-api`; re-run the deploy so the host runs the exact tested
  commit.
- **Assess:** the platform never serves a raw storage object directly — media reads pass
  through the API proxy, which sets `Content-Type` from the extension and a
  `Content-Disposition`, and imgproxy refuses sources outside the platform bucket and
  images above its source resolution cap — so exposure is bounded to viewers who fetched
  the file during the window. Count them from the access log.

### Garage or database exposure

- **Signals:** an object-storage or database port reachable from the Internet (Garage
  admin `:3903`, Garage S3 `:3900`, PostgreSQL `:5432`, the API origin `:3000`); a key
  posted or committed; unknown entries in `garage key list`, `garage bucket info`, or
  `\du`; unknown clients in `pg_stat_activity`; `garage_admin_auth_failure` bursts.
- **Preserve:** `garage status`, `garage layout show`, `garage key list`, `garage bucket
  info <bucket>`, a database dump, `pg_stat_activity`, PostgreSQL's log for the window,
  the host firewall rules, and the Caddy access log if a public edge was involved.
- **Contain:** close the path at the firewall first — a private VLAN or host firewall
  rule, not a Caddy change; header parsing and shared secrets cannot substitute for an
  unreachable origin. Then rotate, in this order: Garage API keys (`garage key delete`
  the exposed key, issue the replacement, update `S3_ACCESS_KEY_ID`,
  `S3_SECRET_ACCESS_KEY` and `GARAGE_IMGPROXY_*` in `.env` and the Forgejo secrets, and
  restart `snc-api`, `snc-tusd`, the imgproxy and Liquidsoap containers); the Garage admin
  token (`garage.toml` `admin_token` and `GARAGE_ADMIN_TOKEN`, then restart Garage); the
  database password (`ALTER ROLE <app role> PASSWORD '…'`, update `DATABASE_URL`, restart
  `snc-api`); `GARAGE_ADMIN_TOKEN` and `S3_*` in the Forgejo secrets so the next deploy
  does not restore the leaked values.
- **Eradicate:** remove unknown keys, buckets, roles and objects; verify the API origin,
  Garage admin, SRS API (`:1985`), Liquidsoap Harbor (`:8888`) and the Photo Worker are
  reachable only from their authorized callers.
- **Recover:** run `bun run --filter @snc/api db:encrypt-simulcast-keys -- --check` to
  confirm every simulcast key is still an authenticated envelope; a database that an
  unknown party wrote to is restored from dump and the post-restore erasure replay
  applied, not patched.
- **Assess:** which stores the path reached and for how long. A readable database is a
  breach of every category in the data inventory; a readable bucket is a breach of media,
  images and any personal data inside them.

### Stripe webhook compromise

- **Signals:** `user_subscriptions` or `founder_contributions` rows with no counterpart in
  Stripe, `payment_events` ids Stripe cannot find, a spike in rejected signatures, a
  leaked `STRIPE_WEBHOOK_SECRET` or `STRIPE_SECRET_KEY`.
- **Preserve:** `payment_events`, `user_subscriptions`, `founder_contributions`,
  `founder_supporters` for the window, the journal for `/api/webhooks/stripe`, and the
  Stripe dashboard's webhook deliveries and audit log exports.
- **Contain:** add a new endpoint signing secret in the Stripe dashboard and retire the
  exposed one; put the new value in the Forgejo `STRIPE_WEBHOOK_SECRET` and in `.env`,
  restart `snc-api`. A leaked API key is rolled in the dashboard the same way. Until the
  secret is replaced, set `FEATURE_SUBSCRIPTION=false` and restart so the subscription
  routes are not mounted, if the forgeries are still arriving.
- **Eradicate:** reconcile in one pass — for every local subscription and contribution,
  fetch the Stripe object; cancel subscriptions Stripe does not know, and delete
  contribution rows whose checkout session or invoice Stripe cannot find. Re-send the
  legitimate events for the window from the dashboard; the handler applies each once
  because it deduplicates on `payment_events.id` inside the same transaction as its
  writes.
- **Recover:** re-enable the flag, confirm a `stripe listen` or dashboard test event is
  recorded, and check `/admin/founders` totals against Stripe.
- **Assess:** forged events are an integrity breach of payment records; personal data
  exposure is limited to what the attacker could read with a leaked key — the Stripe
  dashboard's API log says which requests were made.

### SMTP abuse

- **Signals:** a relay notice of spam or a quota spike, bounces for addresses the platform
  never wrote to, a leaked `SMTP_PASS`, `notification_jobs` volumes above the subscriber
  base.
- **Preserve:** `notification_jobs`, `mailing_list_subscribers` with
  `last_confirmation_sent_at` in the window, the relay's send log, and the journal for
  `email_unsubscribe_rejected` and `mailing_list_confirm_rejected`.
- **Contain — the kill switch:** unset `SMTP_HOST` in `.env` and restart `snc-api`. The
  API then raises `EMAIL_NOT_CONFIGURED` (503) on every send, mailing-list signups are
  recorded but no confirmation goes out, and the site stays up. Rotate `SMTP_PASS` at the
  relay in the same step, so a stolen credential stops working whether or not the relay
  noticed.
- **Eradicate:** find the source — a stolen relay credential used outside the application
  (nothing to fix in the platform; the relay logs show it), an abused transactional path
  (every outbound message is one of the classes in [email.md](../email.md), and no
  template relays submitter text to a third party), or a compromised admin exporting the
  mailing list (`mailing_list_exported` in the journal). Fix the path; re-enable sending
  only after the relay confirms the abuse stopped.
- **Recover:** restore `SMTP_HOST` with the new credential, restart, and send a test
  through the sign-in OTP flow. Confirm SPF, DKIM and DMARC still pass for `EMAIL_FROM`.
- **Assess:** unsolicited mail to people who had opted out is a compliance incident
  (CAN-SPAM; GDPR consent) even without a data breach: compare the relay's recipient list
  for the window against `notification_preferences` and `mailing_list_subscribers.status`.

### Host loss

Loss of the Proxmox host, an LXC, or the Forgejo instance.

- **Preserve:** whatever survives — the backup storage's `vzdump` images, the latest
  database dumps and their sidecars, the Garage sync and metadata snapshot, the password
  manager's configuration copy. Record the last good timestamp of each.
- **Contain:** repoint DNS or put up the maintenance response so users are not left with
  timeouts; revoke the lost host's outbound credentials if its disk is unrecoverable and
  unencrypted (every secret in `.env`, the Garage keys, the SMTP credential).
- **Recover, in dependency order:** Proxmox and networking → PostgreSQL LXC with the dump
  restored → Garage metadata then objects → Caddy, `snc-api`, `snc-web`, `snc-tusd` →
  SRS and Liquidsoap → Forgejo (if hosted on the lost host: restore its dump before the
  first deploy, which needs it). Apply the deletion ledger replay before the API serves.
  The RTO target is 8 hours for a full rebuild; the measured time goes in the incident
  record.
- **Assess:** host loss is an availability incident; it becomes a personal-data breach
  only if the lost disk was not encrypted and cannot be recovered.

## Breach assessment and notification decision tree

Work the questions in order and record each answer in the notification decision record.
A negative answer at any step is recorded with its reason, not skipped.

1. **Is personal data involved?** Use the [personal-data inventory](data-and-log-inventory.md#personal-data-inventory):
   confidentiality (read or copied), integrity (altered), or availability (lost or
   unusable — ransomware and unrecoverable corruption count). If no personal data is
   involved, no breach notification duty arises; the incident still closes through review.
2. **Which categories, and are any enhanced-risk?** Credential hashes, government or
   financial identifiers, health or biometric data, children's data, private messages and
   free-text inquiries raise the risk level; public content does not.
3. **Was it protected?** Simulcast stream keys, Bandsintown keys and password hashes are
   encrypted or hashed at rest; session tokens, OAuth tokens, email addresses, names,
   IP addresses and inquiry text are stored as plain data inside the database. Treat the
   database and bucket as unencrypted unless the lost medium is verified encrypted — do
   not infer it from the host's capabilities.
4. **Is misuse likely?** Colorado requires a prompt, good-faith investigation of the
   likelihood of misuse; the GDPR asks whether the breach is unlikely to result in a risk.
   Record the facts relied on: who could have received the data, whether it was returned
   or deleted, whether credentials were reset before any use, the time window.
5. **How many people, and where?** Counts by jurisdiction from the affected tables
   (`sessions.ip_address` is the only location signal for accounts without a billing
   country; Stripe holds billing countries for customers). Colorado duties attach to
   Colorado residents; GDPR duties attach to people in the EEA regardless of the
   cooperative's location; other states' laws are checked with counsel.
6. **Which role is S/NC in?** Controller for platform accounts, content metadata,
   inquiries, the mailing list and chat. The SMTP relay, Stripe, Shopify and the OAuth
   providers act as processors or independent controllers per the
   [third-party register](access-and-vendor-register.md#third-party-and-subprocessor-register);
   an incident at one of them is reported to S/NC under its contract (Colorado requires a
   third-party agent to notify the covered entity within 24 hours of discovery), and S/NC
   then runs this tree for its own notification duties.
7. **Decide and record.**

| Regime | Duty | Timing | Content | Record |
|---|---|---|---|---|
| GDPR Art. 33 | Notify the supervisory authority unless the breach is unlikely to risk rights and freedoms | Without undue delay, where feasible within 72 hours of awareness; a late notice states why | Nature of the breach, categories and approximate numbers of people and records, likely consequences, measures taken, contact point | Every breach — notified or not — goes in the breach register (Art. 33(5)) |
| GDPR Art. 34 | Communicate to the affected people when high risk | Without undue delay, in clear language | Same as above plus what the person can do | Exceptions, each justified in the record: data rendered unintelligible (encryption), later measures that make the high risk no longer likely, or disproportionate effort replaced by a public notice |
| GDPR Art. 33(2) | Processor notifies controller | Without undue delay | — | Applies when S/NC acts as a processor; not the current posture for platform data |
| Colorado C.R.S. § 6-1-716 | Notify affected Colorado residents after a determination that a breach of *personal information* occurred | Within 30 days after the date of determination | Nature of the breach, date, types of personal information, contact details, and the credit-reporting and FTC/Attorney General contact information the statute lists | The investigation and its determination, with the date of determination |
| Colorado C.R.S. § 6-1-716 | Notify the Attorney General when the residents notified number 500 or more | Within the 30-day window | The statute's Attorney General notice fields | Copy of the notice |
| Colorado C.R.S. § 6-1-716 | Keep a log of breaches for which notice was not required | For three years | — | The breach register serves as this log |
| Colorado C.R.S. § 6-1-716 | Third-party agents notify the covered entity | Within 24 hours of discovery | — | Vendor contracts in the register require it; record the time received |

Colorado's statutory "personal information" is narrower than the GDPR's: a name with a
government identifier, financial account plus access code, health or biometric data, or an
online account credential. A leaked `accounts.password` hash is an account credential;
that it is hashed weighs in the misuse analysis but does not by itself remove the duty.
Confirm the current statutory text with counsel before any notice is sent.

### Notification decision record

| Field | Value |
|---|---|
| Incident id / severity | |
| Aware at (UTC) / determined at (UTC) | — the two clocks |
| Personal data involved: categories, tables, counts | |
| Protection in force (encryption, hashing) and evidence for it | |
| Misuse-likelihood determination and the facts relied on | |
| People affected by jurisdiction | |
| S/NC role (controller / processor) and vendors involved | |
| GDPR Art. 33: notified? authority, reference, at (UTC); if not, why | |
| GDPR Art. 34: communicated? channel, at (UTC); if not, which exception | |
| Colorado: residents notified? count, at (UTC); Attorney General notified? | |
| Other jurisdictions: evaluated by whom, outcome | |
| Decided by / approved by | |

## Post-incident review

Held within ten business days of closing a SEV-1 or SEV-2 incident; the Commander writes
it, the response attends, and it is blameless — the question is what allowed the event,
not who tripped.

| Section | Content |
|---|---|
| Summary | Two sentences a member can act on |
| Timeline | From the incident record, condensed |
| Root cause | The mechanism, not the symptom; name the control that should have caught it |
| Impact | People, data, services, revenue, downtime — measured where possible |
| What worked / what did not | Detection, roles, communication, tooling, runbook accuracy |
| Corrective actions | Each with an owner, a due date, and the control it strengthens; they enter the [risk register](data-and-log-inventory.md#risk-register) |
| Documents to amend | This runbook, the data inventory, the vendor register, the architecture boundary invariants — updated in the same delivery |

An exercise of this plan — a declared tabletop scenario walked through with the contact
tree — runs at least annually and after any change of role holder; the exercise record is
the evidence that the plan is more than text.

## Control evidence

| Control | Evidence this runbook produces |
|---|---|
| CTL-IR-01 (plan lifecycle) | This runbook, the annual exercise record, revision history in Git |
| CTL-IR-02 (triage and escalation) | Severity table, the incident record with detection and awareness timestamps |
| CTL-IR-03 (containment and eradication) | The playbooks and the decision log of containment steps |
| CTL-IR-04 (investigation and lessons learned) | Chain-of-custody log, root-cause section, corrective actions |
| CTL-IR-05, CTL-IR-06, CTL-IR-07 (notification) | The decision tree and the notification decision record |
| CTL-LOG-07 (forensic integrity) | Hashed, frozen evidence with transfers logged |
| CTL-AVL-06 (recovery communications) | The Communications role and the host-loss playbook |
| CTL-VND-06 (supplier incident participation) | Vendor incident contacts in the register; processor-notice timestamps in the decision record |
