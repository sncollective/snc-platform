# E2E brief (`e2e` surface)

Applies to `apps/e2e/`: Playwright golden-path specs, fixtures and harness. Read
`apps/e2e/README.md` and the base brief.

## Environment

- The suite runs black-box against the local staging stack on `localhost:3082` (Caddy routes to
  the `web-staging` PM2 process and the dev API). The API runs with
  `AUTH_RATE_LIMIT_PROFILE=e2e` and `TEST_CONTROL_PROFILE=e2e` so the local command has the same
  deterministic setup surface as CI; production stays strict and fail-closed.
- `bash scripts/check-e2e.sh` is the `e2e` check: it probes the stack and exits 125
  (`unavailable`) when nothing answers, otherwise it runs the suite. Browsers install on demand
  (`bash scripts/dev/install-e2e-browsers.sh`), not in the devcontainer lifecycle.

## Assertion boundary (strict black box)

- Product behaviour is asserted through what the user can see in the browser. Never prove product
  behaviour by calling internal product APIs.
- Allowed support surfaces: **test-control** routes for deterministic seed, reset and
  setup-teardown (`e2e-test-control-state-bracket`: `beforeEach` seed, `afterEach` reset, so
  mutable tests never contaminate each other), and **external machine probes** for signals no DOM
  assertion can observe: `/status` `nowPlaying`, HLS `.m3u8` and segment growth, track events,
  health probes.
- Test-control is e2e-only and secret-gated (`x-test-control-secret`); without
  `TEST_CONTROL_PROFILE=e2e` and the secret it refuses.

## Determinism

- Use `tests/helpers/determinism.ts`: `stableTestId(testInfo, label)` for fixture names, IDs,
  tokens and emails; the fixed fixture timestamp for backend rows; `installFixedClock(page)`
  before `page.goto` for date assertions. Never `Date.now()` or `Math.random()` in fixture names
  (`stable-e2e-fixture-family-ids`).
- Wait by rendezvous, never by arbitrary sleep: `expect.poll` with named timeouts and intervals for
  eventually-consistent streaming proofs (`bounded-expect-poll-probe`), or an auto-waiting
  `expect` on the element.
- Locators are `getByRole` / `getByLabel` / `getByText` with accessible names, never CSS classes
  or test ids a user cannot see.
- Add a spec when a feature flag is removed; remove it when one is added. The suite tests what
  real users can reach.

## Flakes and triage

- Start failure work from `apps/e2e/test-results/triage.json` / `triage.md` and the retained
  trace, screenshot or video.
- A flaky spec is a quality signal, not a reason to weaken the gate. Rerun once locally to
  separate deterministic failure from infrastructure noise. Never delete a spec, loosen an
  assertion, tautology it or widen timeouts blindly.
- Quarantine is allowed only with an explicit reason and an **active NextUp `bug` item** under
  `.work/` naming the observed failure mode and the root-cause path. A quarantine without an
  owning item is a review finding.
- Product bugs found during triage become their own `bug` items; stale fixtures, drifted
  selectors and bad mocks are fixed in-session.
