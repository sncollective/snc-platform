---
id: "gp5zm69t-creator-routes-consider-createfactory-for-typed-middleware-composition"
title: "Creator Routes — Consider `createFactory()` for Typed Middleware Composition"
created: "2026-12-01T01:08:07Z"
updated: "2026-12-01T07:38:58Z"
workflow: "dev"
stage: "withdrawn"
domain: ["ops"]
---
Optional migration from `new Hono<AuthEnv>()` with mixed `optionalAuth`/`requireAuth` middleware to `createFactory()` for typed middleware composition. Current approach works; `createFactory()` would give tighter type inference on middleware-added vars. Low effort, fully optional. Land only if other creator-routes work touches the route construction pattern.

P3 — low priority, fully optional.
