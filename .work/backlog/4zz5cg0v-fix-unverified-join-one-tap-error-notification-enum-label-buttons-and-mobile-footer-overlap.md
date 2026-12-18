---
id: "4zz5cg0v-fix-unverified-join-one-tap-error-notification-enum-label-buttons-and-mobile-footer-overlap"
title: "Fix unverified /join one-tap error, notification enum label/buttons, and mobile footer overlap"
created: "2026-12-18T01:38:18Z"
updated: "2026-12-18T01:38:18Z"
workflow: "dev"
tags: ["bug","review"]
surfaces: ["ui","api"]
stage: "backlog"
kind: "story"
domain: ["community","design-system"]
---
# Fix unverified /join one-tap error, notification enum label/buttons, and mobile footer overlap

## Context
Surfaced by the January soft-launch exploratory QA sweep (`e1qtfxsz`, Blocker #3, Usability #1 & #4, Copy #1):
1. Freshly registered fans (`/register` auto-signs-in with `emailVerified: false`) clicking `Follow <Creator>` on `/join/:handle` hit `403 FORBIDDEN: Email not verified` from `POST /api/join/:id/complete`, which the UI swallows into a dead-end `"Couldn't follow. Please try again."` with no verification guidance or resend action.
2. `/settings/notifications` leaks the raw internal enum `channel_go_live` (because `EVENT_TYPE_LABELS` is `Record<string, string>` instead of exhaustive `Record<NotificationEventType, string>`) and renders unstyled native `<button>On</button>` toggles.
3. On mobile (`390×844`), the fixed bottom tab bar overlaps `<footer>` text on short pages (`/join/:handle`, `/studio`, `/unsubscribe`).

## Acceptance
- **A1 — Unverified signed-in fan on `/join/:handle` gets actionable flow (no dead-end 403):** Clicking follow on `/join/:handle` as a freshly registered unverified user either completes cleanly or presents clear email-verification instructions with a working resend-verification action rather than `"Couldn't follow. Please try again."`.
- **A2 — Exhaustive human-readable labels and styled toggles on `/settings/notifications`:** `EVENT_TYPE_LABELS` is typed exhaustively over all notification event types (`channel_go_live` renders a human-readable label) and toggle buttons use semantic design-system styling in light and dark modes (`color-leaks.test.ts` passing).
- **A3 — Mobile bottom tab bar clears `<footer>` on short pages:** At `390×844`, `<footer>` sits clear above the fixed bottom tab bar on `/join/:handle`, `/studio`, and `/unsubscribe` with no visual overlap, verified by unit/E2E checks (including `/privacy` `<title>` metadata if absent).
