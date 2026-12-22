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
