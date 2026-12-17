---
id: "1cytkwxh-marketing-emails-list-unsubscribe-list-unsubscribe-post-headers"
title: "Marketing emails: List-Unsubscribe + List-Unsubscribe-Post headers"
created: "2026-12-01T01:08:14Z"
updated: "2026-12-17T20:35:33Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["community"]
research_origin: "privacy-consent-compliance"
tags: ["security","review","integration"]
surfaces: ["code","api","ui","docs"]
---
Every marketing-class email (band go-live / new-content notifications, lifecycle/funnel-to-
subscription) must carry a one-click unsubscribe. Two requirements converge:

- **CAN-SPAM**: a functioning opt-out mechanism on every commercial email; opt-out honored within
  10 business days; the link must stay live ≥30 days; no fee or account creation to opt out.
- **Deliverability**: Gmail (2024) and Yahoo (2024) require `List-Unsubscribe` +
  `List-Unsubscribe-Post` one-click headers for bulk senders, or inbox placement degrades.

**Proposed change:** the self-hosted SMTP / Nodemailer path must emit `List-Unsubscribe` and
`List-Unsubscribe-Post` headers on all marketing-class emails, and every marketing email must
carry a plain "unsubscribe from all" (not only a multi-step preference center). Transactional
emails (OTP, verification, password reset, billing receipts) are exempt.

## Research grounding

**Source**: `privacy-consent-compliance` campaign (org research band), Position 5 — "Email
classification drives unsubscribe obligations."

The classification of S/NC's specific email types and the operational header requirement come from
the campaign's applied-policy-UX facet; the CAN-SPAM mechanics are grounded in the US-compliance
facet (15 U.S.C. §7704 + 16 CFR §316.5).

## Absorbs community-unsubscribe-link-emails (2026-06-15)

`community-unsubscribe-link-emails` (2026-04-20) archived into this item — same one-click unsubscribe
work; this is the research-grounded superset (RFC 8058 token-based no-auth endpoint + CAN-SPAM +
Gmail/Yahoo deliverability headers).

## Intent

Add RFC 8058 one-click unsubscribe (`List-Unsubscribe` and `List-Unsubscribe-Post` headers), a stateless signed-token no-auth unsubscribe endpoint, plain "Unsubscribe from all" links in all marketing/notification emails, and a zero-login `/unsubscribe` web confirmation page for CAN-SPAM compliance and Gmail/Yahoo deliverability.

## Boundaries

- **In scope:** `sendEmail` header support (`List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click`), HKDF-derived HMAC-SHA256 stateless unsubscribe token (90-day TTL, timing-safe verification), unauthenticated `POST /api/email/unsubscribe` (both RFC 8058 `application/x-www-form-urlencoded` `List-Unsubscribe=One-Click` and JSON `{ token }`) + non-mutating `GET /api/email/unsubscribe` redirect, wiring into `handleNotificationSend` and all three marketing email templates (`go-live`, `channel-go-live`, `new-content`), zero-login `/unsubscribe` web confirmation route, `consent_log` opt-out audit row, Pino token redaction, docs, and full unit + real-Postgres integration tests.
- **Out of scope:** Adding unsubscribe headers to transactional emails (Better Auth OTP/verification/password reset, invites, studio inquiry confirmation/stakeholder alert), database schema migrations (uses existing `notification_preferences` and `consent_log` tables), per-creator partial unsubscribe tokens, or rewriting `/privacy` copy (tracked in the site-wide copy pass operator task).

## Acceptance

- **A1 (RFC 8058 headers on marketing emails only):** `sendEmail` (`apps/api/src/email/send.ts`) supports emitting `List-Unsubscribe: <url>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers. All marketing-class notification emails sent via `handleNotificationSend` (`go_live`, `new_content`, `channel_go_live`) include both headers pointing to `${baseUrl}/api/email/unsubscribe?token=<signedToken>`. Transactional emails (auth OTP/verification/password reset, invites, studio inquiry confirmation/alerts) do NOT include `List-Unsubscribe` headers.
- **A2 (Stateless HMAC-SHA256 tokens with 90-day TTL):** `apps/api/src/lib/unsubscribe-token.ts` signs and verifies URL-safe tokens (`<base64url(payload)>.<base64url(sig)>`) using a domain-separated HKDF-SHA256 key derived from `BETTER_AUTH_SECRET`, carrying `{ v: 1, uid, iat, exp }` with a 90-day TTL (exceeding CAN-SPAM's 30-day floor), zero PII/email address in the token, and constant-time signature verification (`crypto.timingSafeEqual`). Expired, tampered, malformed, or wrong-version tokens are rejected.
- **A3 (No-auth RFC 8058 POST & safe non-mutating GET endpoint):** Public routes mounted under `/api/email`:
  - `POST /api/email/unsubscribe` (no auth required, rate-limited, `Cache-Control: no-store`) accepts RFC 8058 `application/x-www-form-urlencoded` (`List-Unsubscribe=One-Click` with `?token=...` query param) and JSON (`{ token }`). On a valid token, atomically sets `notification_preferences.enabled = false` for all `NOTIFICATION_EVENT_TYPES` on `channel: "email"` for that user and inserts an append-only `consent_log` withdrawal row (`consentType: "email_unsubscribe"`, `source: "one_click_unsubscribe"` or `"web_unsubscribe"`) when the user exists, returning `200 { unsubscribed: true }` idempotently (including if already unsubscribed or if the user was deleted). Rejects missing/malformed/expired/tampered tokens or non-conforming form bodies with `400 ValidationError`.
  - `GET /api/email/unsubscribe` NEVER mutates state (safe against email link pre-fetchers); responds with `303 See Other` (`Cache-Control: no-store`) redirecting to `${baseUrl}/unsubscribe?token=...` (or `${baseUrl}/unsubscribe` if token is missing/invalid format).
  - Unsubscribe tokens are never logged (Pino redaction covers token body fields; route logs never include raw tokens or query strings).
- **A4 (Plain "Unsubscribe from all" body link + zero-login `/unsubscribe` page):**
  - All three marketing email templates (`go-live.ts`, `channel-go-live.ts`, `new-content.ts`) render a plain "Unsubscribe from all emails" link pointing to `${baseUrl}/unsubscribe?token=<signedToken>` in both HTML and plain-text bodies (no login or multi-step preference center required).
  - Public web route `/unsubscribe` (`apps/web/src/routes/unsubscribe.tsx`) requires no authentication, reads `?token=...`, renders a single clear "Unsubscribe from all emails" action posting `{ token }` to `POST /api/email/unsubscribe`, displays accessible confirmed and invalid/expired states (`role="status"` / `role="alert"`), offers an optional link to `/settings/notifications`, defines `head()`, and passes `color-leaks.test.ts` using semantic CSS tokens.
- **A5 (Verification & docs):** Standing docs (`docs/` and `CHANGELOG.md`) document the RFC 8058 unsubscribe flow and marketing-vs-transactional classification. Unit tests (token crypto/expiry/tamper, `sendEmail` headers, template HTML/text links, web `/unsubscribe` states) and real-Postgres integration tests (`POST` RFC 8058 form + JSON, `GET` non-mutation redirect, idempotency, deleted-user idempotency, invalid/expired token 400, subsequent `dispatchNotification` and `dispatchChannelGoLive` suppressing email for unsubscribed users, `consent_log` withdrawal audit row) plus `tests`, `platform-lint`, `doc-links`, and `integration` checks all pass.
