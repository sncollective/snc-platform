---
id: "6ecqs40s-creator-routes-verify-sociallinks-fallback-necessity"
title: "Creator Routes — Verify `socialLinks ?? []` Fallback Necessity"
created: "2026-12-01T01:08:08Z"
updated: "2026-12-09T21:03:22Z"
workflow: "dev"
stage: "withdrawn"
domain: ["creators"]
kind: "story"
---
`apps/api/src/routes/creator.routes.ts` — `socialLinks: profile.socialLinks ?? []` — the `?? []` fallback may be unnecessary if the Drizzle schema `.$type<SocialLink[]>()` annotation is paired with `DEFAULT '[]'` and `.notNull()` on the DB column. Verify both. If both are true, `?? []` is defensive but harmless; drop it for consistency with non-defensive reads elsewhere. If either is missing, the fallback is required and the schema may have drifted from intent.

P3 — low priority. Land during next creator-routes touch.
