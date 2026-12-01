---
id: "s8x25qet-s-nc-tv-parity-delivery-quality-renditions-captions-latency"
title: "S/NC TV parity: delivery quality (renditions, captions, latency)"
created: "2026-12-01T07:34:35Z"
updated: "2026-12-01T07:34:35Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["streaming","content"]
---
## Intent

The goal for S/NC TV is to reach parity with YouTube and Twitch, so that S/NC is the first-class destination rather than the simulcasts (`docs/direction.md`). This theme is the part of parity that covers how the video itself is delivered: adaptive bitrate renditions, higher resolutions, captions and subtitles, and low-latency playback.

Horizon: **Next**. This item is parked direction, not a commitment to build. It
replaces 6 separate backlog ideas so the direction is kept in one place.

## State today

Subtitle delivery to the player is partly built. The transcoding strategy idea is the decision the rendition ideas depend on.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **ABR Transcoding Strategy** (`krwpvgj1`; built so far: no). FFmpeg sidecar with VAAPI hardware encoding for adaptive bitrate (ABR) live stream delivery. Target hardware: Intel UHD 630 / i7-10700 CQP mode. Design should abstract the hwaccel backend for future GPU/arch support. Rendition …
- **Multi-Rendition Playout Transcoding** (`1rhzgmz4`; built so far: no). Currently skipped: Liquidsoap re-encodes source files to FLV/RTMP on the fly regardless of uploaded MP4 renditions, making intermediary renditions redundant for the playout path. Multi-rendition transcoding for playout only …
- **4K Rendition Support** (`stzjp1yp`; built so far: no). Add a 4K transcode profile to the playout content pipeline. Requires a new rendition entry in the transcode config (3840×2160 or 2160p), storage impact assessment for Garage S3, and Vidstack quality track configuration. Deferred …
- **Subtitle Delivery to Player** (`d03hnqyy`; built so far: partly). Deliver subtitle tracks extracted during Phase 5 playout ingest to the Vidstack player via WebVTT. Depends on subtitle tracks being stored during Phase 5 ingestion (already done). The wiring from stored WebVTT files to the …
- **Auto-Captions** (`21ehdfcs`; built so far: no). Speech-to-text on the live audio stream to generate real-time captions (accessibility) and searchable transcripts (discovery). Runs as a sidecar process consuming the SRS HLS output or a tapped audio stream, producing WebVTT …
- **Low-Latency WebRTC Mode (WHIP/WHEP)** (`kzbpc4bw`; built so far: no). Upgrade the live stream delivery path from HLS to WebRTC using SRS WHIP (ingest) and WHEP (playback) for sub-second latency. Enables interactive features that require tight viewer-broadcaster synchrony (live Q&A, real-time viewer …

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
