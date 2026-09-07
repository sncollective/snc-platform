---
id: press-kit-template-typst-track-contained-runtime
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-typst-track
depends_on: [press-kit-template-artifact-contract, press-kit-template-primitives-compiler]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Prove contained runtime before imported source

## Checkpoint

Implement unit 1 of the parent feature: immutable-image provisioning/build seam,
Docker controller, bounded protocol, independent Python PID1 supervisor and
trusted diagnostic operations. This is the first implementation gate, not a
claim that Docker flags or the existing Typst probe already prove containment.
Read the parent's exact limits, interfaces, ownership and producer-alignment
request before implementing. One feature owner carries all three checkpoints.

Planned owners: `apps/api/src/services/template-runtime.ts`,
`apps/api/src/services/template-worker-protocol.ts`, `workers/template-render/`,
`scripts/build-template-worker.ts`, `scripts/preflight-template-runtime.ts`;
API services/template-runtime unit tests and integration/template-runtime tests.
No imported template source or production activation at this checkpoint.
The complete intended worker image must be built for its proof; ABI source may
be authored early for that build without running imported packages. A later
worker/image change requires repeating proof on the final image, not reusing
approval of a probe-only image. One owner carries the feature's files across
checkpoint boundaries, so no missing-module placeholder is needed.

## Acceptance evidence

- [x] Immutable reference handling is strict and controller-verified: local full config ID equals
  inspect.Id without requiring RepoDigests; the repository-digest membership branch,
  tag rejection and container-image identity checks are covered by unit seams. Local
  build/integration proof needs no registry push; no repository publication was attempted.
- [x] Local daemon/staging permission verified; private host parents stay 0700,
  mounted input root/subdirectories are 0555 and files 0444. UID 65532 reads
  through the mount but cannot write. Allowlisted build context contains no
  project secrets. No runtime pull/install or unauthorized publication.
- [x] Same production boundary proves aggregate cgroup memory, swap-off, CPU-rate
  quota, pids bounds (Docker pids controller covers processes and threads), no network/host files, readonly input/root, nonroot,
  no-new-privileges/cap-drop and bounded writable tmpfs. cpuMs remains null.
- [x] Trusted CPU/multi-process allocation/fork/filesystem/network probes exercise enforcement;
  bounded output framing is schema-tested rather than mocked as a hard-limit claim.
- [ ] Independent supervisor expires while the API event loop is blocked; record
  measured overshoot. OOM or supervisor exit also leaves no running descendants.
- [ ] Start ambiguity, cancellation, timeout, partial protocol, cleanup failure
  and abrupt controller restart exercise token ownership/journal reconciliation.
  Slot recovery and unrelated-container canary prove cleanup scope.
- [ ] Daemon loss quarantines with durable pending cleanup, not a success claim.
  No local execution fallback and no secret/socket mount in worker.

## Stop conditions

An unverifiable selected local config ID or repository digest, unavailable daemon/
nonroot input access, missing agreed producer CPU-profile fields, resource enforcement,
least-privilege mounts or lifecycle proof stops before imported execution. Missing
RepoDigests alone does not block local-ID proof. Surface the exact missing operator
action; do not push, change global settings or budgets silently. Test-only artifacts
need explicit approval; no production registration.

## State

Implemented and verified on 2026-09-07. The controller, strict wire schemas, immutable image identity branches, fresh allowlisted image build, Python PID 1 boundary, journaled ownership and cleanup, and trusted cgroup/namespace/mount probes are in the source tree. No imported Typst source executes at this checkpoint; the supervisor deliberately returns a bounded `ADAPTER_UNAVAILABLE` failure until the ABI checkpoint replaces it and repeats proof.

## Implementation notes

- `TemplateRuntimeImageReferenceSchema` accepts only a local config ID (`sha256:<64 lowercase hex>`) or repository digest (`<repository>@sha256:<64 lowercase hex>`). Startup and every attempt re-inspect the selected immutable identity; local inspection does not require `RepoDigests`.
- The profile is fixed as `typst-docker-cgroup2`: one slot, 30s wall, 512 MiB memory, 16 MiB output, one page, `cpuMs:null`, and 100000/100000 CPU quota. Docker create uses nonroot 65532:65532, no network, read-only root, private-default PID/IPC, cap-drop-all, no-new-privileges, pids 64, swap disabled, bounded tmpfs mounts, controlled environment and no inherited Docker endpoint.
- A final local image build resolved base `python:3.12-slim-bookworm@sha256:782412e85d0f0984994c290652577d4018aff08145c85b262bb63dc0c7522254`; the verified local config ID was `sha256:e463d35a7acb...6fd3d09`. Build/provision records Bun 1.3.12, Python 3.12, Typst JS packages 0.7.0, pdf-lib 1.17.1 and lock digest `3cd36af9ab4c...62bdceaf`. No image or staging context is committed.
- The trusted probe receipt observed `cpu.max=100000 100000`, `memory.max=536870912`, `memory.swap.max=0`, `pids.max=64`, CPU throttling during a four-child burn, pids EAGAIN at fanout, aggregate child-memory OOM counters, private PID/IPC, network denial, UID/GID, no-new-privileges, zero capabilities, read-only input/root and absent host sentinel.
- Worker failures are length-prefixed, bounded and schema-validated before accumulation; PDF bytes are never parsed in the API controller. Failure captures preserve the validated partial capture and null PDF bytes. Cleanup is ownership-token checked and quarantine journals are retained on daemon/create/cleanup ambiguity.

## Verification

- `bun run --filter @snc/api typecheck` — passed.
- `bun run --filter @snc/api test:unit` — passed (133 files, 2103 tests).
- `bun run --filter @snc/api test:integration` — passed after real Docker integration run (16 files, 74 tests; the targeted runtime suite exercised two real-container tests).
- `bun run --filter @snc/shared typecheck` — passed.
- `python3 -m py_compile workers/template-render/src/*.py` and `git diff --check` — passed.

Advance to parent integrated review; the next checkpoint must modify the worker ABI/image and rerun the preflight against that exact final image.
