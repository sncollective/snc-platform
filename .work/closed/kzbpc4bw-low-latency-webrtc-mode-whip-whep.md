---
id: "kzbpc4bw-low-latency-webrtc-mode-whip-whep"
title: "Low-Latency WebRTC Mode (WHIP/WHEP)"
created: "2026-12-01T01:08:36Z"
updated: "2026-12-01T07:34:42Z"
workflow: "dev"
stage: "withdrawn"
domain: ["streaming"]
---
Upgrade the live stream delivery path from HLS to WebRTC using SRS WHIP (ingest) and WHEP (playback) for sub-second latency. Enables interactive features that require tight viewer-broadcaster synchrony (live Q&A, real-time viewer reactions visible to the broadcaster). Vidstack supports WHEP natively. Current HLS latency (~5-15s) is acceptable for most content; WebRTC is a future upgrade when interactive latency becomes a product priority.
