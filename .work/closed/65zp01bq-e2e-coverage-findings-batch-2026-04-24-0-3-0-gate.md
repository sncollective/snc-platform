---
id: "65zp01bq-e2e-coverage-findings-batch-2026-04-24-0-3-0-gate"
title: "E2E coverage findings batch — 2026-04-24 (0.3.0 gate)"
created: "2026-12-01T01:08:47Z"
updated: "2026-12-01T07:41:50Z"
workflow: "dev"
stage: "withdrawn"
domain: ["ops"]
---
Batch-tracker for the e2e coverage gaps surfaced during the 0.3.0 testing-gate triage that were not bound to 0.3.0 as release blockers. Two gaps were bound and shipped with the release; everything below is deferred.

The bound-and-shipped: testing-landing-coming-up-event-row, testing-live-page-chat-panel-render.

## Deferred coverage gaps

### Admin creators data table (new `/admin/creators` route)
Zero e2e coverage on the new TanStack Table-backed admin creators management page. admin-roles.spec.ts covers the admin sidebar + playout/simulcast but doesn't navigate to `/admin/creators`. Loader error or table component crash would be invisible to the suite. Not event-day critical — admin-only path.

### Invite accept page error state
Zero coverage on `/invite/$token`. Even a basic "authenticated user + invalid token shows error state, not a crash" test would guard against unhandled loader crashes. Not event-day critical — invites aren't used during the livestream itself. Pair with the `security-invite-audit-log-gap` testing concern when scoping.

### Chat send/receive + WebSocket round-trip
The render-level chat panel test (from `testing-live-page-chat-panel-render`) covers mount. Full protocol testing — connect, join room, send message, receive broadcast, reaction toggles, moderator timeout/ban flows — requires a running WebSocket server with seeded room state and substantial test infrastructure. Post-0.3.0 scope.

### Patron badges in chat messages
No e2e verifies a patron badge renders on a chat message for a subscribed user. Requires a subscription fixture + patron auth state. Depends on the WebSocket round-trip infrastructure above.

### Resumable uploads (tus) round-trip
No e2e coverage of the Uppy/tus upload flow, progress display, or resume-on-refresh. Requires a running tusd container + a large binary fixture — infeasible in the current golden-path e2e setup against staging. Unit/integration tests cover the hook + server logic; prod verification handles the end-to-end S3 case. Post-0.3.0 scope.

### Notification inbox UI (`/settings/notifications`)
No spec navigates the notifications settings route or asserts inbox notification items render. Pair with the notification-preferences-ui-nav-link item when scoping.

### Creator profile head() title isolation (SEO fix)
No e2e asserts `page.title()` equals the creator's display name rather than the generic site-wide title. SEO regression is detectable post-event via lighthouse / crawl. Not user-visible on event day.

### Event-form edit visibility preservation
No e2e covers editing a calendar `show`-type event and asserting visibility stays at `subscribers`. The fix is a deletion at the web-component layer; a unit test on the form would actually catch it better than an e2e. Low event-day risk.

### Mobile nav bottom tab bar structural assertion
Responsive spec only checks `scrollWidth` overflow at 320px. Does not assert the bottom tab bar renders or nav items are reachable on mobile. Visually verifiable during manual smoke.

### Streaming-account-connect OAuth start + callback redirect
Already marked as OUT-OF-E2E in the 0.3.0 bundle's `## Prod verification` section — requires real Twitch/YouTube dev-app credentials. Not e2e-addressable.

### Access-model non-admin team member journey
Already marked as OUT-OF-E2E in the 0.3.0 bundle — prod-only because dev uses admin-bypass for the manage area.

## Pre-existing e2e failures surfaced during the gate run

Running `landing.spec.ts` + `live-streaming.spec.ts` against staging during the 0.3.0 gate showed three pre-existing failures unrelated to 0.3.0 content:

- `[chromium + mobile] Landing page › loads with hero section and featured creators` — hero section `toBeVisible()` times out. Likely staging-state drift (demo seed vs. dev changes accumulating during the session); re-seeding would probably fix.
- `[mobile] Live streaming page (authenticated) › theater mode toggle is present` — mobile-only; theater-mode button may be hidden by responsive CSS at that viewport.

Worth a brief maintenance pass post-release to stabilize before they become real CI blockers.

## How to consume this

`/scope <topic>` to promote sub-clusters. The WebSocket infrastructure for full chat e2e is the largest of these — likely a design-first pass. The rest are small self-contained spec additions.

## Revisit if

- CI starts gating on the pre-existing failures above (they become a real release blocker).
- E2E infrastructure expands to support WebSocket round-trips (unblocks the chat cluster).
- A coverage-impact incident (a regression slipping past the suite into prod) changes the risk calculus — revisit the "not event-critical" designations.

## Folded in (2026-12-01)

These were separate backlog items covering the same ground. Each is withdrawn with this item named as the reason and keeps its full text under `.work/closed/`.

- **Testing: creator lifecycle e2e coverage** (`0j3ab8p7`). Verify golden-path e2e coverage for the creator lifecycle flows: creator listing shows only active creators, creator detail returns 404 for inactive/archived creators, content feed excludes non-active creator content, and admin creator CRUD operations. Relevant files: `apps/api/src/routes/creator.routes.ts`, `apps/api/src/routes/admin-creators.routes.ts`, `apps/api/src/routes/content.routes.ts`. Forwarded from … *Triage:* Auto-forwarded release stub. Fold into the e2e coverage batch, which already lists the admin-creators gap.
- **Testing: creator simulcast destinations e2e coverage** (`9ak5rg3f`). Verify golden-path e2e coverage for the creator manage streaming page simulcast section: section is visible to owners, CRUD operations work, and cap enforcement is applied. Tests should confirm that non-owners do not see the simulcast section. Relevant files: `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx`, `apps/api/src/routes/streaming.routes.ts`. Forwarded from feature/s-nc-tv (2026-03-31). *Triage:* Auto-forwarded release stub; unit-covered. Fold into the e2e coverage batch.
- **Testing: go-live notification dispatch e2e coverage** (`g45snjns`). Verify e2e coverage for the go-live notification flow: the `on_publish` SRS callback fires `dispatchNotification` for the `go_live` event, a pg-boss job is enqueued, the audience is resolved (followers + subscribers, deduped), and jobs are recorded in the `notification_jobs` table. Relevant files: `apps/api/src/routes/streaming.routes.ts`, `apps/api/src/services/notification-dispatch.ts`, … *Triage:* Auto-forwarded release stub; really an API integration test, not Playwright. Fold into the coverage batch.
- **Testing: streaming account connect e2e coverage** (`vzqa6bk7`). Verify golden-path e2e coverage for Twitch/YouTube OAuth connect buttons on the streaming manage page: connect buttons are visible, OAuth redirect flow initiates, auto-created inactive simulcast destinations appear after connect, and success/error query param feedback renders correctly. Relevant files: `apps/api/src/routes/streaming-connect.routes.ts`, `apps/api/src/services/streaming-connect.ts`, … *Triage:* Needs real Twitch/YouTube credentials, so not e2e-addressable. Already covered by an open operator verification item.
- **Testing: manage area membership gating e2e coverage** (`1b439vg3`). Verify golden-path e2e coverage for the updated `beforeLoad` guard on `/creators/$creatorId/manage`: non-member non-admin receives AccessDeniedError, team members (owner/editor/viewer) get access, admin still bypasses membership check, and the "Manage" link visibility on the creator header matches the `canManage` flag. The guard was changed from stakeholder/admin to team-membership OR admin in feature/release-0.2.2. … *Triage:* One of nine single-line 'Testing: X e2e coverage' stubs forwarded from 0.2.x releases; fold into the e2e batch.
- **Testing: creator follow/unfollow e2e coverage** (`envy7ae9`). Verify golden-path e2e coverage for the follow button toggle on creator header: follow state renders correctly on page load, toggling follow persists the new state, and unfollow reverts the state. Relevant files: `apps/api/src/routes/follow.routes.ts`, `apps/api/src/services/follows.ts`, `apps/web/src/components/creator/creator-header.tsx`. Forwarded from feature/release-0.2.2 (2026-04-11). *Triage:* e2e-coverage stub; fold into the batch.
- **Testing: notification bell e2e coverage** (`pryyp114`). Verify golden-path e2e coverage for the notification bell mounted in the nav bar for authenticated users: bell is visible when logged in, hidden when logged out, badge count renders correctly, and the dropdown opens and dismisses. Relevant files: `apps/web/src/components/layout/nav-bar.tsx`, `apps/web/src/components/notification-bell.tsx`. Forwarded from feature/release-0.2.5 (2026-04-04). *Triage:* e2e-coverage stub; fold into the batch (its 'notification inbox UI' finding is adjacent).
- **Testing: invite flow e2e coverage** (`vrjhe9mm`). Verify golden-path e2e coverage for two invite journeys: 1. Admin-invites-creator: admin creates invite → email token → accept page → creator profile created → lands in manage settings. 2. Creator-invites-team-member: owner creates invite → accept page → team membership added. Relevant files: `apps/api/src/routes/invite.routes.ts`, `apps/api/src/services/invites.ts`, `apps/web/src/routes/invite/$token.tsx`, … *Triage:* Same gap as the batch's 'invite accept page' finding.
