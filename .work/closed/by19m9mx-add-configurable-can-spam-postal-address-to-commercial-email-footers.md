---
id: "by19m9mx-add-configurable-can-spam-postal-address-to-commercial-email-footers"
title: "Add configurable CAN-SPAM postal address to commercial email footers"
created: "2026-12-28T05:30:26Z"
updated: "2026-12-28T06:14:19Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["api","docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["community"]
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
---
## Intent

Satisfy CAN-SPAM (`15 U.S.C. § 7704(a)(5)(A)(iii)`) commercial-email postal-address requirements (`CTL-TRAN-14`, `CTL-TRAN-15`) by wiring a configurable physical postal address into S/NC's marketing/commercial email footer while keeping transactional emails strictly non-promotional.

## Acceptance

- A1. Add optional env var `ORGANIZATION_POSTAL_ADDRESS` to `apps/api/src/config.ts` (trimmed non-empty string when set, defaulting to `undefined`) and document it in `.env.example` and `docs/email.md`. Log a clear startup warning in `production` (via Pino, never throwing on startup so minimal launch is unblocked before the PO Box is active) when `ORGANIZATION_POSTAL_ADDRESS` is unset.
- A2. Update `formatUnsubscribeFooter` in `apps/api/src/email/templates.ts` (and verify every marketing/notification email template that calls it: `go-live`, `new-content`, `channel-go-live`, and any other commercial/marketing email) so that whenever `ORGANIZATION_POSTAL_ADDRESS` is configured (or passed explicitly via optional parameter defaulting to `config.ORGANIZATION_POSTAL_ADDRESS`), the footer renders the HTML-escaped postal address in both `html` and `text` bodies cleanly alongside the plain one-click unsubscribe link.
- A3. Confirm transactional email templates (`buildMailingListConfirmEmail`, OTP/password reset in `auth.ts`, studio inquiry confirmation/notification, creator invite) remain strictly transactional (no marketing headers, no promotional content).
- A4. Add unit tests covering: (a) footer rendering with `ORGANIZATION_POSTAL_ADDRESS` set (both HTML-escaped and plain text), (b) clean omission without blank artifacts when unset, (c) config parsing/trimming and production startup warning when unset.
