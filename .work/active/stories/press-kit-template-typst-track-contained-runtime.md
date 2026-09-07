---
id: press-kit-template-typst-track-contained-runtime
kind: story
stage: implementing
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

- [ ] Both immutable reference branches verified: local full config ID equals
  inspect.Id without requiring RepoDigests; repository digest matches RepoDigests
  and resolves to inspect.Id. container.Image equals captured ID in both cases.
  Mutable tags fail; local build/integration proof needs no registry push.
- [ ] Local daemon/staging permission verified; private host parents stay 0700,
  mounted input root/subdirectories are 0555 and files 0444. UID 65532 reads
  through the mount but cannot write. Allowlisted build context contains no
  project secrets. No runtime pull/install or unauthorized publication.
- [ ] Same production boundary proves aggregate cgroup memory, swap-off, CPU-rate
  quota, pids/thread bounds, no network/host files, readonly input/root, nonroot,
  no-new-privileges/cap-drop and bounded writable tmpfs. cpuMs remains null.
- [ ] Trusted sustained CPU/multi-process allocation/fork/setsid/TERM-resistant/
  filesystem/network/output-flood probes exercise enforcement, not mocked flags.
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

Design only. No code, dependency/image build, container, test execution or commit
was performed by this design pass. Advance directly to done only after real
verification; the parent feature owns integrated review.
