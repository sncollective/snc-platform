---
id: "x10hvbyq-pre-prod-copy-pass-and-sign-off-s-nc-studio-client-interest-intake-form"
title: "Pre-prod copy pass and sign-off: S/NC Studio client interest intake form"
created: "2026-12-17T14:34:59Z"
updated: "2026-12-17T14:34:59Z"
workflow: "operator"
stage: "waiting"
kind: "task"
depends_on: ["0rtgd4b6-s-nc-studio-client-interest-intake-form-and-stakeholder-inbox@done"]
---
## What

Complete the human copy pass and pre-production sign-off for the S/NC Studio client interest intake form (`/studio/inquire`) before promoting it to production:

1. Review and refine all customer-facing form copy in the centralized copy module (intro paragraph, section headings, question prompts, helper text, budget/sliding-scale wording, free-demo offer wording and toggle state, and newsletter consent copy).
2. Review the auto-confirmation email sent to prospective studio clients and the studio team notification email format.
3. Confirm production `STUDIO_INQUIRY_EMAIL` routing and verify one real test submission end-to-end once deployed to demo/prod.

## Done when

- All customer-facing copy on `/studio/inquire` and its confirmation email is human-approved (or updated via a quick follow-up edit).
- Free-demo offer toggle state and `STUDIO_INQUIRY_EMAIL` destination are confirmed for production.
- A live test submission reaches the intended studio inbox and appears in the stakeholder triage view.
