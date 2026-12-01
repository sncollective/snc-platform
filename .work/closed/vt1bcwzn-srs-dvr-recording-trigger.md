---
id: "vt1bcwzn-srs-dvr-recording-trigger"
title: "SRS DVR Recording Trigger"
created: "2026-12-01T01:08:40Z"
updated: "2026-12-01T07:34:06Z"
workflow: "dev"
stage: "withdrawn"
domain: ["streaming"]
---
Configure SRS DVR to start FLV recording triggered by the `on_publish` callback (depends on Phase 4 callback infrastructure, which shipped). SRS native DVR writes the live stream to disk as FLV when a creator starts publishing. The FLV output is the input for the post-processing pipeline (remux → S3 upload) which handles the rest of the recording lifecycle.
