---
id: "vfrnqamp-tusd-hooks-authenticate-the-caller-and-authorize-before-touching-storage"
title: "tusd hooks: authenticate the caller and authorize before touching storage"
created: "2026-12-01T04:57:58Z"
updated: "2026-12-01T05:05:07Z"
workflow: "dev"
tags: ["bug","security","integration"]
surfaces: ["api","docs"]
stage: "implementing"
kind: "story"
domain: ["content"]
---
## Intent

The tusd hook endpoint (`POST /api/tusd/hooks`) trusts whoever calls it and touches
storage before it knows the caller may. Two defects, found by reading the code during the
2026-11-30 repository evaluation and then reproduced against real PostgreSQL and Garage
(see Evidence):

1. **No endpoint authentication.** The route has no shared secret and no body schema. Its
   only gate is a session cookie or Authorization header carried *inside* the JSON body, so
   any signed-in user who can reach the path can forge a hook call. The production Caddy
   example proxies all of `/api/*` to the API.
2. **Storage is mutated before authorization.** `post-finish` copies the object at the
   body-supplied storage key to the canonical path and deletes the source, and only then
   does `completeUploadFlow` check that the caller may write to the resource. A forged call
   can therefore copy or delete an arbitrary bucket object. Even a genuine tusd call lets a
   signed-in user name another creator's `resourceId` and overwrite that resource's
   canonical media object when the filename matches.

`post-finish` also accepts upload purposes that `pre-create` refuses for tus.

Caller: operator, 2026-11-30 ("fix the upload hook now"), from the repository evaluation.
This unpacks the "tusd hook has no shared secret" finding carried in the April
security-scan findings batch and the "deferred 0.3.0 S1" note in the tusd unit template.

## Acceptance

- A1. When `TUSD_HOOK_SECRET` is configured, a hook request whose `secret` query parameter
  is missing or wrong is refused with 403 before the body is parsed, any session is looked
  up, or storage is touched. The comparison is constant-time.
- A2. When `TUSD_HOOK_SECRET` is not configured, every hook request is refused in
  production (`NODE_ENV=production`); outside production requests pass and a warning is
  logged once at startup.
- A3. `post-finish` performs no storage copy or delete unless the forwarded session is
  valid, the upload purpose is one tus serves, the storage key is a tusd-owned object key
  (under the `tus/` object prefix, a single path segment, in the configured bucket), and
  the caller passes the ownership check for the purpose and resource. A refused request
  leaves storage untouched and does not run the completion flow.
- A4. A genuine, authorized `post-finish` still copies to the canonical key, deletes the
  tus source and sidecar, and runs the completion flow exactly as before.
- A5. Standing documents the change makes untrue are updated in current-state wording:
  `docs/content.md` (hook auth column and behaviour), `deploy/snc-tusd.service.example`
  (hook URL carries the secret; the open-hook security note is replaced),
  `.work/briefs/security.md` (tusd hook line), and `CHANGELOG.md` (Unreleased).

## Boundaries

- The four multipart endpoints' ownership re-check is a separate backlog item and is not
  touched here.
- No ownership check is added to `pre-create`; whether the target resource always exists
  before the upload starts was not established. Recorded under Open questions.
- `docker-compose.yml` and `.env*` are not edited (agent-denied files). Dev stays
  fail-open with a startup warning, matching the SRS callback convention; the operator adds
  `TUSD_HOOK_SECRET` to the environment files and the dev hook URL if dev parity is wanted.
- Orphaned `tus/` objects left behind by a refused `post-finish` are not cleaned up here.

## Open questions

- Should `pre-create` refuse an upload for a resource the caller may not write to, so a
  large upload is rejected before it starts rather than after it finishes?
- tusd is assumed to POST to the `-hooks-http` URL verbatim, query string included. This
  was not verified against a live tusd.

## Evidence

- Reproduction on the unrepaired route, real PostgreSQL and Garage
  (`apps/api/tests/integration/tusd-hook-authorization.test.ts`, 2 of 3 failing): a
  non-member's finished upload replaced the creator's media object (`expected 'intruder
  upload' to be 'original media owned by the creator'`), and a hook naming the canonical
  key deleted that object (`expected null to be 'original media…'`). With the repair all
  three pass.
- Reproduction at the route tier (`apps/api/tests/routes/tusd-hooks.routes.test.ts`): 18 new
  cases failed on the unrepaired route and pass after it. Planted-fault probes (verifier
  removed, key check removed, bucket check removed, purpose check removed, ownership errors
  swallowed) each failed at least one case.
- Not verified: behaviour against a live tusd (the hook URL query string), and the
  production proxy configuration.

- `apps/api/src/routes/tusd-hooks.routes.ts`: copy and delete precede
  `completeUploadFlow`; the route handler has no middleware.
- `deploy/snc-tusd.service.example`: "The /api/tusd/hooks endpoint has no app-level network
  auth."
