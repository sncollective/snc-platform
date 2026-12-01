---
id: "0z0yqk2f-repair-the-dangling-docker-buildx-symlink-on-the-dev-host"
title: "Repair the dangling Docker buildx symlink on the dev host"
created: "2026-12-01T06:26:02Z"
updated: "2026-12-01T06:26:04Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

On the dev host, `~/.docker/buildx` is a symbolic link to
`/home/agent/projects/.docker/buildx`, and that target does not exist. Any `docker build`
that goes through buildx fails with `ERROR: mkdir /home/agent/.docker/buildx: file exists`.

This broke `bun scripts/build-template-worker.ts`, which the press and template
integration tests need. On 2026-11-30 the image was built anyway by pointing buildx at a
scratch config directory for that one build (`BUILDX_CONFIG`), so the integration suite
passes today; the next plain `docker build` on this host will fail the same way.

The link lives outside this repository (home directory and the fleet root), so an agent
working in this project did not change it. Either recreate the target directory or
replace the link with a real directory:

```
mkdir -p /home/agent/projects/.docker/buildx
# or
rm ~/.docker/buildx && mkdir ~/.docker/buildx
```

## Done when

- `bun scripts/build-template-worker.ts` completes on the dev host with no
  `BUILDX_CONFIG` override.

## Evidence

- `ls -la ~/.docker` on 2026-11-30: `buildx -> /home/agent/projects/.docker/buildx`,
  reported by `file` as a broken symbolic link (link dated 2026-07-15).
- Image built with the override: `snc-template-worker:provision-mx4b68r0`.
