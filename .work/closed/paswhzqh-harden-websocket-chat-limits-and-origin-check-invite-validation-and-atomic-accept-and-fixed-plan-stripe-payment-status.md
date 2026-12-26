---
id: "paswhzqh-harden-websocket-chat-limits-and-origin-check-invite-validation-and-atomic-accept-and-fixed-plan-stripe-payment-status"
title: "Harden WebSocket chat limits and Origin check, invite validation and atomic accept, and fixed-plan Stripe payment status"
created: "2026-12-26T13:40:35Z"
updated: "2026-12-26T16:53:00Z"
tags: ["security","bug"]
surfaces: ["api"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["streaming","creators","community"]
---
## Intent

Close three medium-severity abuse and integrity gaps across WebSocket chat, creator invites, and Stripe fixed-plan checkout webhooks before Demo UAT and 0.5.0 launch.

## Acceptance

- A1. WebSocket chat (`apps/api/src/ws.ts`, `apps/api/src/routes/chat.routes.ts`):
  - Validate the HTTP `Origin` header during WebSocket upgrade against configured `CORS_ORIGIN` origins (rejecting cross-origin WS upgrades when `Origin` is present and not allowed).
  - Enforce a baseline per-connection message rate limit even when `slowModeSeconds === 0` (e.g., max 10 messages per 10 seconds per socket) and rate-limit `join` frames (e.g., max 10 joins per 60 seconds per socket) so anonymous clients cannot flood DB queries or broadcast storms.
- A2. Invites (`apps/api/src/routes/invite.routes.ts`, `apps/api/src/services/invites.ts`):
  - Apply rate limiting and `Cache-Control: no-store` on `GET /api/invites/:token`.
  - Wrap `acceptInvite` in `db.transaction` using an atomic conditional claim (`WHERE id = ... AND accepted_at IS NULL`) so concurrent accept requests on a `creator_owner` or `team_member` invite cannot double-accept or create duplicate creator profiles.
- A3. Fixed-plan Stripe webhook (`apps/api/src/routes/webhook.routes.ts`):
  - Verify `session.payment_status === "paid"` inside `handleCheckoutCompleted` before activating a fixed-plan subscription (aligning with Founder checkout), returning cleanly without activating unpaid/async sessions.
- A4. Unit tests cover: WS cross-origin rejection, baseline message & `join` flood throttling, invite `GET` `Cache-Control: no-store` & rate limiting, concurrent/duplicate `acceptInvite` rejection, and unpaid fixed-plan `checkout.session.completed` rejection.

## Boundaries

- Do not alter the invite acceptance UX flow on `/invite/$token` (which relies on `ValidateInviteResponse`).
- Do not change Founder Supporter checkout behavior (which already verifies `payment_status === "paid"`).
