---
id: "x10hvbyq-pre-prod-copy-pass-and-sign-off-s-nc-studio-client-interest-intake-form"
title: "Pre-prod copy pass and sign-off: S/NC Studio client interest intake form"
created: "2026-12-17T14:34:59Z"
updated: "2026-12-20T21:40:00Z"
workflow: "operator"
stage: "waiting"
kind: "task"
depends_on: ["0rtgd4b6-s-nc-studio-client-interest-intake-form-and-stakeholder-inbox@done"]
---
## What

Complete the human copy pass and pre-production sign-off for the S/NC Studio client interest intake form (`/studio/inquire`) before promoting it to production:

1. Review and refine all customer-facing form copy in `apps/web/src/components/studio/studio-inquiry-copy.ts` (intro paragraph, section headings, question prompts, helper text, budget/sliding-scale wording, free-demo offer wording and toggle state, and newsletter consent copy).
   - **Completed (2026-12-20):** All form copy, preamble, 2 new services (`Video & photography`, `Live show production`), budget sliding-scale disclaimer, limited-time free-demo copy, and `booking@s-nc.org` error fallback approved and landed in code.
2. Review the fixed submitter confirmation email copy (keeping zero echoed free text) and studio team notification email format in `apps/api/src/email/templates.ts`.
   - **Completed (2026-12-20):** Heading (`"Thanks for contacting Signal to Noise Collective"`) and Madeline's confirmation body landed in `apps/api/src/email/templates.ts`.
3. Review `/privacy` (`apps/web/src/routes/privacy.tsx`), add a brief section covering stored `studio_inquiries` PII, retention, and how prospective clients can request deletion, and bump `PRIVACY_POLICY_VERSION` in `packages/shared/src/consent.ts` so consent rows captured before and after the privacy update remain distinguishable.
   - **Completed (2026-12-20):** Human-authored privacy policy (signed by Kevin Cook, `admin@s-nc.org` contact, covering accounts, strictly-necessary cookies, follows, and Studio inquiries) landed in `apps/web/src/routes/privacy.tsx`, and `PRIVACY_POLICY_VERSION` bumped to `2026-12-20`.
4. Confirm production `STUDIO_INQUIRY_EMAIL` and `STUDIO_FREE_DEMO_ENABLED` settings and verify one real test submission end-to-end once deployed to demo/prod.
   - **Settled (2026-12-20):** `STUDIO_INQUIRY_EMAIL=booking@s-nc.org` (CC capability parked in `jhxdg2ap`), `STUDIO_FREE_DEMO_ENABLED=true`. Remaining check: one live test submission after deploy to verify delivery to `booking@s-nc.org` and `/studio/inquiries`.

## Done when

- All customer-facing copy on `/studio/inquire` and its confirmation email is human-approved (or updated via a quick follow-up edit).
- `/privacy` reflects studio inquiry data storage and deletion-request contact instructions.
- `STUDIO_FREE_DEMO_ENABLED` toggle state and `STUDIO_INQUIRY_EMAIL` destination are confirmed for production.
- A live test submission reaches the intended studio inbox and appears in `/studio/inquiries`.
