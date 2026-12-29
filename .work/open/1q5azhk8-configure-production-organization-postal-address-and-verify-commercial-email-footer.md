---
id: "1q5azhk8-configure-production-organization-postal-address-and-verify-commercial-email-footer"
title: "Configure production ORGANIZATION_POSTAL_ADDRESS and verify commercial email footer"
created: "2026-12-29T15:47:13Z"
updated: "2026-12-29T15:47:13Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Before sending commercial or mailing-list email in production (`CTL-TRAN-14`, `CTL-TRAN-15` in `docs/ops/compliance-control-register.md`), configure a deliverable physical mailing address in `ORGANIZATION_POSTAL_ADDRESS` in the production environment and send a test mailing-list/commercial email to verify the rendered footer includes the physical address and working unsubscribe link.

## Done when

- `ORGANIZATION_POSTAL_ADDRESS` is set to a valid deliverable physical address in the production environment.
- A rendered production test email confirms the postal address and one-click/footer unsubscribe link appear cleanly.
- `CTL-TRAN-14` and `CTL-TRAN-15` in `docs/ops/compliance-control-register.md` are updated to `Enforced`.
