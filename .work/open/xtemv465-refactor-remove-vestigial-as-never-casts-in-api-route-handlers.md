---
id: "xtemv465-refactor-remove-vestigial-as-never-casts-in-api-route-handlers"
title: "[refactor] Remove vestigial `as never` casts in API route handlers"
created: "2026-12-01T01:08:15Z"
updated: "2026-12-09T21:03:52Z"
workflow: "dev"
stage: "implementing"
domain: ["ops"]
research_origin: "stack-library-gap-audit"
kind: "story"
surfaces: ["api", "code", "docs"]
---
Our route files carry ~122 `c.req.valid("param" as never) as T` (and `"query"`/`"json"`) casts.
The gap audit's adversarial-verification pass established these are **vestigial, not required**:
stripping every cast from `apps/api/src/routes/content-media.routes.ts` and `playout.routes.ts`
and running `tsc --noEmit` on `@snc/api` passed clean (exit 0); seven route files already use
`valid()` with no cast at all. The inline `hono-openapi` `validator()` propagates the validated
`Input` type into the handler via Hono's method-chain overload — the bare `new Hono<AuthEnv>()`
instance (no `S` generic) does **not** force `c.req.valid()` to `unknown`, contrary to what the
`route-handler-ceremony` position previously assumed.

## Scope / shape
- Pure structural cleanup, behavior-preserving (passes the black-box test → `[refactor]`): remove
  the `as never` + the trailing `as { ... }` assertion at each `c.req.valid(...)` site, letting the
  inferred type stand. Verify with `tsc --noEmit` per file as you go.
- ~122 sites across the `*.routes.ts` files. Mechanical but touches many files — likely a
  `/agile-workflow:refactor-design` pass that spawns per-file or per-cluster stories.
- **Update the `route-handler-ceremony` position** while here: it currently names the
  `c.req.valid('query' as never) as T` cast as "a known hono-openapi limitation … explicit and
  auditable." That premise is now disproven — the cast is removable cruft, not a limitation. The
  position should be corrected (the ceremony's other steps still stand; only the cast claim falls).

Low priority — no runtime effect, taste/cleanliness only. Confirmed via source + `tsc`, so it's a
real cleanup, not a hunch.

## Research grounding

**Source**: `.research/analysis/briefs/stack-library-gap-audit-landscape.md` (slug: `stack-library-gap-audit`); attestation `.research/attestation/hono-src-4-12-8.md`.

Adversarially verified against Hono v4.12.12 + our routes (casts stripped, tsc passed): the `as never` casts are redundant. Cleanup opportunity + a correction to the route-handler-ceremony position's premise.

## Folded in (2026-12-01)

These were separate backlog items covering the same ground. Each is withdrawn with this item named as the reason and keeps its full text under `.work/closed/`.

- **Creator Routes — Candidates Handler Inline Type** (`7abd0vbd`). `apps/api/src/routes/creator.routes.ts` — candidates handler uses an inline `{ q?: string; limit: number }` type instead of referencing the inferred type from `CandidatesQuerySchema`. Pattern drift from the surrounding routes which consistently reference the schema-inferred type. Align for readability and single-source-of-truth. P3 — low priority. Land during next creator-routes touch. *Triage:* Exactly the cast pattern xtemv465 removes repo-wide. No separate item needed.
- **Creator Routes — Consider `createFactory()` for Typed Middleware Composition** (`gp5zm69t`). Optional migration from `new Hono<AuthEnv>()` with mixed `optionalAuth`/`requireAuth` middleware to `createFactory()` for typed middleware composition. Current approach works; `createFactory()` would give tighter type inference on middleware-added vars. Low effort, fully optional. Land only if other creator-routes work touches the route construction pattern. P3 — low priority, fully optional. *Triage:* Self-described 'fully optional'. Only worth doing inside the route-typing cleanup; otherwise drop.

## Acceptance

- A1. All vestigial `c.req.valid("..." as never) as T` casts across `apps/api/src/routes/*.routes.ts` are removed where Hono's `validator()` inference already supplies the typed value (including the candidates handler inline type in `creator.routes.ts`), with behavior unchanged and `@snc/api` typecheck + unit tests green.
- A2. `.research/analysis/positions/route-handler-ceremony.md` is updated to correct the disproven `c.req.valid(... as never)` Hono-OpenAPI limitation claim (without citing any `.work/` paths), and `doc-links` / `platform-lint` pass cleanly.
