---
id: "s60efd9b-provision-clamd-lxc-container-and-enable-storage-s-nc-org-isolated-media-origin-before-public-creator-uploads"
title: "Provision clamd LXC/container and enable storage.s-nc.org isolated media origin before public creator uploads"
created: "2026-12-29T01:18:04Z"
updated: "2026-12-29T01:18:04Z"
workflow: "operator"
stage: "waiting"
kind: "task"
domain: "content"
---
## What

Before enabling public creator uploads, provision an internal `clamd` instance (1–1.5 GB RAM, `freshclam` enabled, `StreamMaxLength >= CLAMAV_MAX_SCAN_BYTES`, internal VLAN only) and configure the `storage.s-nc.org` isolated raw-media serving origin in DNS, Caddy (`deploy/Caddyfile.prod.example`), and production environment variables (`CLAMAV_HOST`, `MEDIA_ORIGIN_URL`).

## Done when

- `clamd` is running on the private VLAN with `StreamMaxLength >= CLAMAV_MAX_SCAN_BYTES` and `CLAMAV_HOST` configured in production API env.
- `storage.s-nc.org` DNS record + Caddy site block from `deploy/Caddyfile.prod.example` are active, `MEDIA_ORIGIN_URL=https://storage.s-nc.org` is set in both API and Web SSR production envs, and a live `GET /api/content/:id/media` + `<track>` playback check verifies `302` redirect with `nosniff`, sandbox CSP, and single-owner CORS.
- `docs/ops/compliance-control-register.md` `CTL-INP-05` row is updated with live verification date.
