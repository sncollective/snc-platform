---
id: "08qy0827-bearer-token-auth-for-native-apps"
title: "Bearer Token Auth for Native Apps"
created: "2026-12-01T01:06:54Z"
updated: "2026-12-01T07:42:36Z"
workflow: "dev"
stage: "backlog"
domain: ["identity"]
kind: "feature"
---
Enable Better Auth token-based auth alongside session cookies. Prerequisite for all mobile and TV app development. Session cookies are the current auth mechanism; native apps (iOS, Android, TV clients) need a stateless bearer token alternative since they cannot share a browser cookie jar.

Research in `.research/analysis/briefs/multi-platform-strategy.md` under the Auth Token Support section has prior exploration on this. The Better Auth JWT plugin (`better-auth/plugins/jwt`) is already installed and may provide a direct path — verify whether it satisfies the native app use case before designing a custom token mechanism.
