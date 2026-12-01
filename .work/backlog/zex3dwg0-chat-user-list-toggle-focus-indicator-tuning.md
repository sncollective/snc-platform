---
id: "zex3dwg0-chat-user-list-toggle-focus-indicator-tuning"
title: "chat user-list toggle focus indicator tuning"
created: "2026-12-01T01:07:24Z"
updated: "2026-12-01T07:43:27Z"
workflow: "dev"
stage: "backlog"
domain: ["design-system"]
kind: "story"
---
The current inset outline (added 2026-04-21 to prevent clipping by .panel's overflow: hidden) sits flush against full-width button edges and reads a bit tight. Tune visually — candidates: background-color change on :focus-visible instead of an outline, or inner padding so the inset ring breathes, or switching .panel to overflow: clip so a standard offset outline works. Surfaced in /review of chat-presence 2026-04-21 (Finding: "Can't tab to Show users" resolved, polish remains).
