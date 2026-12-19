# S/NC e2e suite

The e2e workspace runs Playwright against the local/staging app stack. It is the L3 machine-verifiable gate for browser-visible product behavior.

Local runs target the PM2-managed staging stack on `localhost:3082`. The dev API process is started
from `ecosystem.config.cjs` with explicit e2e-only profiles (`AUTH_RATE_LIMIT_PROFILE=e2e` and
`TEST_CONTROL_PROFILE=e2e`) so the default command has the same deterministic setup surface as CI.
`AUTH_RATE_LIMIT_PROFILE=e2e` relaxes the strict auth endpoints (sign-in, sign-up, email OTP,
password reset and reset request, verification and its resend — `send-verification-email` and
`request-password-reset` included) and the scoped API abuse limiters (OAuth start and callback,
uploads, chat REST, invite mutations) to 1,000 requests per minute, so normal browser and setup
traffic is never throttled; `TEST_CONTROL_PROFILE=e2e` relaxes the SRS callback limiter and mounts
the test-control routes. The limiter table is in [docs/auth.md](../../docs/auth.md). Those profiles
are non-production only: the API refuses to load with `AUTH_RATE_LIMIT_PROFILE=e2e` when
`NODE_ENV=production`, and production remains strict/fail-closed.

## Deterministic fixtures and clocks

Use `tests/helpers/determinism.ts` for any e2e setup that needs unique fixture names, IDs, tokens, emails, or browser-visible date assertions:

- `stableTestId(testInfo, label, options)` builds a readable deterministic ID with a hash suffix scoped to the Playwright project, title path, repeat index, and parallel worker slot.
- `seededSuffix(seed)` replaces `Date.now()` and `Math.random()` in fixture names.
- `E2E_FIXED_FIXTURE_TIMESTAMP_ISO` is the canonical explicit timestamp for backend fixture rows.
- `installFixedClock(page)` freezes browser-visible `Date.now()` / `new Date()` for specs that assert dates or relative time. Call it before `page.goto()`; it affects only the Playwright browser context and does not force production services to use a test clock.

Prefer explicit IDs and timestamps in test-control/setup payloads. Product assertions should stay browser-facing; deterministic helpers are for setup and for date/time assertions that would otherwise depend on wall-clock time.

## Mail, shared seeded state, and page health

Journey specs that read mail or mutate seeded demo state share these helpers under `tests/helpers/`:

- `mailpit.ts`: `isMailpitAvailable()` probes the local Mailpit API (`MAILPIT_URL`, default `http://127.0.0.1:8025`). Guard every email assertion with `test.skip(!await isMailpitAvailable(), ...)` so the same spec stays green where no sink exists (the Forgejo CI job has none). `waitForMailpitMessage({ to | replyTo, subjectPattern, bodyPattern })` polls until the message arrives. Addresses that must receive mail cannot use `.test`: the API never sends to reserved `.test` domains. Soft-launch e2e identities therefore live on `example.com` (`reservedSoftLaunchAddress()`), and reach only the local sink.
- `test-control.ts`: `cleanupSoftLaunchState(request, email)` deletes a temporary `e2e-join-*` or `e2e-studio-*` identity through `POST /api/test-control/soft-launch/cleanup`. Call it in `finally` so a failed or interrupted journey leaves no user or inquiry behind.
- `shared-state-lock.ts`: `acquireSharedStateLock(stateKey, label)` serializes Playwright processes that mutate the same seeded entity (a creator's press kit or a follower's follow). Hold the lock across setup, the journey and the restore; it is stolen only from an owner whose process is gone.
- `page-health.ts`: `trackPageHealth(page)` records uncaught page errors and every 4xx/5xx `/api/` response; `assertClean()` fails on either. Pass `allowApiFailure` for a refusal the journey is meant to provoke, such as the 400 an invalid unsubscribe token earns.
- `hydration.ts`: `waitForHydration(page)` waits for React to attach its handlers before the first click or fill. An interaction that lands before hydration falls through to the browser's default action and reloads the page.

## Failure artifacts and triage

Playwright keeps artifacts only for failing tests, so artifact volume remains bounded by the number of failures rather than by the whole suite:

- trace: `retain-on-failure`
- screenshot: `only-on-failure`
- video: `retain-on-failure`

Each run also writes agent-readable triage files under `apps/e2e/test-results/`:

- `triage.json` — machine-readable failed/flaky test summary with locations, retry attempts, artifact paths, error excerpts, and rerun commands.
- `triage.md` — the same information formatted for quick human review.

Start failure work from the triage file, then open the retained trace/video/screenshot before asking a human to eyeball the app.

## Flake quarantine and rerun policy

A flaky spec is a product-quality signal, not a reason to weaken the gate.

1. Rerun the named test from `test-results/triage.json` once locally to distinguish deterministic failure from transient infrastructure noise.
2. If CI failed and the local rerun passes, rerun the CI job once. Do not merge on repeated unexplained flakes.
3. If a spec is flaky, quarantine it only with an explicit reason and an active NextUp `bug` item under `.work/` that names the observed failure mode and the root-cause path. A quarantine without an owning item is not allowed.
4. Never delete a spec, loosen an assertion, convert it to a tautology, or expand timeouts blindly without root-cause analysis.
5. Product bugs discovered during triage become their own NextUp `bug` items. Stale fixtures, drifted selectors, and bad mocks are fixed in-session so the suite remains meaningful.

## L4 vision policy

Vision inspection is advisory triage/debugging only. It may inspect retained screenshots or videos to help explain a failure, especially for visual regressions, but it is not a CI gate and must not replace deterministic Playwright assertions. The e2e suite remains the hard machine-verifiable gate; vision output is evidence for the agent or human doing failure analysis.

### Targeted visual-triage artifacts

Specs that render surfaces worth inspecting (e.g. the L3 playback spec) attach focused `vision-target:*` PNG artifacts plus a `vision-target-meta:*` JSON sidecar via `apps/e2e/tests/helpers/visual-triage.ts`. The sidecar records the coarse triage question and the non-gate policy. The triage reporter (`apps/e2e/tests/helpers/triage.ts`) surfaces these under a `visionCandidates` section in `test-results/triage.json` and `test-results/triage.md`.

### Post-run vision runbook

1. Read `apps/e2e/test-results/triage.json` or `triage.md`.
2. Open the retained trace/video/screenshot as normal.
3. If a `vision-target:*` artifact exists, pass that image to a vision-capable agent and ask the recorded `triageQuestion`.
4. Treat the answer as **advisory evidence for debugging only** — never as a pass/fail signal. The allowed answer shape is intentionally coarse: clearly rendered / clearly blank / inconclusive / wrong-looking scene.
5. If no targeted artifact exists, fall back to the retained Playwright failure screenshot/video.

Vision is never invoked inside Playwright and never contributes to CI pass/fail. L3 (`<video>` `readyState` + `currentTime`) remains the hard playback gate.
