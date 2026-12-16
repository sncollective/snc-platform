---
id: "grc1hgaw-provision-and-empirically-size-private-debian-lxc-photo-treatment-worker"
title: "Provision and empirically size private Debian LXC photo-treatment worker"
created: "2026-12-16T23:00:32Z"
updated: "2026-12-16T23:00:55Z"
workflow: "operator"
stage: "waiting"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "task"
depends_on: ["8e7gpgvk-photo-treatment-pg-boss-queues-lan-worker-bridge-garage-s3-layer-storage-and-api-routes"]
---
## What

Provision, deploy, and empirically size the private-LAN Debian LXC photo-treatment worker running `workers/photo-treatment/Dockerfile` (with `PHOTO_STRICT_NATIVE_ENGINES=1`, pre-baked SHA-256-pinned `fast-union` weights, native `didder`/`gmic`/`gimp-console`, and host-shared `PHOTO_WORKER_LOCK_PATH`) once Child 3's LAN bridge contract is ready, and close the empirical residual checks that cannot run in weight-free CI:

1. Build and run the digest-pinned `workers/photo-treatment/Dockerfile` on the private LAN Debian LXC (`4 vCPU / 4 GB physical RAM / 10 GB disk` for `fast-union`, or `12 GB physical RAM` if enabling opt-in `union` with arena-bounded `birefnet-general-lite`).
2. Verify LAN bridge mutual auth, health check, `max_active_jobs = 1` serialization, and zero DB/root-S3 credentials on the LXC host.
3. Run live `VmHWM` peak-RSS and wall-time measurements on real Animal Future stage, promo (`FullBand1.jpg`), and **blanket-heavy pet photos** (closing Child 2's recorded residual on `pet` + `fast-union` blanket saliency), confirming peak RSS stays safely within physical RAM without swap and native `didder`/`gmic`/`gimp-console` outputs match Sheets 1–2.
4. *(Optional, O5 gate)* If enabling `detector-first` (`RF-DETR-base`, `OWLv2`, `SAM 2.1`, `ViTMatte-small`) weights in the LXC image beyond the default `fast-union` manifest, ensure their raw primary `LICENSE` and dataset-terms cards are committed to `.research/` first per Opus R2 O5.

## Done when

- Private Debian LXC photo-treatment worker is live, passes health checks from the API host over the private LAN bridge, and executes `photo/segment` + `photo/treat` end-to-end with native `didder`, `gmic`, and `gimp-console` (`PHOTO_STRICT_NATIVE_ENGINES=1`).
- Live `VmHWM` peak RSS is recorded under physical RAM ceiling for the target LXC profile, and blanket-heavy `pet` photo behavior under `fast-union` (or O5-cleared `detector-first`) is empirically confirmed acceptable and noted in `## Resolution`.
