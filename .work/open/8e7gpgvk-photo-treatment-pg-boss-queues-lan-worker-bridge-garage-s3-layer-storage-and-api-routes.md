---
id: "8e7gpgvk-photo-treatment-pg-boss-queues-lan-worker-bridge-garage-s3-layer-storage-and-api-routes"
title: "Photo-treatment pg-boss queues, LAN worker bridge, Garage S3 layer storage, and API routes"
created: "2026-12-16T23:00:26Z"
updated: "2026-12-16T23:00:49Z"
workflow: "dev"
tags: ["design-review","security","integration"]
surfaces: ["api","schema","press"]
stage: "designing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press"]
depends_on: ["y9tdqbqt-shared-w3c-dtcg-2025-10-band-palette-and-snc-look-recipe-v1-contract","wxttb1q4-modular-hardened-photo-treatment-worker-package-with-stage-1-and-stage-2-bake-offs"]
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
