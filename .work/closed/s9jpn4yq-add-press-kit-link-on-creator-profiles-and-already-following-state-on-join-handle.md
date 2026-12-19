---
id: "s9jpn4yq-add-press-kit-link-on-creator-profiles-and-already-following-state-on-join-handle"
title: "Add Press Kit link on creator profiles and already-following state on /join/:handle"
created: "2026-12-18T01:38:21Z"
updated: "2026-12-19T03:02:12Z"
stage: "done"
workflow: "dev"
surfaces: ["api","ui","code"]
kind: "story"
domain: ["creators","press","community"]
---
Surfaced during the January soft-launch exploratory QA sweep (`e1qtfxsz`, Story candidates / Usability #2 and #3).

## Acceptance
- **A1 — Public creator profile API exposes `hasPressKit`:** `CreatorProfileResponseSchema` in `packages/shared/src/creator.ts` adds optional `hasPressKit: z.boolean().optional()`, and `GET /api/creators/:creatorId` returns `hasPressKit: true` when the creator's published press config has `enabled === true` (and `hasPressKit: false` otherwise) without breaking list/admin callers or existing profile responses.
- **A2 — Creator profile shows `"Press Kit"` discovery link when enabled:** On `/creators/:creatorId`, `CreatorHeader` renders an accessible `"Press Kit"` `<Link>` to `/creators/${creator.handle ?? creator.id}/press` when `creator.hasPressKit === true`, styled with semantic brand CSS tokens (passes `color-leaks.test.ts`), and omits the link when `hasPressKit` is false or absent.
- **A3 — Returning signed-in followers see already-following state on `/join/:handle`:** When a signed-in visitor lands on `/join/:handle` at entry (`step === "capture"`), the page checks `GET /api/creators/${creator.id}/follow` (showing a loading state while pending and degrading gracefully to `false` on error). When `isFollowing === true`, it renders an honest already-following state (e.g., `"You're already following <DisplayName>."`) with actions to update notification preferences (advancing to the preferences step or linking to `/settings/notifications`) and visit the creator's profile (`/creators/${creator.handle ?? creator.id}`), instead of displaying the initial `"Follow <DisplayName>"` CTA. Verified non-followers still see one-tap `"Follow <DisplayName>"` with consent copy, and unverified non-followers still see the email-verification notice.
- **A4 — Verification:** API unit tests cover `GET /api/creators/:creatorId` with `hasPressKit` enabled vs disabled; web unit tests cover `CreatorHeader` Press Kit visibility and `/join/:handle` already-following vs verified non-follower vs unverified states; `tests` (`typecheck` + `test:unit`), `platform-lint`, and `doc-links` pass.

## Boundaries
- No schema migration required (`creator_press_configs` already stores `content.enabled`).
- Do not call `/api/creators/:id/follow` for unauthenticated visitors on `/join/:handle`.
- Preserve existing `CreatorProfileResponse` backwards compatibility (`hasPressKit` optional on the shared schema).
