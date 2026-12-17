---
id: "0rtgd4b6-s-nc-studio-client-interest-intake-form-and-stakeholder-inbox"
title: "S/NC Studio client interest intake form and stakeholder inbox"
created: "2026-12-17T14:34:50Z"
updated: "2026-12-17T14:34:50Z"
workflow: "dev"
tags: ["design-review","security"]
surfaces: ["code","schema","api","ui","docs"]
stage: "designing"
kind: "feature"
domain: ["studio"]
---
## Intent

Replace the external Google Form draft ("S/NC Client Interest Form") with a platform-hosted S/NC Studio client interest intake form at a standalone shareable public route (`/studio/inquire`), decoupled from the `booking` feature flag so it can go live ahead of the human-authored `/studio` marketing page and Phase 2 authenticated booking. Persist submissions in PostgreSQL, send studio notification and submitter confirmation emails, and provide a stakeholder inbox so co-op members can review and triage leads.

## Boundaries

- Owns the updated studio inquiry schema and service taxonomy in `@snc/shared`, the `studio_inquiries` Drizzle schema + migration and public/stakeholder API routes in `@snc/api`, the public `/studio/inquire` route + reusable form component and stakeholder inbox UI in `@snc/web`, inquiry email templates, and standing doc updates (`docs/feature-flags.md`).
- Decouples the studio intake form and stakeholder inquiry inbox from the `booking` feature flag so they can ship independently of unfinished Phase 2 `/settings/bookings` and the placeholder `/studio` marketing page.
- Does **not** replace the `/studio` marketing page copy, rates, equipment list, or photography (human-authored/approved work tracked separately in *Studio Landing Page Polish and Content Details*) and does **not** build authenticated session booking, shared availability, or retainers (*Studio booking beyond inquiries*).
- Keeps customer-facing form copy (intro, question labels/helpers, free-demo promo prompt, confirmation email) cleanly centralized so the operator can complete a thorough human copy pass before production deploy without touching schema or logic; keeps the free-demo promotional question toggleable via configuration.
- Records newsletter opt-in and its `CONSENT_TEXT_REGISTRY` version directly on `studio_inquiries` without forcing account creation or relaxing `consent_log.userId` non-null constraints.

## MVP Form Outline (Baseline Draft)

Human draft from the Google Form, fleshed out with structured contact & project fields (subject to pre-prod operator copy pass):

1. **About You:** Name (required), Band / Artist / Project Name (optional), Email (required), Phone (optional; required if preferred contact is Phone call or Text/SMS), Preferred contact method (`email` default, `phone`, `sms`), Music / project links (optional multi-line), Musical background / previous studio experience (optional textarea).
2. **Your Project:** Services interested in (checkboxes, at least 1 required: `recording`, `mixing`, `mastering`, `audio-podcast-production`, `live-field-recording` [audio & video], `not-sure-yet`), Project format / goal (optional quick select: `single`, `ep`, `album`, `live-field`, `podcast`, `demo`, `other` + open details textarea), Timeline & availability (optional), Rough budget / community-access needs (optional select: Under $500, $500–$1,500, $1,500–$3,000, $3,000+, Not sure yet / discuss sliding scale).
3. **Free Demo & Staying in Touch:** Free demo offer (`yes`, `maybe`, `no`, optional, config-toggleable), How did you hear about S/NC Studio? (optional select), Newsletter opt-in (unchecked checkbox reusing entered email, linked to privacy policy and `CONSENT_TEXT_REGISTRY`).

## Acceptance

- **A1 — Standalone public intake route & real service taxonomy:** `/studio/inquire` is publicly accessible without login and independent of the `booking` feature flag, rendering the three-section MVP intake form (About You, Your Project, Free Demo & Staying in Touch) with the updated music/audio/field-recording service lineup (`recording`, `mixing`, `mastering`, `audio-podcast-production`, `live-field-recording`, `not-sure-yet`), conditional phone validation when `phone` or `sms` is chosen as preferred contact, optional structured project/budget/referral fields, config-toggleable free-demo offer, and unchecked newsletter opt-in using `CONSENT_TEXT_REGISTRY`.
- **A2 — Resilient persistence & anti-spam guard:** `POST /api/studio/inquiries` validates input with Zod, enforces IP rate limiting and a silent honeypot anti-spam trap (no CAPTCHA), persists submissions to `studio_inquiries` in PostgreSQL with initial status `new` and recorded consent text version when newsletter opt-in is checked, and succeeds cleanly even if SMTP is unconfigured or delivery fails (logging email errors rather than dropping the lead).
- **A3 — Studio notification & submitter confirmation emails:** When SMTP is configured, a valid submission sends both a structured notification email to the studio inquiry inbox (including all submitted fields and a link to the stakeholder inbox entry) and a confirmation email to the submitter; unit tests cover both templates and SMTP-failure resilience.
- **A4 — Stakeholder triage inbox & RBAC:** Authenticated `stakeholder` and `admin` users can list inquiries, filter by status (`new`, `contacted`, `demo_scheduled`, `booked`, `archived`), inspect full submission details (with safe external-link rendering for music URLs that rejects non-`http(s)` schemes, contact info, and newsletter opt-in status), update triage status, and save internal follow-up notes via API and web UI. Unauthenticated and unauthorized users receive `401`/`403` on all stakeholder endpoints and are gated in the UI.
- **A5 — Isolated copy & toggleable demo promo:** Customer-facing form and confirmation-email copy live in a clean, centralized location for the pre-prod human copy pass, and disabling the free-demo offer hides the prompt without breaking validation or previously stored inquiries.
- **A6 — Machine verification & docs:** Unit tests (`@snc/shared`, `@snc/api`, `@snc/web`), real-Postgres API integration tests (`migrations` and `integration` checks), semantic CSS token tests (`color-leaks.test.ts`), `platform-lint`, and `doc-links` (including updating `docs/feature-flags.md` for the decoupled studio inquiry surface) all pass.
