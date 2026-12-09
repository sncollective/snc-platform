# scoped-editorial-adapter-bundles

Keep one editorial UI/service contract and inject admin vs creator scope at the route/client/mount boundary.

## When to use
The same queue/content-pool workflow is exposed to admins and creators with different auth gates, base paths, SSE topics, capabilities. Don't fork the UI; inject scope.

## Instances
- `apps/api/src/routes/playout-channels.routes.ts:228` — admin routes call shared orchestrator behind `requireRole("admin")`.
- `apps/api/src/routes/creator-playout.routes.ts:53,84` — creator surface mirrors same ops behind `requireCreatorChannelPermission("manageStreaming")`.
- `apps/web/src/lib/playout-channel-api.ts` — `createPlayoutChannelApi(basePath)` builds the shared queue/content-pool client; `playout-channels.ts` (admin) and `creator-playout-channels.ts` (creator) are its named exports under `/api/playout/channels` and `/api/creator/playout/channels`, so the two clients cannot drift.
- `apps/web/src/components/playout/editorial-api.tsx` — `EditorialApi` is the client contract (`PlayoutChannelApi`); admin/creator bundles inject it at the mount.

## Anti-patterns
Don't let a missing provider fall back to admin APIs; don't fork the whole surface when only auth/base-path/topic/capabilities differ; don't hide scope checks only in the UI.
