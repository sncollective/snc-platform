---
id: "3paw7s27-s3-multipart-upload-missing-ownership-re-check-on-complete-abort"
title: "S3 Multipart Upload: Missing Ownership Re-check on Complete/Abort"
created: "2026-12-01T01:08:19Z"
updated: "2026-12-09T22:24:00Z"
workflow: "dev"
tags: ["security", "design-review"]
stage: "implementing"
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


## Design

### Outcome and current boundary

All four follow-up multipart endpoints currently trust an authenticated caller’s `uploadId` and `key` and immediately forward them to S3:

- `GET /s3/multipart/:uploadId/:partNumber` → `signPart`
- `GET /s3/multipart/:uploadId` → `listParts`
- `POST /s3/multipart/:uploadId/complete` → `completeMultipartUpload`
- `DELETE /s3/multipart/:uploadId` → `abortMultipartUpload`

`POST /s3/multipart` already calls `verifyOwnership`, validates the upload, generates the canonical key server-side, and receives an opaque `uploadId` from S3. The missing boundary is a durable association between that returned `uploadId`, the initiating `user.id`, and the generated key.

The implementation will bind all three values at initiation and require an exact match before every follow-up S3 operation. No S3 lookup will be used to determine authorization. Successful completion and abortion will consume the binding; abandoned bindings will expire and the store will have a hard entry limit.

This is one cohesive feature with no child items: add the ownership service, wire the existing routes, and prove the behavior through unit and real-storage integration tests.

### Alternatives considered

| Mechanism | Assessment |
|---|---|
| **Parse the key prefix and call `verifyOwnership` on every follow-up** | The canonical key can be parsed into purpose/resource ID, and this would re-check current creator permission. It does **not** prove that the supplied `uploadId` was issued to that caller, nor does it establish or clean up an initiation-time binding. A creator teammate or admin presenting another user’s `uploadId` with an otherwise valid key would still pass. It therefore cannot satisfy A1/A2 alone. |
| **PostgreSQL multipart-session table** | A table keyed by `uploadId`, with `userId`, `key`, and `expiresAt`, survives restarts and works across instances. It also requires a schema migration, expiry deletion, and additional database access on every part-signing request. That is unnecessary operational weight for the current single-instance deployment. Keep this as the migration path when horizontal scaling becomes real. |
| **Bounded TTL in-memory ownership store** | Directly represents the required `(uploadId, userId, key)` capability, is O(1) on the hot part-signing path, needs no migration, and fails closed on unknown sessions. Process-local loss after restart is an availability limitation, not an authorization bypass. This best fits the current architecture. |
| **In-memory binding plus repeated `verifyOwnership`** | Adds current-membership revocation checks, but retains all process-local limitations and adds content/membership queries for every signed 50 MiB part. Exact key equality already prevents key substitution, and the existing presigned part URLs themselves remain usable after issuance. No new revocation requirement justifies that cost in this item. |

Choose the **bounded TTL in-memory ownership store**, while retaining the existing `verifyOwnership` check at initiation. A future shared PostgreSQL implementation can preserve the same service interface when multi-instance operation is required.

### Ownership service contract

Add `apps/api/src/services/multipart-upload-ownership.ts`:

```ts
export interface MultipartUploadBinding {
  readonly uploadId: string;
  readonly userId: string;
  readonly key: string;
}

export interface MultipartUploadOwnershipStore {
  register(binding: MultipartUploadBinding): void;
  assertOwned(uploadId: string, userId: string, key: string): void;
  remove(uploadId: string): void;
}

export interface MultipartUploadOwnershipStoreOptions {
  readonly ttlMs?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

export const MULTIPART_UPLOAD_SESSION_TTL_MS = 86_400_000; // 24 hours
export const MULTIPART_UPLOAD_SESSION_MAX_ENTRIES = 10_000;

export const createMultipartUploadOwnershipStore = (
  options?: MultipartUploadOwnershipStoreOptions,
) => MultipartUploadOwnershipStore;

export const multipartUploadOwnership: MultipartUploadOwnershipStore;
```

The exported factory supports deterministic tests with an injected clock and small limits; routes use the module singleton. Exported functions carry the required behavioral JSDoc, especially `assertOwned`’s `NotFoundError` contract and registration’s expiry/eviction behavior.

The private entry shape is:

```ts
interface MultipartUploadSessionEntry extends MultipartUploadBinding {
  readonly expiresAt: number;
}
```

Behavior:

- `register` stores the exact S3-returned `uploadId`, initiating `userId`, and server-generated `key`, with `expiresAt = now() + ttlMs`.
- TTL is **24 hours**, matching the existing incomplete-upload cleanup threshold in `apps/api/src/jobs/register-workers.ts` (`olderThanSecs: 86400`). It is fixed at initiation; sign/list activity does not extend it.
- Registration removes expired entries before enforcing the **10,000-entry** limit. If still full, it evicts entries in oldest-insertion order until the new entry fits. An evicted session subsequently behaves exactly like an unknown session. This keeps memory bounded without timers or a background interval.
- `assertOwned` first treats `now() >= expiresAt` as expired and deletes that entry. It then requires both `entry.userId === userId` **and** `entry.key === key`. Checking only one is insufficient: user matching binds the session to its initiator, while key matching prevents pairing a valid session ID with another object.
- Unknown, expired, evicted, cross-user, and mismatched-key checks all throw the same `NotFoundError("Multipart upload session not found")`.
- `remove` is an idempotent `Map.delete(uploadId)`. It is called only after successful S3 completion or abortion.
- Expiry removes only authorization metadata. It must not trigger an S3 abort on a refused request. The existing daily Garage/S3 incomplete-upload cleanup remains responsible for abandoned bucket state.

The service is an authorization binding, not an exactly-once S3 lifecycle state machine. S3 remains authoritative for duplicate or late completion/abort errors.

### Route integration

Modify `apps/api/src/routes/upload.routes.ts`; no changes are needed in `apps/api/src/storage/s3-multipart.ts`, whose methods remain storage-only operations.

#### `POST /s3/multipart`

Retain the existing order: `requireS3`, input validation, `verifyOwnership`, upload validation, server-side `generateKey`, then `createMultipartUpload`.

Only after a successful S3 result:

```ts
multipartUploadOwnership.register({
  uploadId: result.value.uploadId,
  userId: user.id,
  key,
});
```

Return the existing `{ uploadId, key }` response unchanged. A failed creation registers nothing.

#### All four follow-up routes

After parameter/body validation and before invoking any method on `s3Multipart`, obtain `const user = c.get("user")` and run:

```ts
multipartUploadOwnership.assertOwned(uploadId, user.id, key);
```

For completion, `key` is `body.key`; for the other endpoints it is the validated query key. The S3 call must use that same validated key.

- `signPart` and `listParts` leave the binding intact.
- `completeMultipartUpload` and `abortMultipartUpload` call `multipartUploadOwnership.remove(uploadId)` only after `result.ok` is true, before returning `{ ok: true }`.
- If S3 completion or abortion fails, throw the existing error and retain the binding so the initiating user can retry until expiry.

Add `ERROR_404` from `apps/api/src/lib/openapi-errors.ts` to the four follow-up route response declarations. Request schemas, response bodies, and `apps/web/src/lib/uploads.ts` remain unchanged because every endpoint already supplies both values required by the binding.

`POST /complete` and `completeUploadFlow` are separate metadata-recording behavior and are not changed.

### Status codes, non-leak behavior, and administrators

| Condition | Response |
|---|---|
| No authenticated session | Existing `401 UNAUTHORIZED` from `requireAuth`; no ownership lookup or S3 call |
| Invalid parameters, missing key, invalid part number, or empty completion parts | Existing `400 VALIDATION_ERROR`; no S3 call |
| Unknown, expired, evicted, already-completed, or already-aborted `uploadId` | `404 NOT_FOUND` |
| Valid `uploadId` initiated by another authenticated user | The same `404 NOT_FOUND` |
| Correct `uploadId` and user but incorrect key | The same `404 NOT_FOUND` |
| Caller lacks target-resource permission during initiation | Existing `verifyOwnership` behavior, normally `403 FORBIDDEN`; no multipart creation |
| Referenced initiation content does not exist | Existing `404 NOT_FOUND`; no multipart creation |

Use a uniform `404` for every follow-up ownership failure rather than returning `403` for a cross-user session. Returning `403` would confirm that an intercepted `uploadId` exists, while `404` for an unknown ID would not. The shared error body must not reveal which comparison failed:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Multipart upload session not found"
  }
}
```

There is **no admin or creator-manager override on follow-up operations**:

- At initiation, existing role behavior remains intact. `verifyOwnership` delegates content/creator checks to `requireCreatorPermission`, whose `admin` role short-circuits creator membership checks. `playout-media` remains admin-only; its current non-admin `UnauthorizedError` behavior is unchanged.
- After initiation, the exact initiating `userId` is authoritative. A different administrator or creator manager receives `404`, even with the correct key. This prevents role elevation from turning an intercepted session into a cross-user completion/abort capability.
- There is no administrative abort endpoint in this item. Abandoned uploads remain covered by the existing scheduled incomplete-upload cleanup.

### Restart and horizontal-scaling behavior

The store is deliberately process-local, like the current storage singletons:

- An API restart loses bindings. Legitimate follow-ups then return `404`; they never fall back to an S3-only or key-only authorization path.
- With multiple API instances, only the instance that initiated the upload knows the binding. Requests routed elsewhere return `404`. Sticky routing could reduce disruption but is not a security solution.
- Existing scheduled S3 cleanup eventually removes orphaned uploads left by restart, expiry, or eviction.

This availability tradeoff is acceptable for the current single-instance/pre-scaling deployment. Before horizontal scaling, replace the singleton with a shared PostgreSQL implementation behind the same `register`/`assertOwned`/`remove` boundary; do not add that infrastructure now.

### Unit test plan

Update `apps/api/tests/routes/upload.routes.test.ts` and add `apps/api/tests/services/multipart-upload-ownership.test.ts`.

In the route suite, add a `createMultipartSession()` helper that performs the real initiation request as `user_test123` and returns the response’s `{ uploadId, key }`. Configure `mockCreateMultipartUpload` with an implementation that echoes its input key:

```ts
mockCreateMultipartUpload.mockImplementation(async (key: string) =>
  ok({ uploadId: "upload-id-123", key }),
);
```

Every authorized follow-up test must first create its session; tests must not seed ownership by calling S3 follow-up mocks directly. Define a four-operation request matrix for sign-part, list-parts, complete, and abort so refusal assertions cannot accidentally omit an endpoint.

#### A1 — authorized operations and pre-S3 authorization

1. **Authorized sign-part:** create a session, request part 1 with its returned ID/key, expect `200`, the presigned URL, and `mockSignPart(uploadId, key, 1, 3600)`.
2. **Authorized list-parts:** create a session, expect `200` with the existing listed-part response and `mockListParts(uploadId, key)`.
3. **Authorized complete:** create a session, expect `200`, and assert `mockCompleteMultipartUpload(uploadId, key, parts)`.
4. **Authorized abort:** create a session, expect `200`, and assert `mockAbortMultipartUpload(uploadId, key)`.
5. **Cross-user matrix:** create as `user_test123`, then switch to `makeMockUser({ id: "user_other" })` while retaining the valid ID/key. For each of the four operations, expect the uniform `404` body and assert that **none** of `mockSignPart`, `mockListParts`, `mockCompleteMultipartUpload`, or `mockAbortMultipartUpload` was called.
6. Repeat the cross-user case with `ctx.auth.roles = ["admin"]` to pin the absence of an admin override.
7. **Mismatched-key matrix:** retain the initiating user and valid `uploadId`, but alter the key independently for every operation. Expect `404` and zero follow-up S3 calls.
8. **Unknown-ID matrix:** use an unregistered `uploadId` for every operation. Expect `404` and zero S3 calls.
9. Retain the existing unauthenticated and malformed-input tests, adding zero-S3 assertions to those refusal paths.

#### A2 — lifecycle, expiry, and bounded storage

In `multipart-upload-ownership.test.ts`, use a mutable injected clock and small configured limits:

1. Exact user/key binding is accepted immediately after registration.
2. Wrong user and wrong key each throw the same `NotFoundError`.
3. At exactly `expiresAt`, the entry is refused and removed; a later lookup remains unknown.
4. Sign/list-style successful assertions do not extend the fixed expiry.
5. With `maxEntries: 2`, registering a third live entry evicts the oldest; the two newest remain valid.
6. Expired entries are pruned before live entries are evicted at capacity.
7. `remove` deletes the binding and is idempotent.

In the route suite:

1. **Post-complete cleanup:** after authorized completion, retry completion and attempt sign/list/abort with the same ID/key. Every attempt returns `404`; the completion S3 mock remains at one call and no other follow-up S3 call occurs.
2. **Post-abort cleanup:** after authorized abortion, retry abortion and attempt sign/list/complete. Every attempt returns `404` with no additional S3 calls.
3. **Expired-ID route matrix:** create with fake time, advance beyond 24 hours, and exercise all four operations. Expect `404` and zero follow-up S3 calls.
4. **Failed complete retains ownership:** make S3 completion fail once, expect the existing S3 error response, then retry successfully. Only the successful retry consumes the binding.
5. **Failed abort retains ownership:** make S3 abortion fail once, then prove the initiating user can retry successfully.
6. **Failed initiation registers nothing:** make creation return an error, then use the would-be ID on follow-ups; expect `404` and zero follow-up S3 calls.

Every refusal test asserts both the intended status/error body and zero relevant S3 calls; a status-only assertion is insufficient for A3.

### Real-storage integration proof and verification

Add `apps/api/tests/integration/upload-multipart-ownership.test.ts`, following the real-PostgreSQL/Garage pattern in `tusd-hook-authorization.test.ts` and replacing only Better Auth session lookup to select callers:

1. Seed an owner, a non-member, a creator membership, and a content row.
2. As the owner, create a real multipart upload; authorized list-parts returns `200`, and Garage reports the initiated upload.
3. As the non-member, present the valid ID/key to all four follow-up routes and expect `404`.
4. As the owner, list parts again to prove the refused requests did not complete or abort the real upload.
5. Abort as the owner, expect `200`, then verify subsequent list-parts returns `404` and Garage no longer reports that incomplete upload. Abort any leftover test upload during cleanup.

Run `bun run --filter @snc/api test:unit`, `bun run --filter @snc/api test:integration`, and the repository’s normal platform checks. Together, the hermetic route matrix proves every A1/A3 refusal with zero S3 invocation, the service tests prove A2’s bounds and lifecycle, and the integration test proves that refused requests leave real Garage multipart state untouched.
