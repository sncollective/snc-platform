---
id: "3paw7s27-s3-multipart-upload-missing-ownership-re-check-on-complete-abort"
title: "S3 Multipart Upload: Missing Ownership Re-check on Complete/Abort"
created: "2026-12-01T01:08:19Z"
updated: "2026-12-09T22:07:20Z"
workflow: "dev"
tags: ["security", "design-review"]
stage: "designing"
domain: ["content"]
surfaces: ["api", "code"]
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "feature"
---
`upload.routes.ts:429` — The complete and abort endpoints for multipart uploads do not re-verify that the caller owns the multipart upload being finalized or cancelled.

Exploitability is low because the `uploadId` is server-generated and opaque, so guessing a valid `uploadId` is not practical. However, there is no explicit ownership enforcement: any authenticated user who discovers or intercepts a valid `uploadId` could complete or abort another user's upload.

Suggested fix: at the start of the complete and abort handlers, look up the multipart upload record (if stored) and verify it belongs to the requesting user before forwarding the S3 call. If no server-side record is kept, add a short-lived association between `uploadId` and `userId` at initiation time.

Confidence: medium. Low exploitability in practice, but the ownership gap is real and worth closing before horizontal scaling increases concurrent uploads.

## Acceptance

- A1. All follow-up S3 multipart upload endpoints in `apps/api/src/routes/upload.routes.ts` (`GET /s3/multipart/:uploadId/:partNumber`, `POST /s3/multipart/:uploadId/complete`, `DELETE /s3/multipart/:uploadId`, `GET /s3/multipart/:uploadId`) verify that the authenticated caller owns the `(uploadId, key)` multipart session before forwarding any S3 call, rejecting unowned, unknown, or mismatched-key requests with 403/404 and zero S3 calls.
- A2. Ownership binding is established on `POST /s3/multipart` and cleaned up on `complete`/`abort` (and bounded/TTL-expired so abandoned uploads cannot grow memory/storage unboundedly).
- A3. Unit tests cover authorized complete/abort/signPart/listParts, cross-user refusal (different authenticated user with valid `uploadId`), mismatched-key refusal, unknown/expired `uploadId` refusal, and post-complete/post-abort cleanup — asserting zero S3 calls on every refused path.
