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

The `chromium-founder` project is the one exception to the shared stack: it starts a paired API
and web server of its own, because its journeys need the subscription flag on (see
[Projects and web servers](#projects-and-web-servers)).

## Projects and web servers

The suite runs as Playwright projects, in this order: `setup` (the auth storage states),
`chromium` and `mobile` (every spec, in parallel), then `chromium-playout` and `chromium-minimal`
once both of those have finished, and `chromium-founder` last. The console is quiet by default
(the HTML and triage reporters); pass `--reporter=line` or `--reporter=list` to see progress.

`chromium-minimal` covers the minimal launch surface (`tests/minimal-launch-mode.spec.ts`). The
launch mode is fixed into the bundle by `VITE_LAUNCH_MODE` when Vite builds, so neither the staging
stack nor CI's web server can serve it: the config starts one dedicated Vite dev server for that
project, in every environment, and the project is its only client (`workers: 1`). The server
listens on `http://localhost:3003` locally and `:3103` in CI, proxies `/api` to the same API as the
other projects (`VITE_API_URL` for the browser's requests, `API_INTERNAL_URL` for the server's
own), takes the staging feature-flag posture and `VITE_LAUNCH_MODE=minimal`, and keeps its own Vite
dependency cache (`VITE_CACHE_DIR=node_modules/.vite-minimal`, read by `apps/web/vite.config.ts`)
so it never contends with the `web-staging` process started from the same root. Locally a server
an interrupted run left on the port is reused; CI starts fresh. Because its pages share the
API's per-client auth bucket with every other project's, it runs after the desktop and mobile
suites rather than alongside them.

`chromium-founder` covers the Founder Supporter journeys (`tests/founder-supporter.spec.ts`):
the logged-out support choice that survives registration, the Founder badge in the account
menu and both settings pages, the preference editor, the admin Founders view, and the badge on
a live chat message. Those pages need the subscription flag on at runtime and at build time,
which neither the staging stack nor CI's flag-off servers provide, so the config starts a pair
of its own in every environment, and the project is their only client (`workers: 1`):

- **API** on `http://localhost:3005` locally and `:3104` in CI, started with
  `FEATURE_SUBSCRIPTION=true` and `FOUNDER_SUBSCRIPTION_ENABLED=true`, the e2e profiles every
  e2e API runs with, and `E2E_DISABLE_WORKERS=true`. That switch, honoured only under the
  test-control profile outside production, keeps this second instance from starting pg-boss
  or the Liquidsoap playout startup: it shares the primary API's database and must not consume
  its queues or write the shared playout config. Its browser-facing origins (`CORS_ORIGIN`,
  `BETTER_AUTH_URL`) name the paired web server, as the browser reaches auth through the
  web server's `/api` proxy.
- **Web** on `http://localhost:3006` locally and `:3105` in CI: a Vite dev server with
  `VITE_FEATURE_SUBSCRIPTION=true` and `VITE_LAUNCH_MODE=full`, proxying `/api` to that API and
  keeping its own Vite cache (`VITE_CACHE_DIR=node_modules/.vite-founder`, read by
  `apps/web/vite.config.ts`).

Both reuse a server an interrupted local run left on the port; CI starts fresh. Every
journey signs in and registers against the paired web server's own address (never the
`auth/*.json` storage states, which belong to `:3082`), so nothing couples the two stacks'
sessions. Each journey registers one throwaway `e2e-founder-*@example.com` account and removes
it, with its Founder rows, through `DELETE /api/test-control/founder-supporter` before and
after (`reservedFounderAddress`, `seedFounderSupporter` and `cleanupFounderSupporter` in
`tests/helpers/test-control.ts`); the seed runs the real checkout handler over a synthetic
settled Stripe session, so no Stripe credentials are involved. `founder-supporter.spec.ts` is
excluded from every other project, so the flag-off suites and the minimal surface stay as they
were.

The live-chat journey has two further preconditions and skips, naming the reason, where either
is missing (`tests/helpers/live-creator-broadcast.ts`): the media stack, since `/live` opens its
chat panel only while a creator is on air (CI skips it with `E2E_PLAYOUT=skip` like the other
playout specs), and a test RTMP publish, which needs `ffmpeg` on `PATH` and brings Maya's
creator channel on air under a temporary stream key. The page also needs a web server that
carries `/api/chat/ws` upgrades to the API: the Vite dev server does so where `VITE_API_URL` is
configured (its `server.proxy` entry in `apps/web/vite.config.ts`), and the staging Caddy does
so everywhere. The broadcast helper revokes the key and waits for the unpublish to settle when
the journey ends.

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
- `test-control.ts`: `cleanupSoftLaunchState(request, email)` deletes a temporary `e2e-join-*` or `e2e-studio-*` identity through `POST /api/test-control/soft-launch/cleanup`. Call it in `finally` so a failed or interrupted journey leaves no user or inquiry behind. `reservedMailingListAddress(testInfo, label)` builds a deterministic `e2e-mailing-list-*@example.com` address, and `issueMailingListTokens(request, email)` returns the signed confirmation and unsubscribe tokens the API mints for it (`null` when no subscriber has the address, which is also how a journey proves an erasure); the mailing-list journeys erase their subscriber through the admin API in teardown.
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
