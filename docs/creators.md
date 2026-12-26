# Creator Profiles & Management

A creator is an **entity**, not a role. Creator profiles represent bands, artists, labels, or other publishing identities on the platform. Users participate in creator entities as **team members** with one of three team roles (owner, editor, viewer). A single user can be a member of multiple creator teams, and a single creator entity can have multiple team members. The relationship is modeled as a many-to-many join through the `creator_members` table.

## How It Works

### Entity Model

The creator domain has three creator-owned tables, plus the shared consent log used by the join page:

- **`creator_profiles`** -- the creator entity itself (display name, bio, avatar, banner, social links, handle, status).
- **`creator_members`** -- a join table linking users to creator profiles with a team role. The composite primary key is `(creator_id, user_id)`.
- **`creator_join_configs`** -- optional per-creator join-page settings. Absence means the default join config is used.
- **`consent_log`** -- append-only records of consent given and withdrawn, including join-page and direct-follow email-contact consent and email unsubscribes.

The child tables use `ON DELETE CASCADE` foreign keys from the creator or user rows they depend on: deleting a creator cascades to its members and join config, and deleting a user cascades their memberships and consent-log rows.

A creator profile is **not** a 1:1 extension of a user account. It is an independent entity that one or more users manage through the `creator_members` join.

### Creator Team Roles and Permissions

Team roles are separate from platform roles. Platform roles (`admin`, `stakeholder`) control platform-level access (see [auth.md](auth.md)). Creator team roles control what a user can do within a specific creator entity.

The three team roles and their permissions, defined in `CREATOR_ROLE_PERMISSIONS` (`packages/shared/src/creator.ts`):

| Permission | owner | editor | viewer |
|---|---|---|---|
| `editProfile` | yes | yes | no |
| `manageContent` | yes | yes | no |
| `manageScheduling` | yes | yes | no |
| `manageMembers` | yes | no | no |
| `manageStreaming` | yes | no | no |
| `viewPrivate` | yes | yes | yes |

Permission checks are enforced server-side by `requireCreatorPermission()` in `apps/api/src/services/creator-team.ts`. Platform admins bypass all creator permission checks -- if the user has the `admin` platform role, every permission returns `true` regardless of team membership. Each bypass is audited with a `creator_authz_admin_bypass` event (see [logging.md](logging.md)).

### Who Can Create Creator Entities

Only users with the `stakeholder` or `admin` platform role can create new creator entities (`POST /api/creators` requires `requireRole("stakeholder", "admin")`). The creating user is automatically seeded as the `owner` of the new entity.

### Who Can Be Added as Team Members

The candidates endpoint (`GET /api/creators/:creatorId/members/candidates`) only returns users who hold the `stakeholder` or `admin` platform role and are not already members of the creator. This means registered users and patrons cannot be added to creator teams.

## Routes

Creator profile, member, follow, and join-config routes are mounted under `/api/creators`. Public join-page routes are mounted under `/api/join`, and creator editorial routes are mounted under `/api/creator/playout`. The `creatorId` parameter on creator routes accepts either a UUID or a handle -- the backend resolves both via `findCreatorProfile()` which queries on `OR(id = identifier, handle = identifier)`.

### Creator Profile Routes (`creator.routes.ts`)

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| `GET` | `/` | optional | -- | List creators with cursor-based pagination. Authenticated users see `isSubscribed`. Stakeholders/admins see `canManage`, `subscriberCount`, `lastPublishedAt`. Subscribed creators sort first. |
| `POST` | `/` | required | `stakeholder` or `admin` platform role | Create a new creator entity. Seeds the caller as `owner`. |
| `GET` | `/:creatorId` | none | -- | Get a single creator profile by ID or handle. Includes `contentCount`. |
| `PATCH` | `/:creatorId` | required | `editProfile` | Update display name, bio, handle, or social links. |
| `POST` | `/:creatorId/avatar` | required | `editProfile` | Upload avatar image (multipart form, `file` field). |
| `POST` | `/:creatorId/banner` | required | `editProfile` | Upload banner image (multipart form, `file` field). |
| `GET` | `/:creatorId/avatar` | none | -- | Stream avatar image. |
| `GET` | `/:creatorId/banner` | none | -- | Stream banner image. |

### Creator Member Routes (`creator-members.routes.ts`)

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| `GET` | `/:creatorId/members` | required | Must be a team member or platform admin | List all team members with display names and roles. |
| `POST` | `/:creatorId/members` | required | `manageMembers` | Add a user as a team member. Target must exist and not already be a member. |
| `PATCH` | `/:creatorId/members/:memberId` | required | `manageMembers` | Change a member's team role. Cannot demote the last owner (returns 400). |
| `DELETE` | `/:creatorId/members/:memberId` | required | `manageMembers` | Remove a member. Cannot remove the last owner (returns 400). |
| `GET` | `/:creatorId/members/candidates` | required | `manageMembers` | Search eligible users to add. Filters to stakeholders/admins not already members. Supports `?q=` search by name/email and `?limit=` (default 20, max 50). |

### Creator Bandsintown Routes (`bandsintown.routes.ts`)

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| `GET` | `/:creatorId/shows` | optional | -- | An active creator's upcoming shows cached from Bandsintown. Public; makes no upstream request. |
| `GET` | `/:creatorId/bandsintown` | required | `manageScheduling` | The creator's Bandsintown connection status (never the API key). |
| `PUT` | `/:creatorId/bandsintown` | required | `manageScheduling` | Validate an artist and save the connection, syncing its shows. |
| `POST` | `/:creatorId/bandsintown/sync` | required | `manageScheduling` | Sync the cached shows now (60s cooldown). |
| `DELETE` | `/:creatorId/bandsintown` | required | `manageScheduling` | Disconnect and clear the cached shows. |

Bandsintown is the read-only source of truth for a creator's live dates; the connection,
its encrypted per-artist key, the cache tables and the sync rules are described in
[bandsintown.md](bandsintown.md).

### Creator Programming Routes

Creator Manage exposes the **Streaming** tab for live broadcast keys, per-creator OBS credentials, and simulcasts. A public creator profile shows Live Now with a channel-specific Watch live link while that creator's own channel is live.

The creator editorial surface (queue, content pool, and playout control for a creator's own persistent channel) remains provisioned for future creator-channel scheduling at `/creators/:handle/manage/programming`, but Programming is intentionally not a Creator Manage nav item. The channel-resolution endpoint lives on `creator.routes.ts`; editorial operations live on `creator-playout.routes.ts`, mounted at `/api/creator/playout`. See [streaming.md](streaming.md) for the shared-surface architecture and opt-in S/NC TV carry.

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| `GET` | `/api/creators/:creatorId/channel` | required | `viewPrivate` | Resolve the creator's persistent channel id. Returns `{ channelId: string \| null }` (null = not yet provisioned). Never leaked on public profile fetches. |
| `GET` | `/api/creator/playout/channels/:channelId/queue` | required | `manageStreaming` | Get the channel's queue status. |
| `POST` | `/api/creator/playout/channels/:channelId/queue/items` | required | `manageStreaming` | Insert an item into the queue. The item must already be in the channel's scoped pool. |
| `DELETE` | `/api/creator/playout/channels/:channelId/queue/items/:entryId` | required | `manageStreaming` | Remove a queued item. |
| `POST` | `/api/creator/playout/channels/:channelId/skip` | required | `manageStreaming` | Skip the current track. |
| `GET` | `/api/creator/playout/channels/:channelId/content` | required | `manageStreaming` | List the channel's content pool. |
| `GET` | `/api/creator/playout/channels/:channelId/content/search` | required | `manageStreaming` | Search the creator's own content (auto-scoped) to add to the pool. |
| `POST` | `/api/creator/playout/channels/:channelId/content` | required | `manageStreaming` | Assign the creator's own content to the pool. A `contentId` not owned by the creator rejects the whole batch (403). |
| `DELETE` | `/api/creator/playout/channels/:channelId/content` | required | `manageStreaming` | Remove items from the pool. |

The `manageStreaming` permission is owner-only. The `/api/creator/playout/*` routes are gated by `requireCreatorChannelPermission("manageStreaming")`, which loads the channel, asserts it is the creator's own `live-ingest` channel (404 otherwise — no existence leak), then delegates to `requireCreatorPermission`. Content scope is derived from the channel's ownership row inside the orchestrator, never from caller input.

### Creator Join Page Routes (`join.routes.ts`)

Join-page config routes are creator-management routes under `/api/creators`. Public fan-facing join routes are under `/api/join` and back the web route `/join/$handle`.

| Method | Path | Auth | Permission | Description |
|---|---|---|---|---|
| `GET` | `/api/creators/:creatorId/join-config` | required | `editProfile` | Read the creator's join-page config. Returns defaults when no `creator_join_configs` row exists. |
| `PATCH` | `/api/creators/:creatorId/join-config` | required | `editProfile` | Upsert join-page config fields: `incentiveText`, `showSncExplainer`, `showSubscribeCta`. |
| `GET` | `/api/join/:handleOrId` | none | -- | Public join-page payload for an active creator by handle or ID. Includes creator identity/images, join config, follower count, creator plans, and S/NC plans. |
| `POST` | `/api/join/:creatorId/complete` | required | -- | Complete a join action for the authenticated user. Requires `consent: true`, the current privacy-policy version and the current join `consentTextVersion`; anything else is a 400. Follows the creator and records consent. |

**Manage QR/link flow.** Creators manage the join page at `/creators/:creatorId/manage/join`. The page builds a public URL at `/join/<creatorId-or-handle-route-param>`, renders a QR code as SVG, offers copy/print actions, and lets the creator edit the incentive line plus the S/NC explainer and subscription CTA toggles. Saving calls `PATCH /api/creators/:creatorId/join-config`; reading calls `GET /api/creators/:creatorId/join-config`.

**Public join flow.** `/join/$handle` loads `GET /api/join/:handleOrId`. Logged-in users can one-tap follow. Logged-out users enter name, email, and email-contact consent, receive an email OTP through the auth client, verify the OTP, then the client updates their display name and posts `POST /api/join/:creatorId/complete`. The consent checkbox renders its copy from the shared `CONSENT_TEXT_REGISTRY` (`packages/shared/src/consent.ts`), and the completion post names that entry by its key as `consentTextVersion`. After joining, the page offers notification preferences for `go_live` and `new_content`, then optionally shows the S/NC explainer and creator subscription plans according to the join config.

**Follower and consent effects.** `completeJoin()` first refuses any `consentTextVersion` other than the current join version with a 400 `VALIDATION_ERROR`, before it reads or writes anything. It then validates the creator, requires a verified email, calls `followCreator()` for the authenticated user, and appends a `consent_log` row with `consent_type = "email-contact"`, the submitted `policy_version`, the accepted `consent_text_version`, and `source = "join:<creatorId>"`. Follow is idempotent through the follow service; consent capture is append-only.

**Permission model.** Join config editing uses `requireCreatorPermission(..., "editProfile", roles)`: owners and editors can edit; viewers cannot. Platform admins bypass creator permission checks through the standard creator-team permission service.

## Schema

### `creator_profiles` table

| Column | Type | Notes |
|---|---|---|
| `id` | `text` PK | UUID, generated application-side via `randomUUID()` |
| `display_name` | `text` NOT NULL | 1-100 characters |
| `bio` | `text` | Nullable, max 2000 characters |
| `avatar_key` | `text` | Storage key, nullable. Resolved to `/api/creators/:id/avatar` URL in responses. |
| `banner_key` | `text` | Storage key, nullable. Resolved to `/api/creators/:id/banner` URL in responses. |
| `social_links` | `jsonb` NOT NULL DEFAULT `[]` | Array of `SocialLink` objects (`{ platform, url, label? }`) |
| `handle` | `text` UNIQUE | Nullable. Validated by `HANDLE_REGEX`. |
| `status` | `text` NOT NULL DEFAULT `active` | Creator status (`CreatorStatus`). Indexed by `creator_profiles_status_idx`. |
| `created_at` | `timestamptz` NOT NULL | |
| `updated_at` | `timestamptz` NOT NULL | |

### `creator_members` table

| Column | Type | Notes |
|---|---|---|
| `creator_id` | `text` NOT NULL FK | References `creator_profiles.id` ON DELETE CASCADE |
| `user_id` | `text` NOT NULL FK | References `users.id` ON DELETE CASCADE |
| `role` | `text` NOT NULL | One of `owner`, `editor`, `viewer` |
| `created_at` | `timestamptz` NOT NULL | |

Primary key: `(creator_id, user_id)`. Indexes: `(user_id, role)` and `(creator_id, role)`.

### `creator_join_configs` table

| Column | Type | Notes |
|---|---|---|
| `creator_id` | `text` PK/FK | References `creator_profiles.id` ON DELETE CASCADE. Row is optional; absence means `DEFAULT_JOIN_CONFIG`. |
| `incentive_text` | `text` | Nullable line shown by the join-page flow. |
| `show_snc_explainer` | `boolean` NOT NULL DEFAULT `true` | Controls the S/NC explainer block on the public join page. |
| `show_subscribe_cta` | `boolean` NOT NULL DEFAULT `true` | Controls the subscription/support CTA on the public join page. |
| `updated_at` | `timestamptz` NOT NULL | |

### `consent_log` table

| Column | Type | Notes |
|---|---|---|
| `id` | `text` PK | UUID, generated application-side via `randomUUID()` |
| `user_id` | `text` NOT NULL FK | References `users.id` ON DELETE CASCADE |
| `consent_type` | `text` NOT NULL | Join-page completion and direct follow write `email-contact`. The unsubscribe endpoints write `email_unsubscribe`. |
| `policy_version` | `text` NOT NULL | Must match the submitted privacy-policy version. A withdrawal records the current `PRIVACY_POLICY_VERSION`. |
| `consent_text_version` | `text` | Nullable. Key of the exact consent-checkbox copy the user was shown, resolved through `CONSENT_TEXT_REGISTRY`. Null for a withdrawal (`email_unsubscribe`), which was not consent to any checkbox copy, and for captures recorded before the registry existed. |
| `source` | `text` NOT NULL | Join-page completion writes `join:<creatorId>`, and direct follow writes `follow:<creatorId>`. An unsubscribe writes `one_click_unsubscribe` or `web_unsubscribe`. |
| `captured_at` | `timestamptz` NOT NULL | |

Index: `consent_log_user_idx` on `user_id`.

`CONSENT_TEXT_REGISTRY` (`packages/shared/src/consent.ts`) maps each version key to the copy the consent checkbox renders, so the web UIs and the log share one source and a row can be reconstructed as the text that was shown. Join-page completion writes `CURRENT_JOIN_CONSENT_TEXT_VERSION` with `source = "join:<creatorId>"`; direct `POST /api/creators/:creatorId/follow` writes the same current text version with `source = "follow:<creatorId>"`; the live-page notify-me flow (`POST /api/notify-when-live`) writes `CURRENT_NOTIFY_CONSENT_TEXT_VERSION` with `source = "notify:<channelId>"`. The join and notify surfaces each accept only their own current key: a registered key that belongs to the other surface is refused with a 400 `VALIDATION_ERROR` by the route schema and again by the service, before anything is read or written. Validating registry membership alone is rejected because it would record consent to copy that surface never showed.

Withdrawing consent writes no text version, because nobody agreed to checkbox copy. The unsubscribe endpoints append one `email_unsubscribe` row per accepted request, with `policy_version` set to the current `PRIVACY_POLICY_VERSION` and `source = "one_click_unsubscribe"` for an RFC 8058 request or `"web_unsubscribe"` for the confirmation page. The flow is described in [email.md](email.md).

Schema sources: `apps/api/src/db/schema/creator.schema.ts`, `apps/api/src/db/schema/consent.schema.ts`

## Configuration

### Handle System

Handles are human-readable URL slugs for creator profiles. Defined by `HANDLE_REGEX` in `packages/shared/src/creator.ts`:

```
/^[a-z0-9_-]{3,30}$/
```

Rules: 3-30 characters, lowercase letters, digits, underscore, or hyphen.

**Auto-generation:** When a creator is created without an explicit handle, or when `displayName` changes without an explicit handle in the patch body, the system generates one via `generateUniqueSlug()` (`apps/api/src/services/slug.ts`). The slug algorithm:

1. Converts the display name to kebab-case (lowercase, spaces to hyphens, strip non-alphanumeric).
2. Truncates to 30 characters (`maxLength`).
3. If the result is shorter than 3 characters, generates a random fallback: `creator-{8-char-uuid-prefix}`.
4. Queries the DB for existing handles starting with the base slug.
5. If the base is taken, tries `-2` through `-100`, shortening the base as needed to keep the handle within 30 characters.
6. Throws `ConflictError` if the base and all 99 numbered candidates are taken.
7. When updating, excludes the current profile's own ID from the uniqueness check.

**Dual-mode resolution:** All `:creatorId` route parameters accept either a UUID or a handle. The `findCreatorProfile()` helper queries `WHERE id = $1 OR handle = $1`. Frontend components use `creator.handle ?? creator.id` for URL params, preferring human-readable handles when available.

### Social Links

Creator profiles store an array of social links in the `social_links` JSONB column. Each link has:

- `platform` -- one of the `SOCIAL_PLATFORMS` enum values
- `url` -- validated as a URL, plus platform-specific URL pattern validation where defined
- `label` -- optional, max 100 characters

Supported platforms (from `SOCIAL_PLATFORMS` in `packages/shared/src/creator.ts`):

| Platform Key | Display Name | URL Pattern Validated |
|---|---|---|
| `bandcamp` | Bandcamp | yes |
| `spotify` | Spotify | yes |
| `apple-music` | Apple Music | yes |
| `soundcloud` | SoundCloud | yes |
| `youtube-music` | YouTube Music | yes |
| `tidal` | Tidal | yes |
| `instagram` | Instagram | yes |
| `tiktok` | TikTok | yes |
| `twitter` | Twitter / X | yes |
| `mastodon` | Mastodon | no |
| `youtube` | YouTube | yes |
| `website` | Website | no |

Constraints enforced by `UpdateCreatorProfileSchema`:
- Maximum 20 links per profile (`MAX_SOCIAL_LINKS`).
- No duplicate platforms within a single profile.
- URLs must match platform-specific regex patterns where defined (e.g., Bandcamp URLs must match `^https?://[a-zA-Z0-9-]+\.bandcamp\.com(/.*)?$`).

### Image Upload

Avatar and banner uploads use the `upload-replace-workflow` pattern:

1. Pre-check `Content-Length` header against `MAX_FILE_SIZES.image`.
2. Resolve the creator profile (by UUID or handle).
3. Verify `editProfile` permission.
4. Parse multipart body, extract the `file` field.
5. Validate actual file size and MIME type against `ACCEPTED_MIME_TYPES.image`.
6. Delete the old file from storage if replacing.
7. Upload to storage at `creators/{profileId}/{avatar|banner}/{sanitizedFilename}`.
8. Update the DB with the new storage key.

### List Enrichment

The `GET /` list endpoint enriches responses beyond the base profile data using batch helpers from `apps/api/src/services/creator-list.ts`:

- **`batchGetContentCounts`** -- published, non-deleted content count per creator.
- **`batchGetSubscribedCreatorIds`** -- for authenticated users, checks active platform subscriptions (patron of all creators) and active creator-specific subscriptions.
- **`batchGetSubscriberCounts`** -- active subscriber count per creator (stakeholder/admin only).
- **`batchGetLastPublished`** -- most recent publish date per creator (stakeholder/admin only).

### Pagination

The list endpoint uses cursor-based keyset pagination. Cursors encode `{ createdAt, id }` pairs. The list is ordered by `created_at DESC, id DESC`. The client-side `useCursorPagination` hook (`apps/web/src/hooks/use-cursor-pagination.ts`) handles accumulating pages, resetting on dependency changes, and aborting in-flight requests.

Default page size: 24. Maximum: 50 (from `CreatorListQuerySchema`).

## Key Decisions

1. **Creator is an entity, not a role.** A creator profile is not a user attribute -- it is an independent entity with its own identity, team, and content. Users relate to creators through team membership. This enables multi-member bands, labels, and collaborative projects.

2. **Team roles are orthogonal to platform roles.** Platform roles (`admin`, `stakeholder`) govern platform access. Creator team roles (`owner`, `editor`, `viewer`) govern what a user can do within a specific creator entity. Platform admins get implicit full access to all creators.

3. **Only stakeholders/admins can create creators or join teams.** This keeps creator entity creation tied to cooperative membership rather than open registration.

4. **Last-owner protection.** The API prevents removing or demoting the last owner of a creator entity (returns 400), ensuring every creator always has at least one owner.

5. **Handle auto-regeneration on rename.** When a creator's `displayName` changes and no explicit handle is provided, the handle is automatically regenerated from the new name. This keeps URLs aligned with display names by default while allowing manual handle overrides.

6. **Dual-mode identifier resolution.** All `:creatorId` parameters accept UUID or handle. This supports human-readable URLs (`/creators/my-band`) while keeping UUIDs available for programmatic access.

7. **Batch queries to avoid N+1.** The list endpoint uses batched helpers for content counts, subscription status, subscriber counts, and last-published dates rather than per-item queries.

## Gotchas

1. **Handle uniqueness is checked application-side.** Both `POST /` (create) and `PATCH /:creatorId` (update) manually query for existing handles before writing. The `handle` column has a `UNIQUE` constraint as a safety net, but the application checks first to return friendly error messages.

2. **`findCreatorProfile` uses OR on id/handle.** If a handle happens to look like a UUID (unlikely given the regex), the query could match on the wrong field. In practice, `HANDLE_REGEX` prevents this since it requires 3-30 characters of `[a-z0-9_-]` which rarely collides with UUID format.

3. **Image storage keys use the profile UUID, not the handle.** Storage paths are `creators/{id}/avatar/...` using the immutable UUID, so handle renames do not break file references.

4. **Social link validation happens at the Zod schema level.** The `UpdateCreatorProfileSchema` runs platform-specific URL pattern validation via `.refine()`. Mastodon and Website have no URL pattern -- any valid URL is accepted for those platforms.

5. **Candidate search exposes email addresses.** The `GET /:creatorId/members/candidates` endpoint returns user emails to help identify candidates. This is gated behind `manageMembers` permission (owner or admin only).

6. **The list endpoint sorts subscribed creators first for authenticated users.** This is a stable sort on top of the `createdAt DESC` ordering, so subscribed creators bubble up within each page but cursor-based pagination still works correctly since cursors use `createdAt`/`id`.

7. **Creator creation is a two-step DB write.** `POST /` inserts into `creator_profiles` then `creator_members` in sequence (not a transaction). If the member insert fails, an orphaned profile could exist. This is a known simplification.

See [auth.md](auth.md) for platform roles and authentication. See [content.md](content.md) for creator content management.
