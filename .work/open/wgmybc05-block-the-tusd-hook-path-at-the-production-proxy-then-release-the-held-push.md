---
id: "wgmybc05-block-the-tusd-hook-path-at-the-production-proxy-then-release-the-held-push"
title: "Block the tusd hook path at the production proxy, then release the held push"
created: "2026-12-01T06:17:21Z"
updated: "2026-12-01T06:17:23Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

Stop production from serving `POST /api/tusd/hooks` to the public internet, so the fix
for that endpoint can be pushed to the public repository without advertising an open hole.

**Why this comes first.** Until the repaired API is deployed, the production hook endpoint
accepts a forged call from any signed-in user and will copy or delete the storage object
the call names. This was reproduced against real PostgreSQL and Garage on the unrepaired
code. It does not depend on tusd being deployed: the route is part of the API, and the
example Caddy configuration proxies all of `/api/*`. Whether the live production proxy
exposes the path has not been checked by an agent.

The repair is commit `5a28dbf4` on local `main`. Its commit message describes the hole,
and the repository is public, so **the push is held** until this task is resolved. Local
`main` is ahead of `origin/main` and nothing has been pushed.

**The change.** In the production Caddyfile, refuse the hook path in each site block that
proxies `/api/*` (both `s-nc.org` and `s-nc.tv` in the example layout):

```
handle /api/tusd/* {
	respond 404
}
```

tusd reaches the API directly on its host address, not through Caddy, so this does not
affect resumable uploads once tusd is deployed. The snippet has not been run by an agent;
check it with `caddy validate` before reloading.

**Either route resolves the hold.** Blocking the path at the proxy is the quick one.
Deploying the repaired API with `TUSD_HOOK_SECRET` set (see the tusd production deploy
task) also closes the hole, because production then refuses every hook call that lacks
the secret.

## Done when

- From outside the production network, `POST https://s-nc.org/api/tusd/hooks` returns 404
  (and the same on every other hostname that proxies `/api/*`), **or** the repaired API is
  deployed with `TUSD_HOOK_SECRET` set and the same request returns 403.
- The coordinator has been told the hold is released, so `main` can be pushed.

## Evidence

- `apps/api/tests/integration/tusd-hook-authorization.test.ts` fails 2 of 3 on the
  unrepaired route: a non-member's upload replaced another creator's media object, and a
  hook naming an existing object deleted it.
- `deploy/Caddyfile.prod.example` proxies `/api/*` to the API in both site blocks.
