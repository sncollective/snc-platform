---
id: "rfmyrz25-register-dmca-512-designated-agent-at-copyright-gov-and-configure-dmca-agent-env-vars"
title: "Register DMCA §512 designated agent at copyright.gov and configure DMCA_AGENT_* env vars"
created: "2026-12-28T20:32:36Z"
updated: "2026-12-28T20:32:36Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "ops"
---
## What

Before opening public creator uploads (Wave 2 Gate B), register S/NC's DMCA §512(c)(2) designated copyright agent with the U.S. Copyright Office (`https://www.copyright.gov/dmca-directory/`, $6 fee, triennial renewal reminder) and set `DMCA_AGENT_NAME`, `DMCA_AGENT_EMAIL`, and `DMCA_AGENT_ADDRESS` in production secrets.

## Done when

- U.S. Copyright Office DMCA Designated Agent Directory listing is active and triennial renewal date is recorded in `docs/ops/access-and-vendor-register.md`.
- Production env vars (`DMCA_AGENT_*`) are populated and verified on `/dmca`.
