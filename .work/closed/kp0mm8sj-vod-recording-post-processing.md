---
id: "kp0mm8sj-vod-recording-post-processing"
title: "VOD Recording Post-Processing"
created: "2026-12-01T01:08:55Z"
updated: "2026-12-01T07:34:07Z"
workflow: "dev"
stage: "withdrawn"
domain: ["content","streaming"]
---
s-nc.tv Phase 7 integration point. SRS DVR records the live stream as FLV; a job queue entry picks up the file, runs `ffmpeg -c copy` to remux to MP4 with faststart, then uploads the result to Garage S3. Uses the same FFmpeg service and job queue as content upload processing.

Blocked on s-nc.tv Phase 5 playout spike completing before this can be wired up.
