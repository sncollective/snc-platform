# API brief (`api` surface)

Applies to `apps/api/`: Hono routes, services, jobs, auth, storage and the streaming/playout
backend. Read with the base brief.

## Shape

- **Thin handlers, fat services.** A `*.routes.ts` handler parses, validates, delegates and
  responds in roughly 30 lines: `describeRoute` with OpenAPI metadata, `validator` (the shared wrapper in `apps/api/src/lib/validator.ts`, never
  `hono-openapi`'s directly: the wrapper is what returns the documented error envelope) on every input, one service call through `c.req.valid(...)`, `if (!result.ok)
  throw result.error`, then `c.json(...)`. Business logic, DB queries and permission checks live
  in a flat `apps/api/src/services/` module that imports nothing from Hono and returns
  `Result<T, AppError>` or a typed union. Route files target 400 lines and never exceed 600
  (`structural-conventions` at `platform-lint`).
- Shared route helpers (pagination, error schemas, file streaming) belong in `apps/api/src/lib/`;
  a helper used by one route stays unexported in that file (`route-private-helpers`).
- `services/` stays flat and grouped by domain (as `services/playout/` is) only once a domain
  needs several modules; never nest one file per folder.
- **Typed environment**: a `*Env` type with a `Variables` map passed as `Hono<Env>` /
  `MiddlewareHandler<Env>`, so `c.get()` / `c.set()` are typed (`hono-typed-env`). Env config is a
  Zod `ENV_SCHEMA` plus an exported `parseConfig(env)` for test injection (`zod-env-config`).
- **Authz** is middleware composition: `requireAuth`, `requireRole`, then
  `requireCreatorChannelPermission` chained before the handler. A handler that re-implements a
  permission check inline is a finding.

## Query and async discipline

- No N+1 loops: never `await` a query inside `for` / `map`. Batch with one relational query
  (`db.query.x.findMany({ with })`) or an `inArray` lookup.
- Independent awaits run concurrently under `Promise.all`; dependent ones stay sequential.
  Sequential awaits for independent work are a finding.
- Select bounded column sets and paginate list endpoints. A bare `.select()` whose response uses
  three columns over-fetches.
- No floating promises: every promise is awaited, returned or explicitly `void`ed with its error
  handled (`fire-and-forget-event-publish`).
- Discriminated unions dispatch exhaustively (`never`-default `switch` or `Record<Union, T>`);
  external event streams keep a logging default.
- Duplication and complexity: extract the same business concept repeated at three or more sites;
  leave look-alike code across domains alone when it will evolve independently
  (`dual-layer-fixtures`). No magic strings, no speculative abstractions, no type assertions where
  a guard narrows.

## Third-party API discipline

Respectful use of external APIs applies across local dev, automated tests, and production runtime:

- **No live third-party calls in dev/test loops.** Unit tests, integration tests, Playwright e2e,
  and ad-hoc agent checks never call live third-party HTTP APIs or burn production vendor quotas.
  Use injected/mocked transports, checked-in fixtures, local emulators (Mailpit, local
  PostgreSQL/Garage), or explicit vendor sandboxes (e.g., Stripe test mode). Do not leave dev
  polling crons hammering live external accounts; live credential/API checks belong in
  `workflows.operator` tasks.
- **Cache-first reads.** Public and user-facing reads serve cached rows from PostgreSQL or local
  storage rather than proxying upstream per request (rejecting live proxy-on-read, which couples
  site uptime and upstream rate limits to visitor traffic).
- **Polite client defaults.** Outbound clients send an identifying `User-Agent` (platform name +
  site/contact rather than a bare runtime default) where appropriate, enforce explicit request
  timeouts and response-body size caps, use conditional requests (`ETag` / `If-Modified-Since`)
  when upstream supports them, and follow the SSRF / `redirect: "manual"` rules in
  `briefs/security.md`.
- **Rate limits, cooldowns, and failure restraint.** Honor `429` and `Retry-After` headers, bound
  batch size and concurrency, and enforce cooldowns on both manual refresh triggers and scheduled
  syncs. Back off with jitter on transient `5xx`/network errors, and never hot-loop retries on
  `401`/`403`/`404` — cool down until credentials or configuration change.
- **Terms and minimal retention.** Store only the fields the product needs, preserve required
  upstream attribution/links, and never scrape or circumvent documented API limits.

## Documentation contract

- Every exported service function, and every function returning `Result<T>`, carries a `/** */`
  block stating its **behavioural contract**: preconditions, side effects, which `AppError`
  variants it returns and when, ordering or concurrency assumptions. Never restate types.
  `@throws` for anything that throws; `@returns` only when the shape is non-obvious. Presence on
  exported functions is enforced at `platform-lint` (`always-tier-jsdoc`); content quality is
  judged in review. Drizzle schema declarations, `index.ts` barrels, tests and CSS need no JSDoc.

## Integration tests (required when the item touches the surface)

- **DB queries or schema**: assert against the real database with `vi.resetModules()` in
  `afterEach`; cover the empty, foreign-tenant and constraint-violation paths, not only the happy
  row.
- **Authz**: one integration case per role that must be refused, asserting the intended 401 vs 403
  vs 404-as-non-leak, with real sessions.
- **pg-boss jobs**: enqueue through the real queue and assert the completed side effect; cover the
  retry path where the job is not idempotent.
- **Garage S3 or tusd**: use the real storage provider; assert that orphaned multipart parts and
  failed completion behave as the acceptance line says.
- **SRS / Liquidsoap callbacks**: exercise the callback route through the profile-aware limiter the
  e2e harness uses; never stub signature verification inside an integration test.
- Integration runs go through `bash scripts/check-api-integration.sh`, which exits 125
  (`unavailable`) when PostgreSQL is not reachable.
