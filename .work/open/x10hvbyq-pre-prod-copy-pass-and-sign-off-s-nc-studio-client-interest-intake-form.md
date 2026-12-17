---
id: "x10hvbyq-pre-prod-copy-pass-and-sign-off-s-nc-studio-client-interest-intake-form"
title: "Pre-prod copy pass and sign-off: S/NC Studio client interest intake form"
created: "2026-12-17T14:34:59Z"
updated: "2026-12-17T14:52:51Z"
workflow: "operator"
stage: "waiting"
kind: "task"
depends_on: ["0rtgd4b6-s-nc-studio-client-interest-intake-form-and-stakeholder-inbox@done"]
---
## What

Complete the human copy pass and pre-production sign-off for the S/NC Studio client interest intake form (`/studio/inquire`) before promoting it to production:

1. Review and refine all customer-facing form copy in `apps/web/src/components/studio/studio-inquiry-copy.ts` (intro paragraph, section headings, question prompts, helper text, budget/sliding-scale wording, free-demo offer wording and toggle state, and newsletter consent copy).
2. Review the fixed submitter confirmation email copy (keeping zero echoed free text) and studio team notification email format in `apps/api/src/email/templates.ts`.
3. Review `/privacy` (`apps/web/src/routes/privacy.tsx`), add a brief section covering stored `studio_inquiries` PII, retention, and how prospective clients can request deletion, and bump `PRIVACY_POLICY_VERSION` in `packages/shared/src/consent.ts` so consent rows captured before and after the privacy update remain distinguishable.
4. Confirm production `STUDIO_INQUIRY_EMAIL` and `STUDIO_FREE_DEMO_ENABLED` settings and verify one real test submission end-to-end once deployed to demo/prod.

## Done when

- All customer-facing copy on `/studio/inquire` and its confirmation email is human-approved (or updated via a quick follow-up edit).
- `/privacy` reflects studio inquiry data storage and deletion-request contact instructions.
- `STUDIO_FREE_DEMO_ENABLED` toggle state and `STUDIO_INQUIRY_EMAIL` destination are confirmed for production.
- A live test submission reaches the intended studio inbox and appears in `/studio/inquiries`.
