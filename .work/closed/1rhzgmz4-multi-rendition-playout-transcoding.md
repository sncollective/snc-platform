---
id: "1rhzgmz4-multi-rendition-playout-transcoding"
title: "Multi-Rendition Playout Transcoding"
created: "2026-12-01T01:08:36Z"
updated: "2026-12-01T07:34:37Z"
workflow: "dev"
stage: "withdrawn"
domain: ["streaming","content"]
---
Currently skipped: Liquidsoap re-encodes source files to FLV/RTMP on the fly regardless of uploaded MP4 renditions, making intermediary renditions redundant for the playout path. Multi-rendition transcoding for playout only becomes relevant if serving HLS directly from S3 (bypassing Liquidsoap) or adding ABR adaptive bitrate playback.

Only revisit if the playout delivery model changes to direct S3 HLS serving or ABR is prioritized.
