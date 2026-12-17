# Platform base brief

Read `AGENTS.md` first: it is the project door (stack, build and test commands, coding
conventions, NextUp substrate). This brief adds what every assignee needs on items across
`@snc/api`, `@snc/web`, `@snc/shared` and `@snc/e2e`.

## Architecture

- **Ports & Adapters.** Domain logic depends on interfaces it owns (`StorageProvider`, cursor
  helpers, `Result`); infrastructure implements them and is wired only at composition roots. A
  service never imports a Hono context; a route never holds business logic.
- **Single source of truth.** Extensible variant sets (roles, content types, event types, feature
  flags, channel roles) are defined once as typed constants in `@snc/shared`. Types, Zod schemas,
  `Record<Union, T>` lookups and exhaustive `switch` dispatch derive from that registry: adding a
  variant is one change, and the compiler names every consumer that must follow.
- **Generated contracts.** Import inferred Drizzle types and shared schemas; never hand-write a
  type that mirrors a schema, router or table.
- **Fail fast at boundaries.** Validate every system input (HTTP, job payload, external API
  response, env) with Zod before any logic runs; assert internal preconditions with guard clauses
  at the top of the function.
- **Errors.** Typed `AppError` subclasses (never plain `Error`) on HTTP surfaces; `Result<T, E>`
  with `ok()` / `err()` for services and anything that can fail predictably. JSON errors are
  `{ error: { code, message, details? } }`.

## Testing discipline (machine-verifiable by default)

- Three tiers, always by explicit script name: hermetic unit tests (`test:unit`: fake env,
  externals mocked), real-service integration tests (`test:integration`: real PostgreSQL +
  Garage), black-box Playwright e2e (`test`). Run every tier your change touches before
  submitting.
- Never weaken, skip, delete or tautology a failing test to get green. A failing test that
  documents why it fails beats a green lie; a failure that exposes a real product bug becomes its
  own `bug` item, while a stale fixture, drifted assertion or broken mock is test debt repaired in
  the same delivery.
- **A green machine proof is a valid close.** Take the highest rung that can prove the behaviour:
  unit, then integration, then e2e including machine signals (track events, `nowPlaying`, HLS
  segment growth, player `currentTime`). Human re-confirmation is required only where no rung can
  yet prove the behaviour; record that residual as a follow-up item with an expiry, never as
  tenured manual verification.
- Prod-only checks (OAuth, SMTP, real followers, RTMP ingest) are not CI. They route to a
  `workflows.operator` `kind = "task"` item for the operator-at-station and never block delivery.
- **Respectful third-party APIs:** automated tests (`test:unit`, `test:integration`, e2e) and ad-hoc
  dev/agent verification loops never call live third-party APIs or burn real vendor quotas — use
  mocked transports, fixtures, Mailpit, or vendor sandboxes. Runtime outbound clients follow the
  cache-first, `User-Agent`, timeout, rate-limit, and backoff rules in `briefs/api.md`.
- Tests are hermetic and deterministic; concurrency tests synchronise by rendezvous, not sleeps.

## Documentation discipline (current state, not history)

- Update every assertion, link or reference in `docs/*.md`, `README.md` and `CHANGELOG.md` that
  the change makes untrue, in the same delivery, in current-state wording. Rewrite in place;
  never append history beside the old position.
- Never cite `.work/` item IDs or paths in code, tests, comments or standing docs; the item and
  Git history carry that provenance.
- Artifacts defend themselves inline: a rule, pattern or position states its constraint and names
  the load-bearing alternative it rejects.

## References

- `.agents/skills/<lib>/SKILL.md`: in-repo tech references (hono-v4, drizzle-v0,
  tanstack-router-v1, tanstack-table-v8, zod-v4, ark-ui-v5, pg-boss-v12, garage-v2, imgproxy-v3,
  vidstack-v1, uppy-tus-v5, tusd-v2, liquidsoap-v2, srs-v6, pino-logging, typst-ts-v0-7). Read
  the relevant one before reaching for upstream docs.
- `.agents/skills/platform-patterns/SKILL.md`: index of 44 canonical code recipes with examples
  from this codebase. Match the pattern unless the item says otherwise; a stale pattern file is
  fixed in the same delivery.
- `.research/analysis/positions/`: settled stack stances (SRS, Garage, pg-boss, Vidstack,
  Liquidsoap) with their rejected alternatives.
- `scripts/check-platform-invariants.ts` is the `platform-lint` check: the mechanical conventions
  it encodes fail the item on any new violation.
- Tests live in a parallel `tests/` tree mirroring `src/`, with fixture factories
  (`makeMock*`). Test files never cite a work item.
- Style: `readonly` on React props, shared types and object / array parameters; annotate
  return types and exports, let inference handle locals (annotate only to narrow `unknown` or
  widen a literal to its union); guard clauses and early returns over nested conditionals.
