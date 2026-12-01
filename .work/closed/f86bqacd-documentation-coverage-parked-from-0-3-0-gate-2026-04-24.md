---
id: "f86bqacd-documentation-coverage-parked-from-0-3-0-gate-2026-04-24"
title: "Documentation coverage parked from 0.3.0 gate — 2026-04-24"
created: "2026-12-01T01:07:33Z"
updated: "2026-12-01T07:41:51Z"
workflow: "dev"
stage: "withdrawn"
domain: ["ops"]
---
Batch-tracker noting domains where the 0.3.0 release shipped user-facing surface but the docs gate chose to park coverage rather than block the event-day release. The [content.md tus update](../../docs/content.md) was the single gate finding and was applied inline during the gate.

The existing 8 documentation backlog items (creator-lifecycle, invite-flow, logging-conventions, manage-area-access-model, notification-system, simulcast-destination-management x2, streaming-account-connect) remain valid and continue to track their respective 0.3.0 concerns.

## Newly parked — consider scoping post-release

### Chat system guide
No `chat.md`. 0.3.0 ships chat-moderation, chat-presence, message-reactions, word filters, patron badges, and the REST moderation surface (now role-gated per the security fix). A dev reviewing the system currently has to read `chat.routes.ts`, `chat-context.tsx`, and the chat-moderation / chat-rooms services to build a mental model.

Suggested shape: `chat.md` with sections on the WebSocket protocol (`ClientEvent` / `ServerEvent` discriminated unions in `@snc/shared`), room types (platform / channel), the moderation model (ban/timeout/slow-mode + word filters), reactions, and the REST vs WS surface split.

### Design system foundation + adoption guide
No `design-system.md`. 0.3.0 completes the Ark UI foundation, token restructuring, Lucide integration, and shared component conventions. Partially referenced in `ux-decisions.md` but not a canonical guide.

Suggested shape: `design-system.md` covering token layer (`global.css` + `.module.css` boundaries), Ark UI adoption patterns (`ark-ui-v5` tech reference is the library-level doc; this would be platform-level), Lucide icon conventions, component directory structure, and the `data-scope` / `data-part` / `data-state` CSS hook model.

Note: a separate pre-existing backlog item `design-system-phase-5-testing-documentation.md` may cover part of this — dedupe when scoping.

### Live page UX + streaming-viewer surface
`streaming.md` thoroughly covers ingest / playout / Liquidsoap / Harbor infrastructure but not the viewer-side `/live` page: channel selector, theater mode, controls-visibility, mini-player, chat-panel integration, theater-exits-on-escape.

Suggested shape: add a `### Viewer-side /live page` section to `streaming.md` rather than a new doc.

### Landing page coverage
No `landing.md`. Loader-driven data flow (`/api/events/upcoming`, featured creators, recent content, Coming Up section), section ordering, feature-flag-aware composition.

Suggested shape: `landing.md` with loader → component map.

### Upload-edit UX flow
The upload pipeline mechanics are covered in `content.md` (including the new tus section). The UX flow — draft creation, attach media, replace thumbnail, clearMedia PATCH, publish — is not.

Suggested shape: extend `content.md` with a `### Content editing flow` subsection under Lifecycle, walking from draft to publish with the actual UI steps.

### Admin creators data table
`admin.md` covers user management. The new `/admin/creators` TanStack Table page with filtering, status actions, invite dialog is not covered.

Suggested shape: extend `admin.md` with an `### Admin creators table` subsection.

## Why these didn't gate-block

For the 0.3.0 event-day release, docs gate bar was: **does the absence of a doc risk misleading a deploy reviewer, or is it merely incomplete?** Only `content.md` (upload paths) actively described a mechanism that would be stale post-deploy — that got fixed inline. The others are absent-but-not-misleading: a reviewer can read the code, the absence doesn't create a wrong mental model.

## Revisit if

- Coverage debt grows past the point where the "read the code" escape hatch is fair (e.g., chat protocol + moderation rules + reactions + word filters becomes too tangled to map from code alone).
- A new contributor joins who isn't the agent-driven developer who built these systems.
- The `scan-documentation` rule library expands and starts catching these at a finer granularity than the gate does.

## Folded in (2026-12-01)

These were separate backlog items covering the same ground. Each is withdrawn with this item named as the reason and keeps its full text under `.work/closed/`.

- **Creator Lifecycle — Docs Coverage Check** (`7bx7ffht`). Check docs coverage for the creator status model (active/inactive/archived), admin-only creation, archive side effects on content pools, and public query filtering behavior. Relevant files: `apps/api/src/routes/admin-creators.routes.ts`, `apps/api/src/services/creator-lifecycle.ts`. Forwarded from feature/release-0.2.1 (2026-04-02). Target audience: developers reviewing agent work or contributing manually. *Triage:* One of the single-line 'Docs Coverage Check' stubs; fold into the documentation batch.
- **Manage Area Access Model — Docs Coverage Check** (`c0z9vgfa`). Check docs coverage for the updated manage area gating: team membership OR admin (not stakeholder). The stakeholder role is now governance-only, no longer a manage gate. Cover `canManage` semantics in API responses. Relevant files: `apps/web/src/routes/creators/$creatorId/manage.tsx`, `apps/api/src/routes/creator.routes.ts`. Forwarded from feature/release-0.2.2 (2026-04-11). Target audience: developers reviewing … *Triage:* Docs lag the access model, and the code is itself inconsistent (see bug w6xgwgs4).
- **Invite Flow — Docs Coverage Check** (`chx89e64`). Check docs coverage for the invite token lifecycle (create → hash → email → validate → accept), two invite types (`creator_owner`, `team_member`), 7-day expiry, email match check, and SMTP requirement for production. Relevant files: `apps/api/src/services/invites.ts`, `apps/api/src/email/templates/invite.ts`, `apps/api/src/routes/invite.routes.ts`. Forwarded from feature/release-0.2.2 (2026-04-11). Target audience: … *Triage:* Docs-coverage stub; fold into the documentation batch.
- **Notification System — Docs Coverage Check** (`j1zypptc`). Check docs coverage for the follows vs subscribers audience model, preferences schema (per user/event/channel), pg-boss dispatch pipeline, go-live integration, and SMTP requirement for email delivery. Relevant files: `apps/api/src/services/notification-dispatch.ts`, `apps/api/src/services/follows.ts`, `apps/api/src/jobs/handlers/notification-send.ts`. Forwarded from feature/release-0.2.2 (2026-04-11). Target … *Triage:* Docs-coverage stub; fold into the documentation batch.
- **Design System Phase 5 — Testing & Documentation** (`s3615rqt`). Phase 5 — Testing & Documentation: a11y testing tools, component docs, accessibility approach. Ref: `ui-ux-system-plan.md § Phased Roadmap → Phase 5`. *Triage:* One-line pointer to a plan phase. The docs batch already flags the overlap with its design-system guide.
