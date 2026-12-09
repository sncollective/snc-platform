---
id: "baktszrd-finish-the-creator-permission-migration-reconcile-managestreaming"
title: "Finish the creator-permission migration + reconcile manageStreaming"
created: "2026-12-01T01:06:38Z"
updated: "2026-12-09T22:29:16Z"
workflow: "dev"
tags: ["security", "bug", "design-review"]
surfaces: ["api", "ui", "code"]
stage: "implementing"
kind: "feature"
domain: ["identity","creators","streaming"]
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
---
Closes the verified gaps in the authorization model. The two-system design (org roles +
per-creator permissions) is sound and kept — see `.research/analysis/positions/authorization-model.md`
for the full current-state map, history, and rejected alternatives. This item is **cleanup
within that model**, not a redesign.

Surfaced 2026-06-20 while reviewing the calendar-checkbox auth fix (`calendar-task-checkbox-bug`),
which removed the last blanket `requireRole("stakeholder")` from `creator-events.routes.ts`. An
audit of the rest of the codebase found the same bug class still live in one more place plus a
half-adopted `manageStreaming` permission.

## Tasks

- [ ] **Remove the remaining live dual-gate on project creation (latent 403 bug).**
  `project.routes.ts:82` applies a router-wide `requireRole("stakeholder")` over a per-handler
  `requireCreatorPermission(user.id, data.creatorId, "manageScheduling", roles)` (`:219`). A
  creator member with `manageScheduling` but no org `stakeholder` role is 403'd at the router
  middleware before their creator permission is ever checked — the exact bug fixed in
  creator-events today. **Caution:** this router may host other handlers that have *no*
  per-creator check and rely solely on the blanket guard (the creator-events GET handler was
  exactly this trap — removing the guard naively would have leaked data). Audit every handler in
  `project.routes.ts` before removing line 82; add an explicit `requireCreatorPermission` to any
  handler that currently relies only on `requireRole`. Add a test with `roles: []` (creator
  member, no org role) proving project creation succeeds.

- [ ] **Fix `streaming-connect` to gate on `manageStreaming`, not `manageMembers`.**
  `streaming-connect.routes.ts:60` (connect-callback) and `:141` (disconnect) call
  `requireCreatorPermission(user.id, creatorId, "manageMembers")` — semantically wrong. OAuth
  stream connect/disconnect is streaming management; it should gate on `manageStreaming` (which
  `stream-keys.ts:41` and `simulcast.ts:61` already use correctly). Switch both to
  `manageStreaming`. Note the behavior change: under the matrix today `manageStreaming` is
  owner-only while `manageMembers` is also owner-only, so the *effective* gate is unchanged for
  current roles — but it stops being a latent mismatch if `manageStreaming` is ever granted to
  editors (see next task). Update/confirm tests assert the `manageStreaming` permission string.

- [ ] **Reconcile the Streaming nav with the permission matrix (client/server divergence).**
  `manage.tsx:114` hard-codes the Streaming nav item as `memberRole !== "owner" && !isAdmin`
  with a stale comment ("Streaming: owner-only (not in permission matrix)"). `manageStreaming`
  **is** in the matrix (`creator.ts:102`). Replace the hard-coded owner check with a matrix
  consult: tag the Streaming `ContextNavItem` with `creatorPermission: "manageStreaming"` so the
  existing `itemFilter` permission path handles it, and delete the special-case line + comment.
  Behavior is identical today (manageStreaming is owner-only), but the nav now tracks the matrix
  — so granting editors `manageStreaming` later is a one-line matrix edit, not a hunt for
  hard-coded checks.

- [ ] **(Decide, then do or defer) Cache the role lookups.** `getUserRoles` runs per request and
  `checkCreatorPermission` per call, both uncached — N+1 in loops (feed pin, bulk ops). This is
  perf, not correctness. Scope a request-scoped memo (cheapest: stash on the Hono context for the
  request lifetime) or a short-TTL cache. **May split to its own item** if it grows; only do it
  here if it stays small.

- [ ] **(Decide, then do or defer) Audit-log the admin bypass.** `checkCreatorPermission:38`
  silently returns `true` for org admins acting on any creator. Denials are logged; the bypass
  is not. Add a `creator_authz_admin_bypass` log line (mirroring the `creator_authz_denial`
  shape) so admin actions on creator resources are traceable. Low-risk; bundle here or defer.

## Out of scope (named so they aren't silently dropped)

- **The third content-access tier** (`content-access.ts:81` free access for stakeholders +
  members) — a watch item in the position doc, not a fix. Reconcile only if a fourth ad-hoc
  authorization surface appears.
- **Role hierarchy / collapsing the two systems / better-auth roles plugin** — explicitly
  rejected in the position doc; revisit conditions tracked there.

## Verification

- API + web unit suites green; `tsc` clean both packages.
- New tests: `roles: []` creator member can create a project; streaming-connect gates on
  `manageStreaming`.
- **Fix-verify loopback:** as a creator owner/editor with no org role, (a) create a project, and
  (b) confirm the Streaming nav item appears iff the role has `manageStreaming`. Confirmed in the
  running app before close.

## New `manageStreaming` consumer (from unified-channel-model-creator-enablement, 2026-06-22)
The creator-editorial-enablement feature shipped a fourth `manageStreaming` consumer beyond the
existing stream-keys / simulcast / streaming-connect surfaces: a creator-scoped editorial API
(`requireCreatorChannelPermission("manageStreaming")` over `/api/creator/playout/*`) and a
"Programming" manage-nav item gated on `creatorPermission: "manageStreaming"`. This is a clean
**consumer** of this migration's permission model — no conflict, and it advances the fine-grained
per-creator goal. But it widens the **nav-reconciliation task's** surface: the Streaming-nav fix
should be verified to also surface the new **Programming** item correctly for a non-owner team
member who holds `manageStreaming` (today `manageStreaming` is owner-only in the matrix, so the
practical set is unchanged — but if the matrix ever grants `manageStreaming` to a non-owner role,
both the Streaming AND Programming nav items must follow the matrix, not a hard-coded owner check).
The creator-editorial routes are integration-tested for cross-tenant isolation with an owner role;
add a non-owner-with-`manageStreaming` case here if/when the matrix changes.

## Acceptance

- A1. The blanket `requireRole("stakeholder")` dual-gate is removed from `apps/api/src/routes/project.routes.ts` only after every handler in that router has explicit per-handler authorization (with no data-leak or slug-existence-oracle regression on GET/list/detail/mutation endpoints: collection/create routes refuse unauthorized callers with `403`, while row-addressed `:id` routes refuse unauthorized callers with `404` non-leak and structured ID-only refusal logging per `security.md`), and unit tests prove a creator member with `manageScheduling` and `roles: []` (no org role) can create/manage their creator's projects while unauthorized callers are refused without leaking project existence.
- A2. `apps/api/src/routes/streaming-connect.routes.ts` gates OAuth connect-callback and disconnect on `manageStreaming` rather than `manageMembers`, with unit tests asserting the `manageStreaming` permission string and refusing callers without it.
- A3. `apps/web/src/routes/creators/$creatorId/manage.tsx` removes the hard-coded `memberRole !== "owner" && !isAdmin` Streaming special case and gates the Streaming nav item through `creatorPermission: "manageStreaming"` alongside Programming, with web unit tests proving both Streaming and Programming follow the permission matrix (including for admins and non-owner roles).
- A4. The two optional sub-tasks (admin-bypass audit logging and role-lookup caching) are explicitly decided in `## Design` — either implemented with targeted unit tests (if small and low-risk) or explicitly deferred with rationale.


## Design

### Outcome and constraints

Finish the existing authorization migration without changing the two-system model:

- **Governance projects** (`projects.creatorId === null`) remain restricted to the flat org `stakeholder` role. An `admin` role alone does not imply `stakeholder`.
- **Creator projects** (`projects.creatorId !== null`) require `manageScheduling` for that project’s creator. Platform admins retain the existing creator-permission bypass; stakeholders do not bypass creator checks.
- `manageStreaming` remains owner-only in `CREATOR_ROLE_PERMISSIONS`; this feature changes consumers of the matrix, not the matrix itself.
- Keep `requireAuth` router-wide. Authentication failures remain 401, validation failures remain 400, and missing rows remain 404.
- Collection and creation routes (`GET /api/projects`, `GET /api/projects?creatorId=X`, and `POST /api/projects`) refuse authenticated but unauthorized callers with **403**.
- All four row-addressed routes (`GET /:id`, `PATCH /:id`, `DELETE /:id`, and `GET /:id/events`) return the same **404 `NotFoundError("Project not found")`** for a missing project and for an existing project the caller may not access. This closes the UUID/slug existence oracle and reconciles A1 with `security.md`’s 404-as-non-leak rule.
- No schema, API response-shape, route-path, or permission-matrix changes are needed.

A naive removal of the blanket role guard is rejected because five of the six project handlers currently have no creator permission check. Keeping `requireRole("stakeholder")` on all reads or mutations is also rejected because it would preserve the original bug for creator owners/editors with `roles: []`. Returning 403 after resolving an existing `:id` row is rejected because `:id` accepts globally unique, human-guessable slugs: callers could distinguish existing private projects from nonexistent ones by comparing 403 and 404 responses.

The chosen design authorizes from the stored project row wherever one exists, filters list queries before pagination, uses 403 only where no private row’s existence is disclosed, and collapses every row-level authorization refusal to 404 with structured ID-only server-side logging.

### A1 — Project router authorization audit and edits

The current router-wide guard is at `apps/api/src/routes/project.routes.ts:79` in the live source. Remove only:

```ts
projectRoutes.use("*", requireRole("stakeholder"));
```

Retain `projectRoutes.use("*", requireAuth)`. Update the router JSDoc from “Project CRUD for internal stakeholders” to describe governance stakeholders and authorized creator-team members. Update the OpenAPI response declarations so collection/create routes continue to document 403, while the four `:id` routes document 404 rather than 403 as the authorization-refusal result.

Add route-private helpers rather than duplicating branching in every handler:

- `getRoles(c)` returns the roles already hydrated by `requireAuth`.
- `requireProjectAccess(c, creatorId)` serves collection/create authorization:
  - for `null`, require `roles.includes("stakeholder")`; otherwise emit `authz_denial` through `c.var.logger.warn` with the user ID and required role only, then throw `ForbiddenError("Insufficient permissions")`;
  - for a non-null ID, delegate to `requireCreatorPermission(user.id, creatorId, "manageScheduling", roles)`, preserving its 403 and existing structured `creator_authz_denial` behavior.
- `requireExistingProjectAccess(c, row)` serves only the four row-addressed handlers:
  - for a governance row, require `stakeholder`; on refusal, emit `authz_denial` through `c.var.logger.warn` with `{ event, userId, projectId, requiredRoles: ["stakeholder"] }`, then throw `NotFoundError("Project not found")`;
  - for a creator row, call `checkCreatorPermission(user.id, row.creatorId, "manageScheduling", roles)`. On `false`, emit `creator_authz_denial` through `c.var.logger.warn` with `{ event, userId, projectId: row.id, creatorId: row.creatorId, permission: "manageScheduling" }`, then throw the same `NotFoundError("Project not found")`;
  - do not catch unrelated database/service failures or convert them to 404. Only an explicit authorization refusal follows the non-leak path.
- These row-level logs are required because `checkCreatorPermission` itself does not log denials and `errorHandler` does not log 404 responses. Log static messages and structured IDs/permission fields only: never log the supplied UUID/slug parameter, project name, path, request body, or response contents. Missing rows return the same 404 without an authorization-denial event.

A list-scope helper obtains creator memberships once with `getCreatorMemberships(user.id)` and selects IDs whose **matrix entry** has `manageScheduling`. Do not hard-code `owner`/`editor`, and do not call `requireCreatorPermission` once per returned row. Admins use an “all creators” scope without a membership query.

The list-scope helper must distinguish an empty creator-ID set from an admin’s unrestricted creator scope; never emit `inArray(column, [])`. Construct the unfiltered list visibility predicate as follows:

| Caller | Unfiltered `WHERE` visibility predicate | Membership lookup |
|---|---|---|
| `isAdmin && isStakeholder` | No visibility predicate; all governance and creator rows | None |
| `isAdmin && !isStakeholder` | **`isNotNull(projects.creatorId)`**; all creator rows and no governance rows | None |
| Non-admin stakeholder with manageable creator IDs | `or(isNull(projects.creatorId), inArray(projects.creatorId, ids))` | One |
| Non-admin stakeholder with no manageable creator IDs | `isNull(projects.creatorId)` | One |
| Non-admin, non-stakeholder with manageable creator IDs | `inArray(projects.creatorId, ids)`; no governance rows | One |
| Non-admin, non-stakeholder with no manageable creator IDs | No project-list query; log and throw 403 | One |

For the final zero-capability case, emit a structured ID-only `authz_denial` through `c.var.logger.warn`, including the user ID and required `stakeholder` role, before throwing `ForbiddenError("Insufficient permissions")`.

All visibility predicates belong in the Drizzle `WHERE` clause together with `completed` and cursor conditions, before `limit + 1` and cursor pagination, not in post-query filtering.

#### Handler-by-handler authorization table

| Handler | Current authorization | New authorization and data-scope behavior |
|---|---|---|
| `GET /api/projects/` | Router `requireAuth` + `requireRole("stakeholder")`; no per-handler check. With `?creatorId=X`, the current query returns projects for X **and governance projects**. | With `?creatorId=X`, first call `requireProjectAccess(c, X)`, returning **403** on refusal. A stakeholder who passes that check retains the current creator-X-plus-governance result; a non-stakeholder receives only creator-X rows, never governance rows. Without `creatorId`, apply the scope table above: governance rows iff stakeholder, plus creator rows for which the caller has `manageScheduling`; admins may read all creator rows. A caller with neither governance access nor any manageable creator receives **403**, with structured `authz_denial` logging and no project-list query. |
| `GET /api/projects/:id` | Router auth + stakeholder only; no creator check. | Resolve by ID/slug first. Missing row → **404**. Existing row denied by `requireExistingProjectAccess` → the same **404**, with the appropriate structured refusal log. Authorized governance rows require stakeholder; authorized creator rows require `manageScheduling` on the row’s `creatorId`, with admin bypass. Do not return the row before this check. |
| `POST /api/projects/` | Router auth + stakeholder, then `manageScheduling` only when `data.creatorId` is truthy. | Branch with `data.creatorId !== null`, not truthiness. Governance creation requires stakeholder and returns **403** on refusal; creator creation requires `manageScheduling` on the submitted creator and returns **403** on refusal. Authorize before slug generation or insert. Thus `""` cannot silently take the governance branch. |
| `PATCH /api/projects/:id` | Router auth + stakeholder only; no creator check. | Resolve the existing row, return **404** if absent, then call `requireExistingProjectAccess`. Existing-but-denied rows also return **404** with structured refusal logging. Authorize before slug generation or update. `UpdateProjectSchema` cannot change `creatorId`, so authorization remains bound to the stored tenant. |
| `DELETE /api/projects/:id` | Router auth + stakeholder only; no creator check. | Resolve the existing row, return **404** if absent, then authorize its stored `creatorId`. Existing-but-denied rows return **404** with structured refusal logging before `db.delete`. |
| `GET /api/projects/:id/events` | Router auth + stakeholder only; no creator check. | Resolve the project, return **404** if absent, then authorize its stored `creatorId`. Existing-but-denied rows return **404** with structured refusal logging before querying timeline events. Governance timelines remain stakeholder-only; creator timelines require `manageScheduling` on the project owner. |

Consequently, an authenticated caller cannot use UUIDs or slugs to distinguish nonexistent projects from existing governance, foreign-creator, or otherwise unauthorized projects. Both paths return the same 404 error envelope and message; only the server-side log distinguishes an existing-row refusal, without exposing that distinction to the caller.

The resulting role behavior is explicit:

| Caller | Governance project | Creator project |
|---|---|---|
| `stakeholder`, no relevant creator membership | Allowed | Collection/create refusal is 403; existing `:id` rows are 404 unless the caller separately has `manageScheduling` |
| `admin` only | Collection/create refusal is 403; existing `:id` rows are 404 | Allowed through the existing admin bypass |
| `admin` + `stakeholder` | Allowed | Allowed |
| Owner/editor with `roles: []` | Collection/create refusal is 403; existing `:id` rows are 404 | Allowed only for creators whose matrix role grants `manageScheduling`; other creator rows follow the collection-403/row-404 split |
| Viewer or non-member without `stakeholder` | Collection/create refusal is 403; existing `:id` rows are 404 | Collection/create refusal is 403; existing `:id` rows are 404 |

This intentionally removes the legacy accidental stakeholder bypass over other creators’ projects while preserving stakeholder governance access. No authenticated caller gains access to governance rows without `stakeholder`, and no creator row is read or mutated without its creator permission or the admin bypass.

### A2 — Use `manageStreaming` for OAuth connection starts

The live `apps/api/src/routes/streaming-connect.routes.ts` contains exactly two `manageMembers` call sites:

1. `POST /twitch/start`, currently at line 120.
2. `POST /youtube/start`, currently at line 188.

Change the permission and pass the roles already hydrated by `requireAuth` as the fourth argument at both sites:

```ts
await requireCreatorPermission(
  user.id,
  creatorId,
  "manageStreaming",
  c.get("roles"),
);
```

This preserves the three-argument fallback semantics while avoiding an additional `getUserRoles` query per OAuth start.

There is no disconnect handler in the current file, and the OAuth callback handlers do not directly call `requireCreatorPermission`; therefore no callback or disconnect edit should be invented. Callback destination creation continues through `createCreatorSimulcastDestination`, whose service already checks `manageStreaming`.

Because both `manageMembers` and `manageStreaming` are currently owner-only, effective authorization is unchanged today. The edit removes the semantic mismatch and ensures any future matrix change reaches both Twitch and YouTube starts.

### A3 — Reconcile Streaming and Programming navigation

In `apps/web/src/routes/creators/$creatorId/manage.tsx`:

1. Change the Streaming item to:

   ```ts
   { to: "/streaming", label: "Streaming", creatorPermission: "manageStreaming" },
   ```

2. Leave Programming tagged with the same permission.
3. Delete the special-case Streaming condition and its stale “not in permission matrix” comment.
4. Simplify the existing filter to consult `permissions[item.creatorPermission]` directly; `creatorPermission` is already typed, so remove the `CreatorPermission` cast and its now-unused type import.

The existing admin mapping to `CREATOR_ROLE_PERMISSIONS.owner` remains intact. Consequently Streaming and Programming both appear iff:

```ts
isAdmin || CREATOR_ROLE_PERMISSIONS[memberRole].manageStreaming
```

No shared matrix edit is required.

This feature reconciles **navigation**, not every page-level owner check. The current `streaming.tsx` and `programming.tsx` components also contain owner-only component gates. They remain behaviorally consistent while `manageStreaming` is owner-only, but a future proposal to grant `manageStreaming` to another role must migrate those gates in the same change; this feature must not claim that such a grant is already a one-line whole-UI change.

### A4 — Decide the optional sub-tasks

#### Implement admin-bypass audit logging

Implement it in `checkCreatorPermission`, not only in `requireCreatorPermission`, so direct consumers such as stream keys, simulcast, and the new row-level project helper are covered too. Replace the silent early return with:

```ts
if (roles.includes("admin")) {
  rootLogger.info(
    {
      event: "creator_authz_admin_bypass",
      userId,
      creatorId,
      permission,
    },
    "Creator permission granted by admin bypass",
  );
  return true;
}
```

This mirrors the existing `creator_authz_denial` fields, emits once per check, performs no additional database query, contains IDs and the permission only, and logs no tokens, stream keys, request bodies, project slugs, or credentials. Update the function’s JSDoc to state the audit side effect and to make clear that non-admin `false` results are not logged there; callers choose the appropriate refusal status and request-scoped denial log. Non-admin outcomes and `requireCreatorPermission`’s existing denial logging remain unchanged.

#### Defer role-lookup caching

Defer caching to a separate, unparented performance item. No cache is added here.

Rationale:

- There is no measured latency or database-load regression establishing the required TTL or scope.
- `requireAuth` already hydrates org roles once per request, and several services accept prefetched roles; threading those roles through remaining consumers, including the two OAuth starts in A2, removes duplicate queries without introducing cached authorization state.
- A Hono-context memo does not cover service/job callers that have no Hono context.
- A cross-request TTL cache for org roles or creator membership introduces stale-allow/stale-deny behavior and requires invalidation when roles or memberships change—an authorization correctness concern, not merely a local memoization edit.
- The follow-up should first measure query counts at feed/bulk call sites, include both org-role and creator-membership lookups, and define invalidation and authorization-freshness tests before choosing request-scoped memoization or a TTL cache.

### Unit test plan

#### `apps/api/tests/routes/project.routes.test.ts` — A1

Keep the existing happy-path, validation, 401, and 404 tests, but make denied row-based tests seed an existing row first; otherwise they prove only the missing-row path. Add controllable `mockCheckCreatorPermission` and `mockGetCreatorMemberships` alongside `mockRequireCreatorPermission`. Install a mock request logger on the Hono context so exact `c.var.logger.warn` calls can be asserted.

Audit and update every existing `:id` test that expects authorization failure to return 403. In particular, replace the current DELETE “returns 403 for non-stakeholder” test with a seeded existing-row test expecting 404; do not merely delete the row setup and retain a blanket status change.

1. **Headline regression:** with `ctx.auth.roles = []`, POST a project with `creatorId: "creator_1"` and a resolved permission check. Assert 201, the inserted creator ID, and:

   ```ts
   expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
     "user_test123",
     "creator_1",
     "manageScheduling",
     [],
   );
   ```

2. **Creator-member management:** table-drive GET detail, PATCH, DELETE, and GET events with a creator-owned row, `roles: []`, and `mockCheckCreatorPermission` resolving `true`. Assert the expected 200/200/204/200 response and:

   ```ts
   expect(mockCheckCreatorPermission).toHaveBeenCalledWith(
     "user_test123",
     "creator_1",
     "manageScheduling",
     [],
   );
   ```

   Exercise creator-filtered GET list with `roles: []` and assert 200 plus the four-argument `mockRequireCreatorPermission` call.

3. **403 refusal on collection/create handlers:**
   - GET list, unfiltered: authenticated caller with no stakeholder role and no manageable memberships → 403, one membership lookup, structured request-scoped `authz_denial`, and no project-list query.
   - GET list, filtered: rejected `manageScheduling` → 403 and no project-list query.
   - POST: governance creation without stakeholder → 403 with `authz_denial`; creator creation with rejected permission → 403.
   - Assert denied POST requests never generate a slug or call insert.
   - Include a stakeholder-only caller whose filtered creator-list or creator-create permission rejects, proving stakeholder is not a creator bypass.

4. **404 non-leak refusal on every row-addressed handler:**
   - Table-drive GET detail, PATCH, DELETE, and GET events against both a seeded governance row denied without stakeholder and a seeded creator row whose `mockCheckCreatorPermission` resolves `false`.
   - Assert 404 and the exact same `Project not found` error envelope produced by a nonexistent UUID/slug, never 403.
   - Assert the governance path emits request-scoped `authz_denial` with the user/project IDs and required role, and the creator path emits `creator_authz_denial` with the user/project/creator IDs and `manageScheduling`.
   - Assert serialized log calls contain neither the supplied slug nor project name/path/body data.
   - Assert denied PATCH/DELETE requests never generate slugs or call update/delete, and denied timeline requests never execute the event query.
   - Include a stakeholder-only caller denied on a creator row, proving stakeholder is not a creator bypass.
   - Retain missing-row 404 tests and assert they do not emit an existing-row authorization-denial event.

5. **Scope construction:** verify one membership lookup for an unfiltered non-admin list, no membership lookup for either admin scope, the admin-only `isNotNull(projects.creatorId)` branch, no predicate for admin-plus-stakeholder, no empty-ID `inArray` case, and matrix-based selection rather than role-name hard-coding. The real exclusion of rows is proved by integration tests below rather than by a mocked DB returning prefiltered fixtures.

6. Retain global stakeholder success tests. Replace admin-only governance refusal expectations according to the route class: 403 for unfiltered/filtered collection and governance creation, but 404 for an existing governance `:id` row.

#### `apps/api/tests/routes/streaming-connect.routes.test.ts` — A2

For **each** of Twitch and YouTube start:

- On success, assert `requireCreatorPermission` was called with the user ID, creator ID, `"manageStreaming"`, and the exact roles array exposed through `ctx.auth.roles`; add the currently missing YouTube assertion and replace both legacy `"manageMembers"` expectations.
- Set a recognizable roles array in at least one success case to prove the fourth argument is forwarded rather than recomputed or omitted.
- On a mocked `ForbiddenError`, assert 403 and that the corresponding `start*Connect` service was not called.
- Rename “lacks owner permission” test descriptions to “lacks manageStreaming permission” so tests remain accurate if the matrix evolves.
- Retain 401, 400, 503, callback, redirect, and secret-safe logging tests unchanged.

#### `apps/api/tests/services/creator-team.test.ts` — A4 logging

Mock `rootLogger.info` and `rootLogger.warn`, then add focused tests that:

- prefetched `["admin"]` returns true, skips `getUserRoles` and membership lookup, and emits exactly the structured `creator_authz_admin_bypass` call above;
- the fallback `getUserRoles` admin path emits the same event;
- `requireCreatorPermission` with admin roles resolves and emits one bypass event without a denial;
- an allowed non-admin emits no bypass event;
- direct `checkCreatorPermission` denial returns false without logging, while denied `requireCreatorPermission` retains `creator_authz_denial` and never emits the bypass event.

#### `apps/web/tests/unit/routes/creators/manage/manage.test.tsx` — A3

Replace the Programming-only cases with a matrix-driven table over every `CREATOR_MEMBER_ROLES` role, with `isAdmin` both false and true. For each of the six real-matrix cases compute:

```ts
const expectedVisible =
  isAdmin || CREATOR_ROLE_PERMISSIONS[memberRole].manageStreaming;
```

For both **Streaming** and **Programming**, assert links exist in the dual-rendered sidebar/mobile output when expected and are absent otherwise. With the current matrix this proves:

- owner: both visible;
- editor and viewer: both hidden;
- platform admin with any creator role: both visible.

Add a separate isolated **matrix-override regression test**:

- Override or mock `CREATOR_ROLE_PERMISSIONS` for that test so `editor.manageStreaming` is `true`, leaving the other editor permissions unchanged.
- Render with `memberRole: "editor"` and `isAdmin: false`.
- Assert that **both Streaming and Programming links render**.
- Restore the original matrix entry in `afterEach` (or through `vi.restoreAllMocks()` when using a property spy), so the override cannot leak into the real-matrix table.

This test fails immediately against the legacy hard-coded `memberRole !== "owner" && !isAdmin` Streaming guard: Programming becomes visible from the overridden matrix while Streaming remains hidden. It passes only when both items consult `creatorPermission: "manageStreaming"`. Thus the suite proves the production edit today rather than waiting for a future real-matrix editor grant.

Retain a non-streaming item assertion where useful to show the general filter still handles unrelated permissions.

### Real-service authorization proof and acceptance mapping

Unit route tests mock the permission service and cannot prove SQL tenant isolation. Add `apps/api/tests/integration/project-authz.test.ts` using real sessions and seeded governance, creator-A, and creator-B projects:

- Owner/editor with `roles: []` can create and manage creator-A projects. Foreign-creator and governance collection/create attempts return 403; every existing foreign-creator or governance `:id` detail/update/delete/events attempt returns 404.
- Viewer and non-member callers receive 403 on creator-A collection/create attempts and 404 on every existing creator-A `:id` route.
- Stakeholder-only callers can manage governance projects. Without `manageScheduling`, creator-A collection/create attempts return 403 and existing creator-A `:id` routes return 404.
- Admin-only callers can manage creator projects. Governance collection/create attempts return 403 and existing governance `:id` routes return 404.
- For each row-addressed route, compare an existing-but-denied project addressed by both UUID and slug with a nonexistent identifier: status, error code, and message must be identical, with no project fields disclosed.
- Unfiltered list responses contain exactly the authorized governance/creator IDs. Specifically, admin-only receives all creator IDs and no governance IDs through the `isNotNull(projects.creatorId)` scope; admin-plus-stakeholder receives both; and a non-stakeholder’s `?creatorId=A` response contains no governance or creator-B rows.
- A zero-capability unfiltered list returns 403 rather than an empty 200 response.
- Authorization denial occurs before mutations, verified by unchanged database rows and absent timeline side effects.

The unit suites pin the exact structured refusal events and their ID-only fields; the integration suite pins the externally visible 401/403/404 behavior and SQL tenant isolation with real sessions.

This supplies A1’s no-data-leak and no-existence-oracle proof at the database boundary. A2 is closed by the two API route suites, A3 by the real-matrix and overridden-matrix web tests, and A4 by the creator-team logging tests plus the explicitly deferred caching decision.

Run `bun run test:unit`, both package `typecheck` scripts, and `bash scripts/check-api-integration.sh` (reporting exit 125 as unavailable when its backing service is absent). Finally perform the item’s running-app loopback: as an owner/editor with no org role, create and manage that creator’s project; confirm Streaming and Programming appear for the owner/admin case and remain hidden for editor/viewer under the unchanged matrix. No child work items are required for this cohesive delivery; only the caching investigation is parked as separate performance work.
