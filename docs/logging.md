# Logging

The API uses [Pino](https://getpino.io/) for structured JSON logging. Every log line is machine-parseable. In development, `pino-pretty` makes them human-readable too. The Web SSR logger uses the same JSON format and redaction paths.

## Setup

One API root logger, configured in `logging/logger.ts`, and one lazily constructed Web SSR logger share their credential-redaction contract. Log level comes from the `LOG_LEVEL` env var. Sensitive headers (`authorization`, `cookie`, `x-api-key`) are automatically redacted — they show up as `[REDACTED]` in output, as are the photo-worker signature headers, `password`, `secret`, `accessToken` and `refreshToken` fields at the top level or one level deep (plus `req.query.secret`), the Bandsintown `apiKey` and `app_id` fields, and email unsubscribe tokens (`unsubscribeToken`, and `token` under `req.body` or `req.query`), as well as mailing-list confirmation tokens (`confirmToken`; a confirmation request's own token arrives as `req.body.token`, already covered). MFA setup responses receive defense-in-depth redaction for `totpURI` and `backupCodes` at the top level and one level deep. Privacy-request intake's `subjectEmail` is redacted at the top level and one level deep (`*.subjectEmail`); it is accepted only to derive the keyed subject hash and is never deliberately logged. DMCA `claimantEmail` receives the same top-level and one-level-deep redaction; claimant names, work descriptions, and resolution notes are excluded from audit call sites rather than logged and redacted. Presigned response redirects are covered by `res.headers.location` and `res.headers["location"]`, so signed `Location` URLs never enter API or Web SSR logs. Authenticator codes, backup codes, TOTP secrets, and setup URIs are never deliberately logged; redaction cannot remove a secret interpolated into a free-form string, so audit call sites use fixed messages and IDs only.

Redaction is keyed on field names and cannot see inside a string, so a secret must never be interpolated into a message or a URL field. The Bandsintown client follows this rule by construction: a failed transport request is mapped to a fixed error code without reading the thrown message, which quotes the full request URL including `app_id`, and a sync failure is logged as `{ creatorId, code }` only.

## Edge access logs

The production Caddy example writes JSON access logs through the `filter` encoder. It deletes the request `Cookie`, `Authorization`, and `X-Api-Key` header fields, deletes any logged `Set-Cookie` response header field, and deletes response `Location` fields so application redirects cannot log live presigned URLs. It replaces `token`, `secret`, `code`, `X-Amz-Signature`, `X-Amz-Credential`, and `X-Amz-Security-Token` query-parameter values in the logged request URI with `REDACTED`. These transformations happen before the entry reaches the journal, file output, or Loki shipping path.

## Request logging

Every HTTP request gets its own child logger via `hono-pino` middleware. It's available in route handlers as `c.var.logger`. Each request logger automatically carries:

- `requestId` — from the `x-request-id` header, or a generated UUID
- `method` and `path` — what was called
- `statusCode` and `responseTime` — how it went
- `userId` — added on response if the request was authenticated

You don't need to add any of this manually. Just use `c.var.logger` and the context follows.

```typescript
c.var.logger.info({ contentId }, "Content published");
c.var.logger.warn({ error: result.error.message, key }, "Failed to delete file");
```

## Background jobs

Jobs don't have request context, so they create a child logger from the root with job-specific fields:

```typescript
const logger = rootLogger.child({
  jobId: job.id,
  contentId,
  queue: JOB_QUEUES.TRANSCODE,
});

logger.info({ videoCodec: probe.videoCodec }, "Codec requires transcoding");
logger.error({ error: formatErrorMessage(e) }, "Transcode failed");
```

Every job log line includes the job ID and queue name. You can trace a single job's lifecycle by filtering on `jobId`.

## Log levels

Three levels in practice:

| Level | When | Examples |
|-------|------|---------|
| **info** | Successful operations, state changes | "Server started", "Transcode complete", "New user registered" |
| **warn** | Something degraded but didn't break | "Failed to delete old file", "Authentication failed", "Liquidsoap unreachable" |
| **error** | Something broke and needs attention | "Unhandled error", "Playout ingest failed", "FFmpeg error" |

We don't use `debug` in production code. If you need to trace something, add a targeted `info` log, get the data, and remove it.

## Audit events

Security-relevant actions get structured audit fields. These all include an `event` key for filtering:

```typescript
// Auth failure
logger.warn({
  event: "auth_failure",
  path: c.req.path,
  method: c.req.method,
  ip: getClientIp(c),
}, "Authentication failed — no valid session");

// Role change
logger.info({
  event: "role_assigned",
  actorId: admin.id,
  targetUserId: userId,
  role,
  ip: getClientIp(c),
}, "Admin role assigned");
```

`ip` comes from `getClientIp(c)` in `apps/api/src/lib/request-helpers.ts`, which returns the address the reverse proxy observed: the rightmost non-empty `X-Forwarded-For` value when that header is present, otherwise a non-empty `X-Real-IP`. For a request with neither header it returns `null`, so these examples log `ip: null` for internal calls — the web server's direct `API_INTERNAL_URL` requests and machine callbacks — which is expected and not a proxy error. It is never the first `X-Forwarded-For` value, which a client can set itself; see [auth.md](auth.md) for the proxy and SSR rules.

Current audit events:

- Access and identity: `auth_failure`, `auth_login_succeeded`, `auth_login_failed`, `password_changed`, `password_compromised_rejected`, `hibp_check_unavailable`, `sessions_revoked`, `mfa_enabled`, `mfa_disabled`, `mfa_verified`, `mfa_failed`, `mfa_backup_codes_regenerated`, `mfa_email_otp_blocked`, `admin_mfa_required`, `authz_denial`, `creator_authz_denial`, `creator_authz_admin_bypass`, `role_assigned`, `role_revoked`, `user_signup`, and `multipart_upload_ownership_refused` (a multipart follow-up whose `uploadId`, user, or key does not match a live session; logged because its response is a non-leaking 404, which `errorHandler` does not log).
- Invites: `invite_created`, `invite_accepted`, and `invite_email_mismatch`.
- DMCA: `dmca_notice_created`, `dmca_takedown_executed`, `dmca_notice_rejected`, `dmca_counter_notice_received`, `dmca_litigation_hold_recorded`, `dmca_content_restored`, `dmca_notice_closed`, `dmca_notifications_recorded`, `dmca_strike_retracted`, and `dmca_repeat_infringer_action`. These events carry only operation metadata and non-PII identifiers such as `actorId`, `noticeId`, `contentId`, `creatorId`, `strikeId`, `status`, and `ip`; restoration may add the boolean `claimantForwardUnrecorded`. Claimant contact details, work descriptions, and free-form resolution notes never appear.
- Privacy: `user_data_exported` carries exactly `event`, `userId`, and `emailKeyedDataOmitted`; `user_account_deleted` carries exactly `event`, `userId`, and `emailKeyedDeleted`. These self-service events contain **no IP address, email, display name, or password**. Admin `privacy_request_created` and `privacy_request_updated` events carry `actorId`, `requestId`, `requestType`, `status`, and `ip`, matching admin role audits. The raw `subjectEmail` used to derive a request's pseudonymous hash is never included.
- Email: `email_unsubscribe` (a recipient opted out of every email, account notifications and mailing list alike, with the `userId` and `subscriberId` the token named — `null` for whichever it did not — the `source` `one_click_unsubscribe` or `web_unsubscribe`, and whether either store had a row, as `applied`), and `email_unsubscribe_rejected` (an unsubscribe token refused, with its fixed `reason`; never the token).
- Mailing list: `mailing_list_subscribe` (a signup accepted, with the `subscriberId` and whether a confirmation email was `confirmationSent`), `mailing_list_confirmed` (`subscriberId`, `transition`) and `mailing_list_confirm_rejected` (the fixed `reason`, the `subscriberId` when the link verified, and `ip`), `mailing_list_exported` (the admin CSV export, with the actor and `rowCount`), and `mailing_list_admin_unsubscribed` and `mailing_list_admin_deleted` (with the actor and `subscriberId`). The subscriber id is a UUID; the address, the name and either token are never logged. See [email.md](email.md).
- Creator teams: `creator_member_added`, `creator_member_role_updated`, and `creator_member_removed`.
- Streaming: `stream_key_created`, `stream_key_revoked`, `simulcast_destination_refused` (a simulcast destination refused for its host, with `at` set to `save` or `forward`), `simulcast_key_unreadable` (a stored simulcast stream key that could not be decrypted, with the destination id, creator id, `operation` of `list`, `update`, or `forward`, and a fixed `reason`), and `simulcast_key_fallback` (once at startup, when simulcast keys are encrypted with the key derived from `BETTER_AUTH_SECRET` outside development and test).
- Chat: `chat_user_timed_out`, `chat_user_banned`, `chat_user_unbanned`, and `chat_slow_mode_updated`.
- Upload malware scanning: `upload_malware_detected` carries only the purpose, resource ID, and ClamAV signature; `upload_malware_scan_skipped` carries the purpose, resource ID, byte count, and configured limit; `upload_malware_scan_unavailable` records a configured daemon outage; and `upload_malware_scan_limit_misconfigured` alerts that `StreamMaxLength` is below `CLAMAV_MAX_SCAN_BYTES`. No filename, uploader identity, file bytes, or other PII is included.
- External-service security failures: `garage_admin_auth_failure` and `stripe_checkout_required_fields_missing`.
- Bandsintown: `bandsintown_key_unreadable` (a stored per-artist API key that could not be decrypted, or a connection whose platform fallback key has since been removed; logged with the creator id and the fixed code `decrypt_failed`), and `bandsintown_save_failed`, `bandsintown_sync_failed` and `bandsintown_refresh_creator_failed` (an upstream refusal, each with the creator id and the closed client error code only — never a URL, `app_id` or upstream body).

The final observational Better Auth plugin emits `auth_login_succeeded` for completed credential and email-OTP sign-ins and `auth_login_failed` at `warn` for refused attempts. It runs after the MFA and OIDC plugins: an MFA-pending `twoFactorRedirect` emits no premature login-success event, while an OIDC 302 with a real new session still emits success. Login events carry only `event`, `path`, `method`, and, after success, `userId`; they never carry the submitted email or password, a session token, or a raw provider error. Successful password changes emit `password_changed` with the authenticated `userId`. Successful `/revoke-other-sessions` and `/revoke-sessions` calls emit `sessions_revoked` with `userId` and `scope` (`other` or `all`); failed mutations are not logged as successes.

When optional HIBP screening rejects a breached candidate, `password_compromised_rejected` is emitted at `warn` with only `event`, `path`, and `method`. If the HIBP range request cannot complete or returns non-200, `hibp_check_unavailable` is emitted at `warn` with a fixed `reason` such as `timeout`, `network_error`, or `http_503`, and the password flow continues. Neither event includes the candidate password, SHA-1 digest or suffix, range prefix, email address, or upstream response body.

Verified initial TOTP enrollment emits `mfa_enabled`; subsequent TOTP and single-use backup-code successes emit `mfa_verified` with `factor` set to `totp` or `backup_code`. Failed verification emits `mfa_failed` at `warn` with the factor and a user id only when Better Auth has established one. Password-checked backup-code rotation emits `mfa_backup_codes_regenerated`, and successful disable emits `mfa_disabled`. `mfa_email_otp_blocked` records a refused passwordless sign-in by user id and path without the address or OTP; `admin_mfa_required` records an admin-only authorization refused pending enrollment. None of these events includes a TOTP secret, `otpauth://` URI, backup code, verification code, password, or session token. OAuth authorization codes, access tokens, and PKCE verifiers are excluded from every audit event.

The `user_signup` event uses the user ID and assigned-role metadata rather than the email address. The unsubscribe events name only the user or subscriber id and a fixed reason; the token is never logged, and because redaction cannot see inside a string, neither is a query string. `creator_authz_denial` records a refused creator permission and `creator_authz_admin_bypass` a grant made through the platform-admin bypass; both name only the user, creator and permission. The invite, creator-team, stream-key, multipart-ownership, chat, and external-service events above use actor, target, and resource IDs rather than email addresses, display names, credentials, or free-form moderation reasons. The multipart refusal carries only the user and upload IDs — never the storage key, which embeds a user-chosen filename. Webhook missing-field logs contain only the field names, never their values.

## Structured context

Always pass context as the first argument (object), message as the second (string). Pino parses the object into structured fields.

```typescript
// Good — structured and filterable
logger.info({ contentId, status: "published" }, "Content published");

// Bad — data buried in a string
logger.info(`Content ${contentId} published with status published`);
```

**Error formatting.** Never pass raw Error objects — Pino won't serialize them usefully. Extract the message:

```typescript
logger.error({ error: e instanceof Error ? e.message : String(e) }, "Upload failed");
```

There's a `formatErrorMessage()` helper in `jobs/handlers/job-error.ts` for this.

## Middleware fallback

In middleware that runs before the request logger (auth, error handler), the child logger might not exist yet. Use the fallback pattern:

```typescript
const logger = c.var?.logger ?? rootLogger;
```

This keeps logging working even at the edges of the request lifecycle.
