---
id: "1cytkwxh-marketing-emails-list-unsubscribe-list-unsubscribe-post-headers"
title: "Marketing emails: List-Unsubscribe + List-Unsubscribe-Post headers"
created: "2026-12-01T01:08:14Z"
updated: "2026-12-01T01:08:14Z"
workflow: "dev"
stage: "backlog"
kind: "story"
domain: ["community"]
research_origin: "privacy-consent-compliance"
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
