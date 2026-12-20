---
id: "x10hvbyq-pre-prod-copy-pass-and-sign-off-s-nc-studio-client-interest-intake-form"
title: "Pre-prod copy pass and sign-off: S/NC Studio client interest intake form"
created: "2026-12-17T14:34:59Z"
updated: "2026-12-20T19:20:00Z"
workflow: "operator"
stage: "waiting"
kind: "task"
depends_on: ["0rtgd4b6-s-nc-studio-client-interest-intake-form-and-stakeholder-inbox@done"]
---
## What

Complete the human copy pass and pre-production sign-off for the S/NC Studio client interest intake form (`/studio/inquire`) before promoting it to production:

1. Review and refine all customer-facing form copy in `apps/web/src/components/studio/studio-inquiry-copy.ts` (intro paragraph, section headings, question prompts, helper text, budget/sliding-scale wording, free-demo offer wording and toggle state, and newsletter consent copy).
   - **Round 3 progress (2026-12-20):** Page heading settled (`"S/NC Studio Client Interest Form"`), newsletter consent checkbox approved; full preamble + question list exported into unified markup sheet (`snc-copy-pass-markup.md`) for human markup.
2. Review the fixed submitter confirmation email copy (keeping zero echoed free text) and studio team notification email format in `apps/api/src/email/templates.ts`.
   - **Round 3 settled (2026-12-20):** Heading → `"Thanks for contacting Signal to Noise Collective"`. Body → `"We received your studio inquiry and are excited to see if you're a good match to collaborate! Madeline will be reviewing your details and will reach out using your preferred contact method."`
3. Review `/privacy` (`apps/web/src/routes/privacy.tsx`), add a brief section covering stored `studio_inquiries` PII, retention, and how prospective clients can request deletion, and bump `PRIVACY_POLICY_VERSION` in `packages/shared/src/consent.ts` so consent rows captured before and after the privacy update remain distinguishable.
4. Confirm production `STUDIO_INQUIRY_EMAIL` and `STUDIO_FREE_DEMO_ENABLED` settings and verify one real test submission end-to-end once deployed to demo/prod.
   - **Round 3 settled (2026-12-20):** `STUDIO_INQUIRY_EMAIL` = `booking@s-nc.org`, CC `studio@s-nc.org` (confirm whether handled by mail alias/group or adding `STUDIO_INQUIRY_CC` support in API). `STUDIO_FREE_DEMO_ENABLED` prod toggle pending markup pass.

## Done when

- All customer-facing copy on `/studio/inquire` and its confirmation email is human-approved (or updated via a quick follow-up edit).
- `/privacy` reflects studio inquiry data storage and deletion-request contact instructions.
- `STUDIO_FREE_DEMO_ENABLED` toggle state and `STUDIO_INQUIRY_EMAIL` destination are confirmed for production.
- A live test submission reaches the intended studio inbox and appears in `/studio/inquiries`.
