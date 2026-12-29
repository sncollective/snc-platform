---
id: "e7exy64h-enable-require-admin-mfa-in-production-and-enroll-platform-admins-in-totp"
title: "Enable REQUIRE_ADMIN_MFA in production and enroll platform admins in TOTP"
created: "2026-12-29T15:47:06Z"
updated: "2026-12-29T15:47:06Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Before production admin use (`CTL-AUTH-03` in `docs/ops/compliance-control-register.md`), set `REQUIRE_ADMIN_MFA=true` in the production environment, enroll every platform admin account in TOTP two-factor authentication via `/settings`, and store single-use backup recovery codes in the offline operations vault.

## Done when

- `REQUIRE_ADMIN_MFA=true` is configured in production and verified active on startup.
- Every platform admin account has TOTP MFA enrolled and backup codes stored offline.
- `CTL-AUTH-03` in `docs/ops/compliance-control-register.md` is updated to `Enforced` with completion date recorded in the operations evidence store.
