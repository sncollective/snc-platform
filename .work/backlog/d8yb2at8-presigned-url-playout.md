---
id: "d8yb2at8-presigned-url-playout"
title: "Presigned URL Playout"
created: "2026-12-01T01:08:38Z"
updated: "2026-12-01T07:42:57Z"
workflow: "dev"
stage: "backlog"
domain: ["streaming"]
kind: "story"
---
Replace `s3://` URIs + AWS CLI with presigned HTTPS URLs + a custom `process:` protocol (curl) in Liquidsoap. This eliminates the AWS CLI dependency from the Liquidsoap image and removes credential passthrough to the player process. Requires a playlist refresh job (pg-boss cron) to handle URL expiry before the presigned window closes.

Design brief at `design/presigned-url-playout.md`. Only revisit if AWS CLI in the Liquidsoap image becomes a problem.
