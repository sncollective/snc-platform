---
id: "1dh5g6g5-fullscreen-chat-overlay"
title: "Fullscreen Chat Overlay"
created: "2026-12-01T01:08:35Z"
updated: "2026-12-01T07:34:30Z"
workflow: "dev"
stage: "withdrawn"
domain: ["streaming","design-system"]
---
Slide-in chat panel when the browser is in fullscreen mode on the live page. Deferred from the live page viewer layout release. Requires portaling the chat panel into Vidstack's fullscreen container or wrapping with a custom fullscreen implementation that keeps the React tree intact. Currently chat is inaccessible once the viewer enters fullscreen.
