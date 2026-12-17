---
id: "8e7gpgvk-photo-treatment-pg-boss-queues-lan-worker-bridge-garage-s3-layer-storage-and-api-routes"
title: "Photo-treatment pg-boss queues, LAN worker bridge, Garage S3 layer storage, and API routes"
created: "2026-12-16T23:00:26Z"
updated: "2026-12-17T12:06:01Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","schema","press"]
stage: "implementing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press"]
depends_on: ["y9tdqbqt-shared-w3c-dtcg-2025-10-band-palette-and-snc-look-recipe-v1-contract","wxttb1q4-modular-hardened-photo-treatment-worker-package-with-stage-1-and-stage-2-bake-offs","j9v6pjq7-resolve-child-3-photo-treatment-design-review-round-limit-hold-on-unread-body-409@done"]
---
## Intent

Integrate the Wave 1 photo-treatment contracts (`packages/shared/src/photo-treatment.ts`) and hardened Python worker (`workers/photo-treatment/`) into `apps/api`: settle the authenticated cross-host LAN LXC bridge, register split-stage `pg-boss` queues (`photo/segment`, `photo/treat`), persist palettes/jobs/segmentations/masks/manifests in PostgreSQL via generated Drizzle migrations, store tenant-isolated composable assets in Garage S3 with anti-clobber and attachment-only SVG guarantees, and expose Hono API routes (including opt-in subject-candidate and prompted-segmentation hooks for Wave 2 UI). Claims parent epic Acceptance **A4**.

## Boundaries

- Owns `apps/api/` (Drizzle schema & generated migrations, `pg-boss` queues/workers, LAN LXC worker bridge client & worker-side HTTP/LAN daemon shim if co-located under `workers/photo-treatment/`, Garage S3 key/storage/attachment-SVG handlers, Hono routes, unit + real-service integration tests) and additive shared API DTO/types in `packages/shared/` only if required by route contracts (without breaking Child 1's `BandPalette` / `snc.look-recipe/v1` parity fixtures).
- Does NOT build creator web UI (owned by Child 4) and does NOT provision production LXC hardware (owned by the companion operator task).
- Untrusted image decoding, ONNX inference, and native CLI subprocesses on the LXC worker MUST NEVER receive PostgreSQL credentials or root Garage S3 credentials; the API owns DB state, tenant authorization, `detectImage` pre-validation, and scoped object transfer.
- Outputs are staged creator press assets ONLY and are NEVER auto-published or automatically wired into a live creator press kit.

## Acceptance

- **A1 — Cross-host LAN LXC bridge, auth, transfer, heartbeat & idempotency:** Settles in `## Design` and implements the authenticated API-to-LXC bridge consuming Child 2's staged `snc.photo-job/v1` `job.json`/`report.json` + framed `supervisor.py` ABI, including mutual authentication over the private LAN, credential-free byte transfer (scoped single-object presigned URLs or API-proxied multipart staging), `pg-boss` `expireInSeconds`/`heartbeatSeconds` aligned above the worker's `lock_timeout_s + WALL_SECONDS`, and idempotent retry safety if the API restarts mid-job.
- **A2 — Split-stage `pg-boss` queues & Drizzle schema:** Registers `photo/segment` and `photo/treat` in `apps/api/src/jobs/queue-names.ts` (`localConcurrency: 1`), and adds Drizzle schema + `drizzle-kit` migration for creator band palettes (`BandPaletteSchema`), photo-treatment jobs, cached Stage-1 segmentations deduplicated by `(source_sha256, model_profile)`, editable mask overrides, and generated treatment asset manifests (`snc.look-recipe/v1`).
- **A3 — Tenant-isolated Garage S3 storage, anti-clobber & attachment-only SVG delivery:** Persists internal masks under `photo-cache/masks/{ab}/{source_sha256}/{model_profile}/...`, human-edited mask overrides under `creators/{creatorId}/press/masks/{assetId}.png`, composable raster layers & manifests under `creators/{creatorId}/press/treatments/{jobId}/...` (satisfying `isOwnedPressKey`), and downloadable SVGs under `creators/{creatorId}/press/vectors/{jobId}/...` served strictly with `Content-Disposition: attachment` and sandboxed security headers (never inline on public web pages, never auto-published into live press kits).
- **A4 — Authenticated creator/editor API routes & subject-picker hooks:** Adds Hono v4 routes (`validator` + `describeRoute` + `detectImage` pre-validation) for creator band-palette CRUD, `photo/segment` and `photo/treat` job dispatch, job status & manifest retrieval, opt-in `detect-candidates` / `segment-from-prompts` / `mask_override` endpoints feeding Wave 2 Studio UI, and attachment-only SVG / composable layer downloads — enforcing `owner`/`editor` authorization and strict cross-tenant isolation (401/403/404 coverage).
- **A5 — Unit, migration & real-service integration proofs:** Ships Vitest unit tests (happy-path, auth-failure, cross-tenant isolation, idempotency, SVG attachment headers, anti-clobber), passes `validate-migrations.sh`, and passes real-service `@snc/api` PostgreSQL + Garage S3 integration tests using a local deterministic stub bridge server (no live ONNX weights required in CI).

## Design

### 1. Cross-Host LAN LXC Bridge, Mutual Auth, Contention & Idempotency (A1)

#### 1.1 Evaluated Alternatives for API ↔ LXC Byte Transfer
- **Option A — Scoped single-object S3 presigned URLs:** Requires exposing Garage S3 directly to the LXC VLAN and breaks `STORAGE_TYPE="local"` parity in dev/unit tests; still requires the API to re-read and validate outputs afterward.
- **Option B (Chosen) — API-proxied authenticated HTTP bridge over private LAN (`workers/photo-treatment/snc_photo_treatment/bridge.py` ↔ `apps/api/src/services/photo-treatment-bridge.ts`):**
  - The LXC worker host holds **zero PostgreSQL credentials, zero Garage S3 credentials, and needs zero S3/DB network access** — only inbound requests from the API host over the private LAN.
  - Works identically across `STORAGE_TYPE="s3"` (Garage) and `STORAGE_TYPE="local"`.
  - The API validates every returned artifact's cryptographic authenticity, SHA-256, size bound, SVG safety, and image magic (`detectImage`) BEFORE writing anything into Garage S3 or PostgreSQL.

#### 1.2 Mutual Authentication, Env Contract & Transport Confidentiality (Closing F1)
- **Complete API env contract (`apps/api/src/config.ts`, exported via `ENV_SCHEMA` + `parseConfig`):**
  - `PHOTO_WORKER_URL: z.string().url().optional()` — strictly env-configured (never caller-supplied; outbound `fetch` enforces `redirect: "error"` and permits only `http:` / `https:`).
  - `PHOTO_WORKER_SECRET: z.string().min(32).optional()` — **fail-closed in every environment:** `ENV_SCHEMA.superRefine` rejects `PHOTO_WORKER_URL` without `PHOTO_WORKER_SECRET` (`>= 32` chars). When `PHOTO_WORKER_URL` is absent, dispatch routes return `503 PHOTO_TREATMENT_NOT_CONFIGURED` (API boot stays unaffected).
  - `PHOTO_WORKER_ALLOW_INSECURE_HTTP: booleanFlag(default="false")` — in production (`NODE_ENV === "production"`), `ENV_SCHEMA.superRefine` **requires `https:`** unless `PHOTO_WORKER_ALLOW_INSECURE_HTTP=true` is explicitly opted in for Layer-3 encrypted WireGuard/Tailscale private LANs. `http://127.0.0.1` / `localhost` is permitted in dev/test.
  - `PHOTO_WORKER_WALL_SECONDS: z.coerce.number().int().min(10).max(600).default(120)`
  - `PHOTO_WORKER_LOCK_TIMEOUT_S: z.coerce.number().int().min(0).max(300).default(30)` (matching Child 2's `supervisor.py` / `README.md` env var name; `superRefine` enforces `PHOTO_WORKER_LOCK_TIMEOUT_S < PHOTO_WORKER_WALL_SECONDS`).
  - `bridge.py` enforces identical env validation (`10 <= PHOTO_WORKER_WALL_SECONDS <= 600`, `0 <= PHOTO_WORKER_LOCK_TIMEOUT_S <= 300`, `lock < wall`) on startup.
- **Bidirectional per-request HMAC-SHA256 (headers verified BEFORE taking the slot or reading body bytes):**
  - **API → LXC request headers:**
    - `x-photo-worker-timestamp`: Unix epoch seconds (`±300 s` replay window enforced by `bridge.py`).
    - `x-photo-worker-nonce`: 128-bit random lowercase hex (`32` hex chars; `bridge.py` keeps an in-memory bounded TTL replay cache for `600 s` guarded by a dedicated `threading.Lock` (`_NONCE_LOCK`) so check+insert is atomic under a threaded server, rejecting reused nonces with `401`; restart clears the in-memory cache leaving at most the `±300 s` timestamp window, acceptable on the private LAN).
    - `x-photo-worker-content-sha256`: 64-char lowercase hex SHA-256 of the raw request body (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` for empty `GET`).
    - `x-photo-worker-signature`: `HMAC-SHA256(secret, "req|v1|{METHOD}|{PATH}|{timestamp}|{nonce}|{content_sha256}")` verified in constant time (`hmac.compare_digest`).
  - **LXC → API response headers:**
    - `x-photo-worker-response-signature`: `HMAC-SHA256(secret, "res|v1|{HTTP_STATUS}|{timestamp}|{nonce}|{sha256_hex(raw_response_body)}")` binding the exact request `timestamp` and `nonce` to the response bytes; verified by `photo-treatment-bridge.ts` in constant time (`crypto.timingSafeEqual`) BEFORE parsing `report.json` or storing any artifact. Missing or invalid response signature fails closed with `BRIDGE_AUTH_FAILED`.
  - **Pino secret redaction (`apps/api/src/logging/logger.ts`):** Add `'req.headers["x-photo-worker-signature"]'`, `'req.headers["x-photo-worker-response-signature"]'`, and `'req.headers["x-photo-worker-secret"]'` to `redact.paths`.

#### 1.3 Bridge Admission Order, Staging Layout & Framed Response Protocol (Closing F2, F3 & F5)
- **Authenticate-first, single-slot bridge admission (eliminating unauthenticated slot-DoS, concurrent staging OOM, and `_ACTIVE_CHILD` races):**
  1. On `POST /v1/jobs`, `bridge.py` FIRST validates `Content-Length <= MAX_BRIDGE_REQUEST_BYTES` (`64 MiB`), header formats (`timestamp`, `nonce`, `content_sha256`), replay window (`±300 s`), replay cache, and `x-photo-worker-signature` — **before acquiring `_BRIDGE_SLOT` or reading any body bytes** (unauthenticated or replayed requests immediately get `401`).
  2. Next, `bridge.py` atomically records `nonce` under `_NONCE_LOCK` and attempts `_BRIDGE_SLOT.acquire(blocking=False)`. If busy, it immediately returns signed `409 Conflict` (`Retry-After: 5`, JSON `{ code: "WORKER_MUTEX_BUSY" }`) **without staging the body** (and because Node/undici `fetch` can raise `EPIPE`/`ECONNRESET` if the server closes a `<= 32 MiB` upload unread, the API also executes a fast non-cached `/v1/health` precheck before uploading and treats `EPIPE`/`ECONNRESET` during `POST` as ambiguous -> re-probe `/v1/health` as specified in §1.4).
  3. Inside `_BRIDGE_SLOT`, `bridge.py` sets a strict socket body-read deadline (`BODY_READ_TIMEOUT_S = 30.0 s`), stream-reads up to `Content-Length` while computing incremental SHA-256, and verifies `actual_sha256 == x-photo-worker-content-sha256` before staging or invoking `supervisor.run_attempt(...)` (mismatch → signed `401`, read timeout → signed `408`, releasing `_BRIDGE_SLOT` and cleaning up temp dirs in `finally`).
  - On `GET /v1/health` (HMAC-authenticated), `bridge.py` returns signed `{ status: "ok", worker_version, strict_native_engines, busy, max_wall_seconds, lock_timeout_s }`.
- **Exact `bridge.py` staging contract (matching Child 2's `worker.py` verbatim):**
  - `POST /v1/jobs` (`multipart/form-data`, max total `64 MiB`):
    - `job` (`application/json`, `snc.photo-job/v1`, max `256 KiB`) → staged at `<work_dir>/job.json`.
    - `source` (`application/octet-stream`, max `32 MiB`, extension allowlist `.png|.jpg|.jpeg|.webp|.tif|.tiff`) → staged at `<work_dir>/input/source.<ext>` matching `job.source_rel_path = "source.<ext>"`.
    - Optional `mask_override` (`image/png`, max `16 MiB`) → staged at `<work_dir>/input/mask-override.png` matching `job.mask_override_rel_path = "mask-override.png"`.
    - Optional `mask:<safe_name>` (`image/png`, max `16 MiB` each, `safe_name` matching `^[A-Za-z0-9_-]{1,64}$`, max `8` parts) → staged at `<work_dir>/input/masks/<safe_name>.png` matching `job.masks_rel_dir = "masks"` (e.g. `mask:active-mask` → `input/masks/active-mask.png`, `mask:raw-u2net` → `input/masks/raw-u2net.png`, matching `worker.py:129,316`).
  - Temporary `<work_dir>` and `<output_dir>` are always deleted in a `finally` block.
- **Framed binary response bundle (`application/octet-stream`, signed with `x-photo-worker-response-signature`):**
  ```text
  [4-byte BE uint32 report_len][report.json UTF-8 bytes]
  [4-byte BE uint32 artifact_count]
  repeated artifact_count times:
    [4-byte BE uint32 rel_path_len][rel_path UTF-8 bytes]
    [8-byte BE uint64 payload_len][raw artifact bytes]
  ```
  - **Bounded parser (`photo-treatment-bridge.ts`):** Rejects responses exceeding `MAX_BRIDGE_RESPONSE_BYTES = 64 MiB`, `MAX_REPORT_BYTES = 256 KiB`, or `MAX_BRIDGE_ARTIFACTS = 32` (`BRIDGE_RESPONSE_OVERSIZE`, permanent failure); rejects any `rel_path` containing `..`, `\`, or leading `/`; verifies every artifact's computed SHA-256 matches `report.artifacts[i].sha256` (`BRIDGE_HASH_MISMATCH`, permanent failure); validates every PNG artifact via `detectImage` and every SVG artifact via the API SVG sanitizer before persisting to Garage S3.

#### 1.4 `pg-boss` Timing, Non-Blocking Gate, Exhaustive Error Table & Stuck-Row Recovery (Closing F2, F3 & F4)
- **Derived queue timing, `updateQueue` & `/v1/health` verification:**
  - In Child 2, `supervisor.py`'s `wall_seconds` ALREADY covers `--wait-lock` inside the child (`PHOTO_WORKER_WALL_SECONDS`). The API derives:
    - `bridgeFetchTimeoutMs = (config.PHOTO_WORKER_WALL_SECONDS + 30) * 1000`
    - `expireInSeconds = Math.max(300, config.PHOTO_WORKER_WALL_SECONDS + 90)` (leaves `>= 60 s` above `bridgeFetchTimeoutMs` for Garage S3 + DB persistence, because handlers NEVER wait on the in-process gate!).
  - Queues registered in `apps/api/src/jobs/queue-names.ts` and `apps/api/src/jobs/register-workers.ts`:
    - `JOB_QUEUES.PHOTO_SEGMENT = "photo/segment"`
    - `JOB_QUEUES.PHOTO_TREAT = "photo/treat"`
    - `JOB_QUEUES.PHOTO_DEAD_LETTER = "photo/dead-letter"`
  - At boot, `register-workers.ts` creates `JOB_QUEUES.PHOTO_DEAD_LETTER` (`photo/dead-letter`) **first** (satisfying the PostgreSQL FK on `dead_letter`), then calls `boss.createQueue(...)` followed immediately by **`boss.updateQueue(...)`** on both `photo/segment` and `photo/treat` (because `createQueue` uses `ON CONFLICT DO NOTHING`), AND every `boss.send(...)` also passes explicit `{ expireInSeconds, heartbeatSeconds: 30, retryLimit: 2, retryDelay: 15, retryBackoff: true, deadLetter: JOB_QUEUES.PHOTO_DEAD_LETTER }` so env changes take effect immediately!
  - **Bounded `/v1/health` assertion & non-cached busy precheck:** Every `GET /v1/health` probe is bounded by `HEALTH_PROBE_TIMEOUT_MS = 5_000` (5 s `AbortSignal.timeout`) so it can never eat `expireInSeconds`.
    - Before dispatching `POST /v1/jobs` (and on boot when `PHOTO_WORKER_URL` is configured), `photo-treatment-bridge.ts` calls a **non-cached** `GET /v1/health` (5 s timeout):
      1. Asserts `health.max_wall_seconds <= config.PHOTO_WORKER_WALL_SECONDS` — if mismatched, fails closed with `503 PHOTO_WORKER_MISCONFIGURED` rather than risking silent expiry drift.
      2. If `health.busy === true`, immediately takes the non-counting busy reschedule path below **without uploading the `<= 32 MiB` multipart body**.
    - If a cross-process race still hits a busy bridge mid-upload and Node/undici `fetch` throws `EPIPE`/`ECONNRESET` (or `fetch failed` wrapping `EPIPE`/`ECONNRESET`/`UND_ERR_SOCKET`) before receiving a response, `photo-treatment-bridge.ts` treats the write error as ambiguous, immediately probes `GET /v1/health` (5 s timeout), and if `health.busy === true`, classifies it as busy (non-counting reschedule) rather than burning `retryLimit = 2` as `BRIDGE_NETWORK_ERROR`.
- **Non-blocking admission gate & non-counting busy reschedule:**
  1. **`photoWorkerGate.tryAcquire()` (strictly non-blocking):** Both `handlePhotoSegment` and `handlePhotoTreat` check `photoWorkerGate.tryAcquire()` without waiting. If another local handler already holds the slot, the handler immediately takes the non-counting reschedule path below — **zero wait time inside `expireInSeconds`**!
  2. **Non-counting reschedule on local busy gate, `/v1/health` `busy: true` (precheck or post-`EPIPE` fallback), HTTP `409`, OR framed `report.failure.code === "WORKER_MUTEX_BUSY"`:** Enqueues a fresh delayed job on the same queue (`startAfter: 15`, carrying `{ photoJobId, creatorId, chainTreatJobId?, busyReschedules: prev + 1 }`, capped at `maxBusyReschedules = Math.max(20, Math.ceil((config.PHOTO_WORKER_WALL_SECONDS * 3) / 15))` — scaling cleanly with `PHOTO_WORKER_WALL_SECONDS` up to `600 s` before failing permanently with `WORKER_MUTEX_BUSY`) and updates `photo_treatment_jobs.bossJobId` to the new `pg-boss` job ID. **If the reschedule `boss.send(...)` throws or returns `null`, the handler throws** so `pg-boss` retries the original job (or dead-letters it on exhaustion) instead of stranding the DB row in `queued`!
- **Exhaustive error classification (default is PERMANENT so deterministic OOM/timeout never loops 3×120 s):**
  - **Reschedule (non-counting):** local `photoWorkerGate` busy, `/v1/health` `busy: true` (precheck or post-`EPIPE`/`ECONNRESET` re-probe), HTTP `409`, or framed `report.failure.code === "WORKER_MUTEX_BUSY"`.
  - **Transient retryable (throws to `pg-boss` up to `retryLimit = 2`):** `BRIDGE_NETWORK_ERROR` (TCP reset / ECONNREFUSED / fetch timeout before response), `HTTP_408`, `HTTP_502`, `HTTP_503`, `HTTP_504`.
  - **Permanent failure (marks DB row `failed` + any chained `treat` job `failed` via `WHERE id = $1 AND status IN ('queued','running')`, returns normally without retry):** `SCHEMA_VALIDATION_FAILED`, `HARD_EXCLUDED_PROVIDER`, `INPUT_INVALID`, `IMAGE_SYMLINK_REJECTED`, `IMAGE_TOO_LARGE`, `IMAGE_ANIMATED_REJECTED`, `IMAGE_DECODE_FAILED`, `IMAGE_COLOR_PROFILE_FAILED`, `IMAGE_PATH_TRAVERSAL`, `MASK_MISSING`, `MASK_NEAR_EMPTY`, `PROFILE_MODEL_UNAVAILABLE`, `MODEL_HASH_MISMATCH`, `SEGMENTATION_SUBPROCESS_FAILED`, `ENGINE_BINARY_MISSING`, `ENGINE_FAILED`, `ENGINE_TIMEOUT`, `INVALID_HEX_COLOR`, `SVG_DOT_LIMIT_EXCEEDED`, `SVG_BYTE_LIMIT_EXCEEDED`, `SVG_UNSAFE_CONTENT`, `WORKER_OOM`, `WORKER_TIMEOUT`, `WORKER_LIMIT_EXCEEDED`, `WORKER_PROTOCOL_INVALID`, `WORKER_FAILED`, `BRIDGE_AUTH_FAILED`, `BRIDGE_RESPONSE_OVERSIZE`, `BRIDGE_HASH_MISMATCH`, `PHOTO_WORKER_MISCONFIGURED`, and **any unrecognized error code (fail-closed default = permanent)**.
- **Stuck-row recovery, dual-write safety, terminal guards & `AbortSignal`:**
  - **Queue payload:** Every `photo/segment` and `photo/treat` `pg-boss` payload carries `{ photoJobId, creatorId, chainTreatJobId?, busyReschedules }` so `photo/dead-letter` always receives the exact DB row IDs.
  - **`photo/dead-letter` handler:** Transitions `photoJobId` (and `chainTreatJobId`, if present) to `status = "failed"`, `errorCode = "JOB_EXPIRED_OR_EXHAUSTED"`, `completedAt = now()` strictly via `WHERE id = $1 AND status IN ('queued', 'running')` (preserving already-`completed`/`failed` terminal states).
  - **Dual-write safety (`POST /segment`, `POST /jobs`, AND `handlePhotoSegment` chaining `photo/treat`):** Insert/prepare DB row(s) in `queued`, call `boss.send(...)`; if `boss.send` throws or returns `null`, immediately transition the affected row(s) to `status = "failed"`, `errorCode = "ENQUEUE_FAILED"` and propagate `503` (zero orphan `queued` rows).
  - **`AbortController` wiring:** Each handler creates a per-attempt `AbortController` bounded by `bridgeFetchTimeoutMs`, passes `signal` into `fetch(...)`, and checks `signal.aborted` before committing S3 uploads and terminal DB writes.

---

### 2. Drizzle PostgreSQL Schema (`apps/api/src/db/schema/photo-treatment.schema.ts`, A2)

One domain file following `briefs/schema.md`, generating one clean migration via `bun run --filter @snc/api db:generate` (never hand-written SQL):

1. **`creatorBandPalettes` (`creator_band_palettes`):**
   - `id` (`text` PK, UUID), `creatorId` (`text` FK -> `creator_profiles.id` cascade), `slug` (`text`, `AsciiSlugSchema`), `label` (`text`), `palette` (`jsonb.$type<BandPalette>()`), `isDefault` (`boolean`, default `false`), `createdAt`, `updatedAt` (`timestamp` tz precision 3).
   - Indexes: `uniqueIndex("creator_band_palettes_creator_slug_idx").on(creatorId, slug)`, partial `uniqueIndex("creator_band_palettes_creator_default_idx").on(creatorId).where(sql`is_default = true`)`, `index("creator_band_palettes_creator_idx").on(creatorId)`.
2. **`photoSegmentations` (`photo_segmentations` — strictly canonical, palette-independent shared cache, Closing F7):**
   - `id` (`text` PK), `sourceSha256` (`text` FK -> `content_blobs.sha256` cascade), `modelProfile` (`text.$type<ModelProfile>()`), `segmentationProvider` (`text.$type<SegmentationProvider>()`), `requestedCutProfile` (`text.$type<CutProfile>()`), `resolvedCutProfile` (`text.$type<CutProfile>()`), `maskSource` (`text`), `activeMaskKey` (`text`), `rawMaskKeys` (`jsonb.$type<Record<string, string>>()`, default `{}`), `telemetry` (`jsonb.$type<Record<string, unknown>>()`), `createdAt`, `updatedAt`.
   - Unique index on `(sourceSha256, modelProfile, segmentationProvider, requestedCutProfile)`.
   - **Cross-tenant cache isolation invariant (F7):**
     - Shared-cache `photo/segment` jobs ALWAYS run with API-owned fixed canonical inputs (`alpha_thresh = 56`, `max_px = 1800`, canonical neutral white `#FFFFFF` paper composite palette) so no tenant's custom palette or dials can alter shared masks.
     - Prompted (`prompts != null`), override (`maskOverrideId != null`), and `detectCandidates = true` runs **NEVER write to `photo_segmentations`**:
       - Prompted runs (`prompts != null`) conditionally upsert `active-mask.png` strictly to the calling creator's tenant-scoped **`photo_mask_overrides`** (`creators/{creatorId}/press/masks/{assetId}.png`, `origin: "prompts"`, `prompts`) ONLY IF no newer manual upload or override exists (`WHERE photo_mask_overrides.updated_at <= $jobCreatedAt` — preventing an in-flight prompted job from clobbering a later human `PUT /mask` upload!).
       - `detectCandidates = true` runs persist `candidates` strictly on the calling creator's **`photo_treatment_jobs`** row (`candidates` jsonb column).
3. **`photoMaskOverrides` (`photo_mask_overrides`):**
   - `id` (`text` PK), `creatorId` (`text` FK -> `creator_profiles.id` cascade), `assetId` (`text` FK -> `content_assets.id` cascade), `sourceSha256` (`text` FK -> `content_blobs.sha256` cascade), `maskKey` (`text`), `maskSha256` (`text`), `origin` (`text.$type<"upload" | "prompts">()`), `prompts` (`jsonb.$type<PhotoSubjectPrompts | null>()`), `updatedByUserId` (`text` FK -> `users.id` set null), `createdAt`, `updatedAt`.
   - Indexes: `uniqueIndex("photo_mask_overrides_creator_asset_idx").on(creatorId, assetId)`, `index("photo_mask_overrides_creator_idx").on(creatorId)`.
4. **`photoTreatmentJobs` (`photo_treatment_jobs`):**
   - `id` (`text` PK, UUID), `creatorId` (`text` FK -> `creator_profiles.id` cascade), `assetId` (`text` FK -> `content_assets.id` cascade), `sourceSha256` (`text` FK -> `content_blobs.sha256` cascade), `paletteId` (`text` FK -> `creator_band_palettes.id` set null), `segmentationId` (`text` FK -> `photo_segmentations.id` set null), `maskOverrideId` (`text` FK -> `photo_mask_overrides.id` set null), `chainTreatJobId` (`text`), `op` (`text.$type<"segment" | "treat">()`), `status` (`text.$type<"queued" | "running" | "completed" | "failed">()`, default `"queued"`), `bossJobId` (`text`), `requestPayload` (`jsonb.$type<Record<string, unknown>>()`), `resolvedCutProfile` (`text.$type<CutProfile>()`), `resolvedMaskSource` (`text`), `resolvedMediumEngine` (`text`), `candidates` (`jsonb.$type<PhotoSubjectCandidate[] | null>()`), `artifacts` (`jsonb.$type<PhotoTreatmentStoredArtifact[]>()`, default `[]`), `manifestKey` (`text`), `errorCode` (`text`), `errorMessage` (`text`), `createdByUserId` (`text` FK -> `users.id` set null), `createdAt`, `updatedAt`, `completedAt`.
   - Indexes: `index("photo_treatment_jobs_creator_created_idx").on(creatorId, createdAt)`, `index("photo_treatment_jobs_creator_asset_idx").on(creatorId, assetId)`, `index("photo_treatment_jobs_creator_status_idx").on(creatorId, status)`.

---

### 3. Garage S3 Key Mapping, Manifest Composition & Global SVG Boundary (A3 — Closing F5 & F6)

#### 3.1 Exact Worker-Artifact Kind → Garage S3 Key Mapping (F5)
Directly mapped to Child 2's actual `worker.py` & `compose.py` outputs (separate `silhouette_halo` and `paper_box` layer emissions remain CLI/future helpers; `compose.py` currently composites the matte/halo into `subject-cutout.png`):

| Job Op | Worker Artifact `kind` | Worker File | Garage S3 Destination Key / Handling |
|---|---|---|---|
| `segment` (shared cache) | `active_mask` | `active-mask.png` | `photo-cache/masks/{ab}/{sha}/{modelProfile}/{provider}/{requestedCutProfile}/active-mask.png` |
| `segment` (shared cache) | `raw_mask` | `raw-<model>.png` | `photo-cache/masks/{ab}/{sha}/{modelProfile}/{provider}/{requestedCutProfile}/raw-<model>.png` |
| `segment` (shared cache) | `telemetry` | `telemetry.json` | Persisted in `photo_segmentations.telemetry` (not public S3) |
| `segment` (shared cache) | `subject_cutout` | `subject-cutout.png` | Discarded (preview cutouts belong to tenant-scoped `treat` jobs, never shared cache) |
| `segment` (prompted) | `active_mask` | `active-mask.png` | `creators/{creatorId}/press/masks/{assetId}.png` (conditional tenant `photo_mask_overrides`, `origin="prompts"`) |
| `segment` (`detect_candidates`) | `candidates` | `candidates.json` | Persisted in `photo_treatment_jobs.candidates` (tenant-scoped) |
| `treat` | `subject_cutout` | `subject-cutout.png` | `creators/{creatorId}/press/treatments/{jobId}/subject-cutout.png` |
| `treat` | *(linked mask)* | *(active mask used)* | `creators/{creatorId}/press/treatments/{jobId}/active-mask.png` (copied from override or cached mask so job folder is self-contained) |
| `treat` | `manifest` | `subject-cutout.json` (`snc.photo-treatment-artifact/v1`) | Composed by API with canonical validated `snc.look-recipe/v1` + stored S3 keys + `trim_box` / `resolved_matte_color` / `resolved_medium_engine` into `creators/{creatorId}/press/treatments/{jobId}/manifest.json` |
| `treat` | `cutout_svg` | `*-cutpath.svg` / `*.svg` | Validated by API SVG sanitizer, then stored at `creators/{creatorId}/press/vectors/{jobId}/{safeName}.svg` |

#### 3.2 Global Attachment-Only SVG & Raster Allowlist Across ALL Press Consumers (F6)
- **Single-source-of-truth predicate (`packages/shared/src/press.ts`):**
  - Tighten `isOwnedPressKey(key, creatorId)` to allow ONLY creator press **display rasters** (`.png`, `.jpg`, `.jpeg`, `.webp`) outside `vectors/`, `masks/`, and `active-mask.png` / `raw-*.png` (rejecting `.svg`, `.json`, `vectors/`, `masks/`, and mask/manifest files everywhere):
    ```ts
    const PRESS_RASTER_EXT_RE = /\.(?:png|jpe?g|webp)$/i;
    export const isOwnedPressKey = (key: string, creatorId: string): boolean => {
      const prefix = `creators/${creatorId}/press/`;
      if (!key.startsWith(prefix)) return false;
      const rel = key.slice(prefix.length);
      if (rel.startsWith("vectors/") || rel.startsWith("masks/")) return false;
      if (rel.endsWith("/active-mask.png") || /(?:^|\/)raw-[^/]+\.png$/i.test(rel)) return false;
      return PRESS_RASTER_EXT_RE.test(rel);
    };
    ```
  - Export `isOwnedPressVectorKey(key, creatorId)` for `creators/${creatorId}/press/vectors/*.svg`.
  - Because `press.routes.ts`, `press-images.ts`, `press-template-render.ts`, `press-pdf.ts`, `content-library-migration.ts`, and `apps/web/src/lib/press-images.ts` all gate raster press images on `isOwnedPressKey`, **every press consumer automatically rejects vector SVGs, grayscale masks, and JSON manifests** (verified with unit tests per consumer!).
- **API-side SVG sanitization (defense-in-depth against untrusted LXC worker):** Before persisting any `cutout_svg` artifact into Garage S3, validate UTF-8 size `<= 2 MiB`, well-formed XML with root `<svg>`, and reject any `<script`, `<foreignObject`, `on[a-z]+\s*=`, `javascript:`, or external `href`/`xlink:href` (`http:`/`https:`/`data:`) with `SVG_UNSAFE_CONTENT`.
- **Dedicated streaming helper (never `streamFile`, which hardcodes `Content-Disposition: inline`):** `GET /jobs/:jobId/artifacts/:artifactIndex` streams via a dedicated helper in `apps/api/src/routes/photo-treatment.routes.ts` setting:
  - For `cutout_svg`: `Content-Type: image/svg+xml`, `Content-Disposition: attachment; filename="<sanitized>.svg"`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cache-Control: private, no-store`.
  - For raster/JSON artifacts: `Content-Type: image/png` or `application/json`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=300`.
- **Anti-clobber invariant:** Zero photo-treatment routes or job handlers write to `creatorPressConfigs`.
- **Orphaned S3 cleanup note:** Deleting a creator mask override deletes its S3 object; retention/garbage collection of expired `photo-cache/` objects and deleted-creator job artifacts stays decoupled as a follow-up sweep.

---

### 4. API Routes, Asset Authorization & Admission Control (`apps/api/src/routes/photo-treatment.routes.ts`, A4)

Mounted at `/api/creators` in `apps/api/src/app.ts` (thin handlers <= 400 lines, `validator` from `apps/api/src/lib/validator.ts`, `describeRoute`, `Result<T, AppError>` services in `apps/api/src/services/photo-treatment.ts` with full JSDoc):

- **Authorization & tenant isolation:**
  - Every endpoint requires `requireAuth` (`401` unauthenticated).
  - Creator resolved via `findCreatorProfile(creatorId)`.
  - Mutations require `requireCreatorPermission(user.id, profile.id, "editProfile", roles)` (`owner`/`editor` + `admin` bypass; `viewer` / non-member → `403`).
  - Reads require `checkCreatorPermission(user.id, profile.id, "viewPrivate", roles)` (`owner`/`editor`/`viewer` + `admin` bypass; non-member → `404` so private jobs/artifacts never leak existence).
  - **Source asset authorization (exact `LibraryActor` contract):** Resolve `contentAssets` joined with `contentBlobs` where `contentAssets.id = assetId AND contentAssets.deletedAt IS NULL`, then verify `await canUseAsset({ creatorId: profile.id, isAdmin: roles.includes("admin") }, blob.storageKey)` (explicitly allowing the creator's own assets plus `open` and granted library assets as treatment sources, while refusing deleted or foreign private assets with `404`).
  - Every `:paletteId` and `:jobId` query filters by `AND creator_id = profile.id` (`404` on foreign tenant).
- **Admission control:** Dispatch routes apply `rateLimiter({ windowMs: 60_000, max: 12 })` AND enforce `MAX_IN_FLIGHT_JOBS_PER_CREATOR = 3` counting root creator requests (`WHERE creator_id = $1 AND status IN ('queued', 'running') AND chain_treat_job_id IS NULL`, so a cold-photo chained `segment` + `treat` request counts as `1`, returning `429 PHOTO_TREATMENT_IN_FLIGHT_LIMIT` when exceeded).
- **Endpoints (explicitly aligning with A4):**
  1. `GET /api/creators/:creatorId/photo-treatments/palettes` — paginated creator band palettes (bounded columns).
  2. `POST /api/creators/:creatorId/photo-treatments/palettes` — creates validated `BandPalette` (atomic transaction clears previous default if `isDefault: true`).
  3. `PUT /api/creators/:creatorId/photo-treatments/palettes/:paletteId` — updates validated `BandPalette` (tenant-scoped).
  4. `DELETE /api/creators/:creatorId/photo-treatments/palettes/:paletteId` — deletes palette (tenant-scoped).
  5. `POST /api/creators/:creatorId/photo-treatments/segment` — dispatches canonical shared-cache `photo/segment` job (`202` or `503 PHOTO_TREATMENT_NOT_CONFIGURED`).
  6. `POST /api/creators/:creatorId/photo-treatments/assets/:assetId/candidates` — dispatches `photo/segment` with `detectCandidates: true` (and optional `includeInstruments: true`), persisting detected subject boxes on the tenant's job row (never touching shared `photo_segmentations`).
  7. `POST /api/creators/:creatorId/photo-treatments/assets/:assetId/prompts` — dispatches prompted `photo/segment` (`prompts: PhotoSubjectPrompts`), conditionally persisting the resulting `active-mask.png` to tenant `photo_mask_overrides` (`origin: "prompts"`), never touching shared `photo_segmentations`.
  8. `GET /api/creators/:creatorId/photo-treatments/assets/:assetId/mask` — returns active mask override metadata, latest cached segmentation metadata, and latest job-scoped `candidates`.
  9. `PUT /api/creators/:creatorId/photo-treatments/assets/:assetId/mask` — multipart `file` upload (`<= 16 MiB`), `detectImage` pre-validation requiring `image/png`, writes `creators/{creatorId}/press/masks/{assetId}.png`, upserts `photo_mask_overrides` (`origin: "upload"`).
  10. `DELETE /api/creators/:creatorId/photo-treatments/assets/:assetId/mask` — deletes mask override row & S3 object.
  11. `POST /api/creators/:creatorId/photo-treatments/jobs` — validates `LookRecipeSchema` with resolved creator palette, checks `PHOTO_WORKER_URL`, reuses cached segmentation/override or chains `photo/segment` -> `photo/treat`, returns `202`.
  12. `GET /api/creators/:creatorId/photo-treatments/jobs` — paginated creator jobs (bounded columns, optional `assetId`/`status` filter).
  13. `GET /api/creators/:creatorId/photo-treatments/jobs/:jobId` — single job status, resolved metadata, `candidates`, and artifacts (`404` on foreign tenant).
  14. `GET /api/creators/:creatorId/photo-treatments/jobs/:jobId/artifacts/:artifactIndex` — dedicated attachment-safe stream from Garage S3 (`404` on foreign tenant).

- **Additive shared DTOs (`packages/shared/src/photo-treatment-api.ts`, re-exported from `packages/shared/src/index.ts`):** Leaves Child 1's `packages/shared/src/photo-treatment.ts` and its 4 fixtures completely untouched while sharing `PhotoSubjectCandidateSchema`, `PhotoSubjectPromptsSchema`, `PhotoTreatmentArtifactSchema`, `PhotoTreatmentJobResponseSchema`, and `CreatorBandPaletteResponseSchema` across `@snc/api` and Child 4's `@snc/web`.

---

### 5. Verification Strategy (A5)

1. **Python bridge unit tests (`workers/photo-treatment/tests/test_bridge.py`, runs inside `bun run test:photo-treatment`):**
   - Verifies header-first HMAC-SHA256 auth (`401` BEFORE taking `_BRIDGE_SLOT` on bad/expired/replayed nonce or mismatched `content_sha256`), signed response verification, single-slot busy rejection (`409 WORKER_MUTEX_BUSY` without staging body), body-read timeout (`408`), multipart staging layout (`job.json`, `input/source.*`, `input/mask-override.png`, `input/masks/*.png`), framed binary bundle integrity, path-traversal refusal on `mask:<name>`, `/v1/health` bounds, and tempdir cleanup.
2. **Shared & API unit tests:**
   - `packages/shared/tests/press.test.ts`: asserts tightened `isOwnedPressKey` accepts display rasters (`creators/{id}/press/treatments/{jobId}/subject-cutout.png`, `creators/{id}/press/banner.jpg`) and rejects `vectors/*.svg`, `*.svg`, `masks/*.png`, `*/active-mask.png`, `raw-*.png`, and `manifest.json`; `isOwnedPressVectorKey` accepts only `vectors/*.svg`.
   - `apps/api/tests/services/photo-treatment-bridge.test.ts`, `photo-treatment.test.ts`, `photo-treatment.routes.test.ts`: fail-closed config (`PHOTO_WORKER_URL` without secret; `http:` rejected in production unless opt-in; `lock >= wall` rejected; `/v1/health` `max_wall_seconds` mismatch -> `503`), Pino redaction of signature headers, framed parser bounds & response-HMAC/SHA-256 tamper rejection, SVG sanitizer rejecting `<script>`/`<foreignObject>`/`onload=`/external `href`, exhaustive permanent vs. transient error classification, non-blocking gate + non-counting `/v1/health` busy precheck, live Node/undici unread-body-`409` stub test proving `EPIPE` -> `/v1/health` recovery into non-counting reschedule, framed `report.failure=WORKER_MUTEX_BUSY` reschedule (updating `bossJobId` and throwing on reschedule-send failure), derived `maxBusyReschedules`, `photo/dead-letter` created first + stuck-row recovery, terminal-state guard, dual-write `ENQUEUE_FAILED` cleanup (route + chained segment->treat), conditional prompted-override upsert (newer upload wins), per-creator in-flight cap (`429`, cold-photo pair counted once), attachment + CSP sandbox headers on SVG download, anti-clobber, and press consumer denial tests (`press-images`, `press-template-render`, `press-pdf`, `press.routes`).
3. **Migration check:** `bash apps/api/scripts/validate-migrations.sh` passes on the generated `drizzle-kit` migration + snapshot.
4. **Real-service integration tests (`apps/api/tests/photo-treatment.test.ts`, run via `bash scripts/check-api-integration.sh` against real PostgreSQL + Garage S3 + local HMAC-signing deterministic stub bridge server):**
   - Real DB CRUD + partial unique default-palette index + constraint violation + cross-tenant isolation (`vi.resetModules()` in `afterEach`).
   - Real Better Auth session role matrix: unauthenticated (`401`), viewer mutation (`403`), viewer read (`200`), foreign creator (`403` mutation, `404` private read), owner/editor (`200`/`202`), admin bypass.
   - Real `pg-boss` execution of `photo/segment`, `photo/treat`, and `photo/dead-letter` (verifying `updateQueue` timing): cold-photo chaining, shared cache hit without overwriting on prompted/candidate runs, prompted mask persistence to `photo_mask_overrides`, non-counting `409` busy reschedule, permanent failure without retry, dead-letter recovery, real Garage S3 uploads, and attachment-only SVG + sandbox header verification.
   - Real PNG mask override upload (`detectImage` rejecting spoofed non-PNG) + deletion cleanup in Garage S3.
