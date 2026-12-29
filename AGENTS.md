---
updated: 2026-12-21
---

# Platform AGENTS.md

Hono API + TanStack Start + Drizzle ORM + PostgreSQL + Garage S3. Monorepo with Bun workspaces: `@snc/api`, `@snc/web`, `@snc/shared`, `@snc/e2e`.

## Agent working notes

Any agent (Claude Code, Codex, Cursor, Pi, local models) starts here; `CLAUDE.md` is a thin shim
over this file.

- Work runs on **NextUp** in `.work/`. Read `.work/orchestrator.md` before scoping, supplying,
  reviewing or moving work; `.work/operator.md` for the operator inbox; `.work/conventions/config.toml`
  for workflows, checks and field values; and the delivered `.work/briefs/*.md` with every item.
  Run `nextup validate` before committing, and never edit `.work/records/` by hand.
- Read `.agents/skills/<name>/SKILL.md` for a library, a code pattern or a process before reaching
  for upstream docs (see Tech References).
- Keep secrets opaque. Do not open `.env*`; let dev scripts and test runners load them as
  subprocess inputs.

## Build & Test

- `bun run --filter @snc/api test:unit` / `bun run --filter @snc/web test` / `bun run --filter @snc/shared test` — unit tests; `bun run test:unit` runs all three plus the template-render worker tests (`bun run test:template-render`, no Docker) and repository script tests (`bun run test:scripts`), failing if any suite failed
- `bun run --filter @snc/api test:integration` — integration tests (real dev env, pre-review gate)
- `bun run --filter @snc/api test:integration:ci` — Postgres-backed CI integration tests with local storage; excludes suites requiring Garage S3, Chromium/live web/imgproxy/poppler, or Docker/Typst host tooling. Forgejo CI runs this in `test-api-integration` after migrations; `repo-checks` separately runs platform invariants, doc links, and repository script tests
- `bun run --filter @snc/e2e test` — Playwright golden-path e2e (staging env, localhost:3082; the `chromium-minimal` project starts its own `VITE_LAUNCH_MODE=minimal` web server, see `apps/e2e/README.md`). The PM2 dev API is started with explicit e2e-only profiles (`AUTH_RATE_LIMIT_PROFILE=e2e`, `TEST_CONTROL_PROFILE=e2e`) so the local command has the same deterministic setup surface as CI while production remains strict/fail-closed. First run on a fresh container: `bash scripts/dev/install-e2e-browsers.sh` (browsers install on demand, not in the devcontainer lifecycle)
- `bun run --filter @snc/api dev` / `bun run --filter @snc/web dev` — dev servers
- `docker compose -f docker-compose.yml -f docker-compose.claude.yml up -d` — start the docker service stack (PostgreSQL, Garage, SRS, Liquidsoap, Mailpit, imgproxy, tusd, Caddy)
- `bash scripts/dev/start-dev.sh` — full service bootstrap (pre-commit hooks, Caddy, docker stack with `--wait`, Garage init, PM2 dev servers); idempotent, the devcontainer runs it on every start. Environment definition lives in `.devcontainer/devcontainer.json`; `.env` scaffolding via `scripts/dev/ensure-env.sh`. The `docker-compose.claude.yml` overlay is applied automatically when the external `claude-net` network exists, skipped otherwise.

### Running tests from the agent sandbox

Agents run the test commands exactly as a developer does. No agent sandbox is configured on the dev host: an agent's shell runs in the base namespace, so the dev services on `localhost` are directly reachable and the integration suite loads `.env` itself. Integration and e2e tests therefore need only a running stack (`bash scripts/dev/start-dev.sh`) — `bun run --filter @snc/api test:integration` and `bun run --filter @snc/e2e test`, with no relay, carve-out or `--no-sandbox` flag. If a sandbox is ever introduced for agent sessions, its network and `.env` access contract is documented here.

## Tech References

Library-specific quick references live under `.agents/skills/<lib>/SKILL.md` — read the body of the relevant one when working with that library. Each carries imports, API quick reference, gotchas, and anti-patterns. Treat them as the in-repo source of truth for that library before reaching for upstream docs. Available: `hono-v4`, `drizzle-v0`, `tanstack-router-v1`, `tanstack-table-v8`, `zod-v4`, `ark-ui-v5`, `garage-v2`, `pg-boss-v12`, `imgproxy-v3`, `vidstack-v1`, `uppy-tus-v5`, `tusd-v2`, `liquidsoap-v2`, `srs-v6`, `pino-logging`, `typst-ts-v0-7`. Alongside them: `platform-patterns` (44 canonical code recipes indexed in its `SKILL.md`), `print-design` (the print/PDF enforcement layer), and `mockup-review` / `screen-audit` (vision-capable verification of `.mockups/**` and live public routes).

## Substrate, work, and research bands

Platform's persistent state splits across three top-level bands by output-class: `.memory/` (internal substrate), `.work/` (work items — output-class), and `.research/` (research output, operationalizing ARD). The authoring rules for each are carried by the NextUp briefs in `.work/briefs/` and summarized here.

### `.memory/` — substrate (internal working state)

- **`sessions/`** — short episodic summaries of significant recent work.
- **`scratchpad/`** (gitignored) — ephemeral in-flight artifacts. Promote anything worth keeping; the rest auto-deletes.
- **`agents/`** (gitignored) — per-agent private state.

Research-grounded stances live in `.research/analysis/positions/`; rules state their own constraints and load-bearing rejected alternatives inline. There is no separate decisions tier — positions live in the artifacts they govern.

Design/scoping briefs are **not** a separate tier — item matter lives inline in the work-item file (the feature/story file *is* the design surface).

### `.work/` — work items (NextUp)

Work is tracked by **NextUp**. Items are Markdown files carrying `kind` (`epic` / `feature` / `story`), `surfaces`, `tags`, `domain`, an optional `release` and a `parent`, positioned in one of three directories:

- **`backlog/`** — parked intent, not a commitment to execute.
- **`open/`** — in flight: the `dev` workflow stages `architecting`, `designing`, `coordinating`, `implementing`; the `operator` workflow stages `framing`, `waiting`; the `research` workflow stages `scouting`, `coordinating`, `researching`; the `ux` workflow stage `exploring`; and the `qa` workflow stages `auditing`, `triaging`.
- **`closed/`** — `done` or `withdrawn`, with the retained reason.
- **`records/`** — NextUp's append-only history (reports, verdicts, observations); never edited by hand.

Static docs inside the root: `orchestrator.md` (project-owned model, launch, escalation and landing policy for the `orchestrate` skill), `operator.md` (the human `framing -> waiting` inbox), `conventions/config.toml` (workflows, stages, reviews, checks, fields and rules) and `briefs/` (the base brief plus per-stage and per-surface briefs delivered with an item). Standing docs and code never cite `.work/` item paths.

### `.research/` — research band (NextUp `workflows.research` + preserved ARD corpus)

New source-grounded investigations run through NextUp's `workflows.research` pack (`scouting` / `coordinating` / `researching`), storing span-cited source cards under **`sources/`** and syntheses under **`studies/`** pinned by each item's `artifacts` field.

Historical ARD artifacts stay untouched in place beside them:

- **`reference/`** — source-direct raw fetches (gitignored) + per-corpus INDEX/README.
- **`attestation/`** — historical ARD per-source-handle files (`<handle>.md`).
- **`precis/`** — historical engagement-unit aggregations.
- **`analysis/`** — historical cross-source work: `briefs/`, `campaigns/`, `positions/`, `hypothesis/`, and `<topic>.md` catalogs.
- **`bin/research-view`** — legacy ARD query tool; `.research/CONVENTIONS.md` documents the preserved ARD corpus contract.

When in doubt about which tier, scratchpad is safe — anything worth keeping gets promoted explicitly.

## Key Technology Selections

Research-grounded; full rationale + rejected alternatives in `.research/analysis/positions/`.

- **Streaming server: SRS** (not MediaMTX or Owncast) — native multi-channel and reliable native simulcast forwarding are the load-bearing requirements. See `srs-streaming-server.md` + `tv-model-playout-architecture.md`.
- **Object storage: Garage** (alongside Seafile for studio sync) — nonprofit governance, single-binary simplicity, sufficient S3 compatibility. See `garage-object-storage.md`.
- **Job queue: pg-boss** (not BullMQ / Temporal) — zero new infrastructure; uses existing PostgreSQL. See `pg-boss-job-queue.md`.
- **Media player: Vidstack** with Video.js v10 as migration watch target (GA expected mid-2026). See `vidstack-media-player.md`.
- **Playout engine: Liquidsoap** — 20+ years production-tested, `fallback()` live switching validated at Phase 5 spike. See `liquidsoap-playout-engine.md`.
- **API source of truth: hand-written three-layer pattern** (status quo, neutral) — deferred until second consumer or bug-rate condition trips. See `api-source-of-truth.md`.
- **Route handler ceremony: explicit 6-step pattern** (status quo, neutral) — deferred until human collaborators join. See `route-handler-ceremony.md`.

## Coding Conventions

**Naming:** camelCase vars/functions, PascalCase types/components, SCREAMING_SNAKE constants, kebab-case files. Suffix: `.routes.ts` (Hono), `.schema.ts` (Drizzle).

**Error handling:** Typed `AppError` subclasses, never plain `Error`. `Result<T, E>` for service-layer. Structured JSON errors: `{ error: { code, message, details? } }`.

**Imports:** Named exports only. `node:` protocol for builtins. Group: builtins → external → `@snc/shared` → relative, blank lines between. `zod/mini` in web, `zod` in shared.

**Testing:** Vitest `describe`/`it`. Test files mirror `src/` under `tests/` (the repository scripts' own tests live in `scripts/tests` and run with `bun test`). Mock externals via `vi.mock()`. Every route needs happy-path + auth-failure tests.

**File organization:** One module per file. `index.ts` for re-exports only. Routes under `src/routes/`, schemas under `src/db/schema/`.

**Code style:** TypeScript strict mode (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). `const` assertions over enums. `async/await` only, no `.then()` chains. `validator` (from `apps/api/src/lib/validator.ts`) on all route inputs with `describeRoute` for OpenAPI docs.

**Docs:** Exported service and `@snc/shared` functions carry a JSDoc block stating their behavioural contract (checked at `platform-lint`); see `.work/briefs/api.md`.

**CSS:** `global.css` imports the sole token entry, `tokens/index.css`; feature code imports only its
own `.module.css`. Every token has one declaration owner under `apps/web/src/styles/tokens/**`, and
all component/CSS-in-TSX color consumption uses semantic `var(--token-name)` roles in both modes.
Classify ambiguity before choosing a role: **STATE** (focus, selected, generic hover, disabled,
workflow state) uses shared state/status tokens; **IDENTITY** (CTA, prose link, emphasis,
active navigation) uses route-resolved `--color-accent` / `--color-on-accent` aliases. Active tabs
use selected background + structural cue; checked controls retain their native mark; workflow
steps use selected/success/warning/error; active nav uses accent + current-page cue; destructive
actions use error ink on paired error background. Generic components consume only route-resolved
color/radius/font aliases, never raw `--voice-*`; only the owning signature chip may use its
voice's `accent2`. Prose links are underlined by default; structural nav/chrome is the exception.
Raw colors are fail-closed to token definitions, Simple Icons vendor identity data, validated
runtime creator-brand injection, and the sanctioned signature-chip owner. `transparent` and
`currentColor` are semantic keywords. The CSS + CSS-in-TSX boundary is enforced by
`apps/web/tests/unit/styles/color-leaks.test.ts`; add a semantic owner rather than an exemption.

## Docker Networking

Dockerized services (Postgres, Garage S3, SRS, Liquidsoap, imgproxy, Mailpit) run on the `platform_default` docker network (pinned via `name: platform` in `docker-compose.yml` so network and volume names stay stable regardless of checkout directory) and publish their ports to the host. Code that runs **outside** the docker network — pm2-managed API/web on the dev host, drizzle-kit, ad-hoc `bun` shells — reaches them via `localhost:<published-port>`. That's what `.env.example` defaults to.

Code that runs **inside** the docker network (container-to-container calls) uses the docker service names (`snc-postgres:5432`, `snc-garage:3900`, `snc-srs:1935`, `snc-liquidsoap:1936`).

## Email in dev (Mailpit)

`docker-compose.yml` runs Mailpit as `snc-mailpit`: SMTP listener on `localhost:1025`, web inbox at `http://localhost:8025`. Default `.env.example` SMTP values point at it. Outgoing mail is captured but never delivered — safe to test password resets, invites, notifications etc. without touching a real relay. Override `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` for staging/prod relays.

## Agent Commands

Structured commands for pipeline skills. Run from the project root.

- test-shared: `bun run --filter @snc/shared test`
- build-api: `bun run --filter @snc/api build`
- test-api: `bun run --filter @snc/api test:unit`
- test-api-integration: `bun run --filter @snc/api test:integration`
- build-web: `bun run --filter @snc/web build`
- test-web: `bun run --filter @snc/web test`
- test-scripts: `bun run test:scripts`
- test-all: `bun run test:unit`
- db-generate: `bun run --filter @snc/api db:generate`
- db-migrate: `bun run --filter @snc/api db:migrate`
- test-e2e: `bun run --filter @snc/e2e test`
- dev-restart: `pm2 restart all`
- dev-status: `pm2 status`

## Database Migrations

Never hand-write migration SQL — generate via `drizzle-kit`. See `.work/briefs/schema.md` for the workflow.

## UX Decisions

When a UX tradeoff surfaces, follow the "agent surfaces evidence, user decides" framework in `docs/ux-decisions.md` rather than silently picking one path.

## Release Versioning

Pre-1.0 — all current releases. 1.0 reserved for cooperative launch.

- **Major milestones** (`0.{minor}`) — big feature bundles. Increment minor for each major milestone (e.g., 0.1 Foundation, 0.2 Streaming Goes Live).
- **Point releases** (`0.{minor}.{patch}`) — incremental work within a major. Increment patch for each point release (e.g., 0.2.1, 0.2.2).
- **Theme titles:** each release has a short theme title (e.g., "Admin Polish + Playout Redesign").

**Trunk + short-lived release candidates.** Everyday development lands on `main`. When freezing a release candidate for UAT, cut a short-lived `release/<version>` branch (e.g. `release/0.4.1`) so `main` stays open for next-wave work. Deploy `release/<version>` to Demo via `Deploy Demo` for UAT; any UAT fix commits to `release/<version>` and cherry-picks back to `main`. Once UAT passes, cut the version in `CHANGELOG.md`, tag `v<version>` on the release commit, and deploy `v<version>` via `Deploy Production`. Hotfixes branch from `v<version>` as `hotfix/<version>-<slug>` and deploy directly without pulling unverified `main` commits. Both `deploy-demo.yml` and `deploy-prod.yml` check out the exact `${{ github.sha }}` verified by CI (`main`, `release/*`, `hotfix/*`, or `v*` tags). Release membership is the optional `release` field on a `.work/` item; there are no release item trees. `CHANGELOG.md` is the human record of what shipped in each release.

## NextUp Substrate

<!-- nextup:start -->
Durable work lives in `./.work` by default, or `nextup --root <root>`'s directory.
Start recovery with `query`, inspect `query --pickup`, then read relevant items
and `query <id> --history`. Incomplete or unavailable answers identify the
known portion and the remaining gap; items and retained history supply durable
state beyond the session.

When a session is invoked with a specific `nextup brief` stage-work or
`--review` assignment rather than asked to orchestrate, it acts strictly as
that stage assignee or reviewer and returns its report or verdict without
reading `orchestrator.md` or running orchestration movement or dispatch loops.

For development work, read `orchestrator.md`, `conventions/config.toml` and the
selected dev briefs inside the root (the project base brief is `briefs/base.md`).
The packaged `orchestrate` skill owns the generic delivery loop and `scope` owns
conversational shaping. When the research pack is installed, follow its
research, scouting, review and empirical briefs for cited investigations. When
the operator pack is installed, read `operator.md` for the human
`framing -> waiting` inbox; keep it separate from agent pickup. When the ux
pack is installed, follow its ux and exploring briefs for visual direction,
mockups with captured screenshots, and person sign-off. When the qa pack is
installed, route cold exploratory QA and UAT through its qa, auditing and
triaging briefs: dispatch auditing in a fresh session against a read-only
product checkout and an isolated target, then let the orchestrator record
triage and route accepted follow-up work.

Installed packs are project-editable, copy-once files. Project edits and
deletions persist across ordinary commands. Locate project direction through
its own door and report missing direction, skill routes or selected briefs
rather than substituting generic behavior. Refer to items by title in
conversation and by id in CLI commands. For a separate substrate worktree,
commit it with `git -C <root> commit`.

Project direction: this file is the door; `CHANGELOG.md` records what shipped
per release (`docs/direction.md` states product direction and horizons), and
`docs/` holds current-state direction documents (what the system is, never how
it got there). Git history is the audit trail.
<!-- nextup:end -->

### Platform specifics

- **Product direction.** `docs/direction.md` states what the platform is for, who uses it
  and the Now / Next / Later horizons. Scope new work and triage parked ideas against it;
  an idea that fits no horizon is raised with the operator rather than parked silently.
- **Machine-provable verification.** A green unit, integration or e2e proof for a
  machine-provable surface is a valid close. Human re-confirmation is required only
  where no deterministic proof exists yet, and that residual carries a follow-up item
  with an expiry. The checks declared in `conventions/config.toml` (`tests`,
  `platform-lint`, `migrations`, `doc-links`, `integration`, `e2e`) run at the
  `implementing` stage; `integration` and `e2e` report `unavailable` (exit 125) when
  their backing service is not running, rather than failing the item.
- **Prod-only verification is operator work.** Checks that need production
  credentials or external systems (OAuth, SMTP relay, real followers, RTMP ingest) are
  framed as `workflows.operator` `kind = "task"` items (`What`, `Done when`,
  `Resolution`) and walked at the user's station after deploy; they never block a dev
  item's close.
- **`.research/` boundary.** New cited investigations use NextUp's `workflows.research`
  pack (`sources/` and `studies/` beneath `.research/`). Historical ARD artifacts under
  `.research/{analysis,attestation,precis,reference,CONVENTIONS.md}` remain untouched in
  place. A work item may cite its `.research/` output; `.research/` artifacts never link
  into `.work/` items.
