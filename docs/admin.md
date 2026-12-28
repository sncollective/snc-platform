# Platform Administration

The admin domain provides user management and role assignment for platform operators. Admin endpoints are always mounted and require authenticated users with the `admin` role. The frontend exposes `/admin` pages where admins can browse and search registered users and manage their platform roles (`/admin`), and review Founder Supporters (`/admin/founders`). The user list is cursor-paginated in order of registration (newest first) and supports an optional case-insensitive search query (`q`) across `name` and `email`.

## How It Works

Platform roles use an **additive model**. Users start with no roles. An admin assigns roles by inserting rows into the `user_roles` join table. The only two platform roles are `admin` and `stakeholder` — defined as `ROLES` in `packages/shared/src/auth.ts`. There is no "creator" role; creator is an entity (a profile), not a role. See [auth.md](auth.md) for the full role system.

**Role assignment** is idempotent. The `POST` endpoint uses `INSERT ... ON CONFLICT DO NOTHING`, so assigning a role a user already has returns the current state without error.

**Role revocation** has a self-protection guard: an admin cannot remove their own `admin` role. This prevents accidental lockout. The `DELETE` endpoint silently succeeds if the role was already absent.

Both assign and revoke operations are **audit-logged** via structured logging. Each log entry includes the event type (`role_assigned` or `role_revoked`), the acting admin's ID, the target user's ID, the role, and the client IP address.

**No feature flag.** Admin is a shipped domain: the `/api/admin` route tree is mounted unconditionally at startup in `apps/api/src/app.ts`. Feature flags exist only for unshipped domains and are documented in [feature-flags.md](feature-flags.md).

On the frontend, the `/admin` route checks access in `beforeLoad`: a signed-out visitor is redirected to login with a return path back to `/admin`, and a signed-in user who does not hold the `admin` role gets `AccessDeniedError` instead of the page.

## Routes

All routes are mounted at `/api/admin` (`apps/api/src/app.ts`).

| Method | Path | Auth | Description | Request Body | Response |
|--------|------|------|-------------|-------------|----------|
| `GET` | `/users` | `admin` | List or search users with roles (cursor-paginated, optional `q` query) | — | `{ items: AdminUser[], nextCursor: string \| null }` |
| `POST` | `/users/:userId/roles` | `admin` | Assign a role to a user (idempotent) | `{ role: "admin" \| "stakeholder" }` | `{ user: AdminUser }` |
| `DELETE` | `/users/:userId/roles` | `admin` | Revoke a role from a user | `{ role: "admin" \| "stakeholder" }` | `{ user: AdminUser }` |
| `GET` | `/founders` | `admin` | List Founder Supporters newest-first with contribution totals and the preference breakdown (cursor-paginated; mounted as its own sub-app ahead of `/api/admin`'s param routes) | — | `AdminFoundersResponse` |

Every route requires both `requireAuth` (session validation, 401 on failure) and `requireRole("admin")` (role check, 403 on failure).

## DMCA notice and repeat-infringer administration

The `/api/admin/dmca` sub-application is mounted ahead of `/api/admin` and uses the same admin
authentication and no-store responses. It operates the public policy published at `/dmca`; public
agent configuration is available without authentication at `GET /api/legal/dmca`.

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/admin/dmca/notices` | Cursor-paginated notices with `status`, `contentId`, `creatorId`, `userId`, and `overduePutBack` filters; `sort=created_desc` or `put_back_due` |
| `POST` | `/api/admin/dmca/notices` | Record a notice, deriving content ownership and a deterministic primary owner where available |
| `GET` | `/api/admin/dmca/notices/:id` | Inspect claimant/work metadata, lifecycle, targets, and statutory timestamps |
| `PATCH` | `/api/admin/dmca/notices/:id/notifications` | Record `subjectNotifiedAt` after takedown and/or `claimantForwardedAt` after counter-notice receipt |
| `POST` | `/api/admin/dmca/notices/:id/takedown` | Reversibly disable the identified content, remove playout-pool entries, and issue at most one strike |
| `POST` | `/api/admin/dmca/notices/:id/reject` | Reject a received notice with required resolution notes |
| `POST` | `/api/admin/dmca/notices/:id/counter-notice` | Record receipt and compute the put-back window |
| `POST` | `/api/admin/dmca/notices/:id/litigation-hold` | Record litigation and keep the hold and strike active |
| `POST` | `/api/admin/dmca/notices/:id/restore` | Resolve under an allowed `restoreBasis`, retract the strike, and restore content when no hold overlaps |
| `POST` | `/api/admin/dmca/notices/:id/close` | Permanently close an eligible notice without restoring content or retracting its strike |
| `GET` | `/api/admin/dmca/strikes` | Cursor-paginated strikes with target/status filters and a rolling active count for one target |
| `POST` | `/api/admin/dmca/strikes/:id/retract` | Retract an active strike with a required reason |

The lifecycle is `received` to `takedown_executed` or `rejected` (or an early `closed`), then
`takedown_executed` to `counter_notice_received`, `restored`, or permanent `closed`. A
counter-notice must resolve through `restored` or `litigation_hold`; direct closure is refused with
409. Litigation hold can resolve through restoration or permanent closure. Takedown and restoration
serialize with the canonical `content` to `dmca_notices` lock order, and repeat-infringer enforcement
then locks `creator_profiles`, preventing overlapping operations from restoring content too early.

Counter-notice receipt computes a 10-business-day earliest and 14-business-day latest put-back time
in `America/New_York`, excluding the receipt day, weekends, all federal holidays, and Inauguration
Day. `no_action_filed` restoration is refused before the earliest time. A `claimant_withdrawn` basis
can resolve a takedown or counter-notice without waiting; litigation requires claimant withdrawal or
`court_resolved`. Restoring on `no_action_filed` without a recorded claimant-forwarding timestamp
returns `claimantForwardUnrecorded: true` so the administrator can complete the audit trail. The
`overduePutBack` filter identifies counter-notices whose latest time has passed, and `put_back_due`
sorts those deadlines earliest-first with null deadlines last.

`restore` retracts the notice's strike. Permanent `close` after takedown or litigation deliberately
leaves content disabled and the strike active. Overlapping active holds and post-takedown closed
notices keep content disabled until the final hold resolves. On takedown, inspect every ID in
`sharedAssetContentIds`: a shared `library/` media or thumbnail key can remain exposed through
sibling content, which is reported rather than silently disabled under a notice that named only one
item.

Three active strikes on a creator profile within a rolling 365-day window automatically set the
profile to `inactive` and clear its featured-live references. User-level thresholds across profiles
are reported for administrator termination review. Retracting a strike never reactivates a creator;
reinstatement is a separate manual action through the admin creator-status workflow. A strike is
issued only when at least one creator, user, or pseudonymous subject target exists, enforced in the
service rather than by a non-null database check.

**Privacy and erasure boundary.** DMCA claimant details are admin-only and are deliberately absent
from `GET /api/me/export`, so export never discloses third-party claimant PII. User and creator
references on notices and strikes become `NULL` on erasure while versioned pseudonymous subject
hashes and the legal records remain. There is no database constraint requiring a non-null strike
target, so deleting a user or creator cannot be blocked by DMCA record retention.

**Founder Supporters.** `GET /api/admin/founders` accepts `limit` (1-100, default 50) and `cursor`, ordered by `founder_since DESC, user_id DESC`. Each item carries the supporter's name, email, stored Stripe customer, `founderSince`, the preference in read shape (`option` as stored, `isListed` false for a key the platform no longer offers, and `null` when the supporter has not set one — the same shape `GET /api/me/founder` reports), `totalContributedCents` and `contributionCount` across every settled payment (first checkout and each monthly renewal), and `hasActiveMonthly`. Beside the page it returns `totalFounders`, `preferenceCounts` (one entry per offered option, plus `unlisted` for stored keys that are no longer offered and `unset` for supporters without a preference, each only when non-empty) and the 50 most recent `other` write-ins. The shared types live in `packages/shared/src/founder.ts`.

**Founders page.** `/admin/founders` sits in the admin navigation beside Mailing List. It shows the total number of Founder Supporters, the preference breakdown across all of them (one count per offered option, plus `unset` for supporters without a preference and `unlisted` for a stored key the platform no longer offers), the recent "Other" write-ins with the supporter's name, and the newest-first list from `useAdminFounders()` with one row per supporter: name, email, preference (its offered label, the write-in text for `Other`, `Unlisted` or `Unset`), join date, total contributed with the payment count, and whether a monthly subscription is active. Further pages append through a "Load more" button driven by the keyset cursor.

**Pagination & search:** The user list uses cursor-based keyset pagination ordered by `createdAt DESC, id DESC`. Query parameters: `cursor` (opaque string, optional), `limit` (1-100, default 20), and `q` (optional trimmed search string, max 254 characters). When `q` is non-empty after trimming, the endpoint filters case-insensitively (`ILIKE`) across `name` and `email` with `%`, `_`, and `\` escaped as literal characters, composing with cursor pagination. The frontend requests pages of 20 via `useCursorPagination<AdminUser>` with a debounced search input and a "Load more" button.

## Schema

### `user_roles` table

Defined in `apps/api/src/db/schema/user.schema.ts`:

| Column | Type | Constraints |
|--------|------|------------|
| `user_id` | `text` | `NOT NULL`, FK to `users.id` (`ON DELETE CASCADE`) |
| `role` | `text` | `NOT NULL`, typed as `Role` (`"admin" \| "stakeholder"`) |
| `created_at` | `timestamp with time zone` | `NOT NULL`, default `NOW()` |

**Primary key:** composite `(user_id, role)` — a user can hold multiple roles, but each role appears at most once per user.

The `Role` type is derived from the `ROLES` constant: `["stakeholder", "admin"] as const`. Validation uses `RoleSchema` (a `z.enum(ROLES)`) from `packages/shared/src/auth.ts`.

### Shared types (`packages/shared/src/admin.ts`)

- `AdminUserSchema` — extends `UserSchema` with a `roles: Role[]` array
- `AdminUsersQuerySchema` — cursor pagination (max 100, default 20) plus optional trimmed `q` search query (max 254 characters)
- `AdminUsersResponseSchema` — `{ items: AdminUser[], nextCursor: string | null }`
- `AssignRoleRequestSchema` / `RevokeRoleRequestSchema` — `{ role: Role }`
- `AdminUserResponseSchema` — `{ user: AdminUser }`

## Privacy deletion and export runbook

Signed-in users can self-serve from **Settings → Privacy & Data**. `GET /api/me/export`
returns a no-store, versioned JSON attachment covering the complete allowlisted account inventory,
including creator memberships, follows, consent, founder history, bookings, calendar, projects,
chat, inbox, and OAuth consents. Credential hashes, OAuth/session/feed tokens, TOTP secrets,
backup codes, verification values, staff review notes, and queued delivery payloads are never
included. Chat messages and inbox notifications are read completely in deterministic keyset
batches, not truncated to a page. Each completed export is logged at most once per subject and
UTC day; repeat downloads refresh that row's completion timestamps.

`POST /api/me/delete` requires the exact confirmation `DELETE` and either the current credential
password or, for a passwordless account, an authoritative database session created within the
last ten minutes. It refuses the sole platform admin, the sole owner of any non-archived creator,
and accounts with `past_due`, `incomplete`, or non-canceling `active` recurring subscriptions.
An `active` subscription with `cancelAtPeriodEnd = true` is allowed because no renewal charge
will occur. Deletion is transactional: the user, ordered admin rows, and ordered active-creator
owner rows are locked and counted in application code, and asset-sharing grants created by the
user are revoked explicitly because `content_asset_grants.granted_by_user_id` uses `NO ACTION`.
If a Stripe checkout webhook arrives concurrently after erasure for a deleted `userId`, webhook
handlers safely skip or warn on the missing user rather than recreating an account.

**Verified-email boundary.** Only `users.emailVerified = true` authorizes case-insensitive
matching on the account email. Verified-account export and erasure include matching
`mailing_list_subscribers` and their consent events, `studio_inquiries`, email-matched
`invite_tokens`, email-OTP `verifications`, and email-matched `pgboss.job` payloads. An unverified
account exports and erases only user-id-keyed records; its export sets
`emailKeyedDataOmitted: true`, and matching foreign rows remain untouched. Direct the user to
verify their email or contact `admin@s-nc.org` for those records. Never weaken this boundary:
email/password signup does not require verification, and Mastodon placeholder addresses are
unverified.

Self-service erasure clears user-id-keyed verification rows in all cases. When `pgboss.job`
exists, it deletes every matching non-active job (`state != 'active'`), including completed,
failed, cancelled, created, and retry payloads. **A currently executing `active` job is left
untouched to drain naturally.** Account-owned rows then cascade, `founder_contributions.user_id`
becomes `NULL` to preserve only the anonymized financial ledger, and Better Auth session cookies
expire with their original attributes. `chat_moderation_actions` also cascades under its existing
foreign keys; this accepted trade-off prevents moderator or target deletion from failing FK
checks, and can be revisited before public launch if longer moderation-audit retention is needed.

### Privacy request and appeal log

`privacy_requests` retains the pseudonymous request and appeal record for at least 24 months.
It stores a versioned keyed HMAC-SHA256 subject hash, never the raw email or display name, and
its nullable user references become `NULL` after erasure. The hash is pseudonymous personal data
under GDPR, not anonymous data. Self-service export and deletion completions are inserted
automatically. Admins use `/api/admin/privacy-requests` for email-initiated access, export,
deletion, correction, and opt-out requests:

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/admin/privacy-requests` | Cursor-paginated list with optional `status` and `requestType` filters |
| `POST` | `/api/admin/privacy-requests` | Create an `email_admin` request from `subjectEmail`; only its keyed hash is retained |
| `PATCH` | `/api/admin/privacy-requests/:id` | Apply an allowed lifecycle transition and optional non-PII `resolutionSummary` (500 characters maximum) |

All three routes require `admin`. GDPR requests receive a 30-day deadline; Colorado CPA, CCPA,
and other requests receive 45 days. `received` advances through `in_progress`, `completed`, or
`denied`; denied or completed requests may become `appealed`; only `appealed` may become
`appeal_resolved`. Appeals receive their own 45-day deadline. Invalid transitions return 409.

For requests that cannot use self-service, an admin verifies the requester through an existing
trusted contact channel and never asks for a password, session token, or unsubscribe token.
Manual exports contain PII: deliver them through an approved encrypted channel and remove local
copies after receipt is confirmed. The admin Studio and mailing-list deletion endpoints remain
available for manually resolved records; deleting a mailing-list subscriber cascades to its
consent events. The admin active-subscriber CSV is not a request-specific export.

A daily pg-boss job (`privacy/cleanup-expired-records`, 04:00) independently deletes expired
`sessions` and `verifications`; `pending` mailing-list subscribers whose latest confirmation email
(or legacy creation timestamp) is over 48 hours old; `unsubscribed` mailing-list rows over 90 days
after `unsubscribed_at`, cascading to their consent events; `archived` Studio inquiries over 365
days after `updated_at`; and invite rows over 30 days after `expires_at`. Active subscribers,
non-archived inquiries, and unexpired or recently expired invites are not removed by this job.

## Configuration

No configuration gates the admin domain: there is no feature flag, API key or secret to set. Access is decided per request from the requesting user's roles.

## Key Decisions

- **Additive role model.** Users have zero roles by default. Roles are granted explicitly, not inferred from payment status or account age. This keeps authorization auditable — every role has a corresponding `user_roles` row with a timestamp.
- **Substring search on `name` and `email`.** `GET /api/admin/users` accepts an optional trimmed `q` parameter (max 254 characters) matched case-insensitively with `ILIKE` across `name` and `email`. Wildcard and escape metacharacters (`%`, `_`, `\`) are escaped so user input matches literally, and the search predicate composes directly with keyset cursor pagination.
- **Idempotent assignment.** `ON CONFLICT DO NOTHING` means repeated `POST` calls are safe. Clients do not need to check current roles before assigning.
- **Self-revocation blocked.** Admins cannot revoke their own `admin` role. This is enforced server-side with a `ForbiddenError`.
- **Structured audit logging.** Role changes are logged with actor, target, role, and IP — not stored in a database audit table, but emitted via the structured logger (pino).

## Gotchas

- **Authorization is enforced per request only.** The `/api/admin` routes are always mounted; each request is checked by `requireRole("admin")`. No feature flag stands in front of the route tree.
- **Roles in the response are fetched separately.** The user list endpoint calls `batchGetUserRoles()` after fetching user rows — roles are not joined in the initial query. This means the `user_roles` table could be queried once per page load.
- **The `AdminUser` type includes `email`.** The admin user list exposes email addresses. This is intentional for user management but means the endpoint must stay admin-only.
- **No role exists for "patron" or "registered user."** The user tier model (Guest, Registered, Patron, Stakeholder, Admin) does not map 1:1 to the `user_roles` table. Only `admin` and `stakeholder` are stored as roles. Patron status comes from an active subscription, and registered user status comes from having an account. See [auth.md](auth.md).
- **`localUsers` state in the frontend.** The admin page keeps a `Map<string, AdminUser>` overlay (`localUsers`) to reflect role changes immediately without refetching the paginated list. The overlay is keyed by user ID and merges with the paginated data via `getUser()`.
