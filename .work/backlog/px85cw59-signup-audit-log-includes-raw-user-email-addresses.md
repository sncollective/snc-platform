---
id: "px85cw59-signup-audit-log-includes-raw-user-email-addresses"
title: "Signup audit log includes raw user email addresses"
created: "2026-12-01T01:07:51Z"
updated: "2026-12-01T01:07:51Z"
workflow: "dev"
tags: ["security"]
stage: "backlog"
kind: "story"
---
## Severity
Low

## Domain
Data Protection

## Location
`apps/api/src/auth/auth.ts:117`

## Evidence
```ts
rootLogger.info(
  {
    event: "user_signup",
    userId: user.id,
    email: user.email,
```

### Migration provenance

- Legacy gate origin: security
- Origin: 0.4.0 gate debt; retained as evidence rather than binding this backlog item to the shipped release.
## Remediation direction
Log user id and event metadata only, or hash/redact email addresses in production logs.
