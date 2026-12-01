---
id: "f5n7x2e3-vod-publish-flow"
title: "VOD Publish Flow"
created: "2026-12-01T01:08:43Z"
updated: "2026-12-01T07:34:09Z"
workflow: "dev"
stage: "withdrawn"
domain: ["streaming","content"]
---
Allow creators to publish a VOD recording to their content feed. Default visibility: `"subscribers"`. Flow: creator selects a processed recording from their recordings page, sets title/description/thumbnail, chooses visibility, and publishes — creating a `content` row linked to the recording. Scoped to Phase 7; depends on creator recordings management page and the content model unification (or at minimum a clean bridge between `playout_items` and the `content` feed).
