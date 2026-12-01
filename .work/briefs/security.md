# Security brief (`security` tag)

Adds to the design, implementation and reviews of any item touching authz, tenant isolation,
SSRF, callback authentication, S3 ownership or PII and secret handling. Read with the base brief;
raise anything only an operator can decide rather than choosing silently.

## Authorization and tenant isolation

- Two gates, never confused: **org roles** (`requireRole("admin" | "stakeholder")`) guard platform
  surfaces; **creator membership** guards creator surfaces. A creator route chains `requireAuth`
  then `requireCreatorChannelPermission(permission)` for a `:channelId`, or calls
  `requireCreatorPermission(userId, creatorId, permission, roles)` inside the service. Admin role
  short-circuits creator checks; no one else's does.
- Tenant scope is **derived from the database ownership row, never from caller input**. Resolve
  the channel / content / press row first, then filter every read and write by its `creatorId`
  (`channel-derived-pool-scope-query-guard`). A request body or query `creatorId` is a hint to
  verify, not authority.
- A resource the caller may not see responds 404, not 403, when its existence would leak (a
  foreign creator's channel). Log the refusal with ids only.
- Every new route gets an integration test per role that must be refused.

## SSRF on external URLs

- Any URL the server will fetch or forward to is validated before use: simulcast `rtmpUrl` through
  `isAllowedSimulcastRtmpUrl` (scheme and port allowlist, private / link-local / internal host and
  embedded-IP rejection, built-in platform domains), Mastodon `instanceDomain` through the
  `isPublicHostname` refine. Reuse those; do not write a looser check.
- Webhooks and outbound fetches take a configured base URL, not a request-supplied one. A redirect
  is not followed across origins without re-validating the target.

## Callback and secret verification

- Every machine-facing callback authenticates with a shared secret compared in constant time, and
  **fails closed when the secret is unset in production**: `PLAYOUT_CALLBACK_SECRET` gates the
  Liquidsoap harbor mutating endpoints and the control client, `SRS_CALLBACK_SECRET` gates SRS
  HTTP callbacks (dev-only fail-open logs a startup warning), Stripe webhooks verify the
  signature over the raw body before an idempotent insert.
- tusd hooks check two identities and neither substitutes for the other: `TUSD_HOOK_SECRET` on
  the hook URL proves the caller is tusd (fail-closed when unset in production; dev-only
  fail-open logs a startup warning), and the cookie or Authorization header tusd forwards in the
  body identifies the uploading user. `post-finish` authorizes that user against the target
  resource and confirms the storage key is a `tus/` upload object **before** any copy or delete,
  because the canonical key is derived from caller-supplied metadata.
- The test-control surface is e2e-only: it refuses without `TEST_CONTROL_PROFILE=e2e` and
  `x-test-control-secret`, and `TEST_CONTROL_PROFILE` must never be set in production.
- A new callback without a verified secret is a review blocker, not a follow-up.

## S3 multipart ownership

- `sign-part`, `list-parts`, `complete` and `abort` re-check that the `uploadId` and `key` belong
  to the calling user (or a creator they may manage) before the S3 call; `requireAuth` alone is
  not an ownership check. The canonical key layout encodes the owner so the check is a parse, not
  a lookup by caller-supplied id. A completed upload must leave no orphaned parts in the bucket.

## PII and secrets in logs and payloads

- Pino redacts `authorization`, `cookie` and `x-api-key` headers; add a `redact` path for any new
  header or body field carrying a token. Never log env values, session tokens, stream keys or
  email bodies at `info`.
- Callback payloads are allowlisted before persistence: store the fields the product needs, never
  the raw request (the RTMP `on_publish` payload is redacted so stream keys never reach event or
  session rows). No interpolated user strings in log messages; pass them as structured fields.
