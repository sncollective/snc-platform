---
id: "px85cw59-signup-audit-log-includes-raw-user-email-addresses"
title: "Signup audit log includes raw user email addresses"
created: "2026-12-01T01:07:51Z"
updated: "2026-12-09T18:30:53Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
kind: "story"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
surfaces: ["api"]
domain: ["identity"]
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

## Acceptance

- A1. The `user_signup` audit log in `apps/api/src/auth/auth.ts` logs `userId` and event metadata only, never the raw `user.email` address.
- A2. A unit test fails on the unrepaired code (when raw `email` is logged) and passes after repair; `docs/logging.md` remains accurate.
