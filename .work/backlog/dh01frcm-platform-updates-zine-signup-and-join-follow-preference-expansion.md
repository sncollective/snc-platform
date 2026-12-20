---
id: "dh01frcm-platform-updates-zine-signup-and-join-follow-preference-expansion"
title: "Platform updates zine signup and /join follow preference expansion"
created: "2026-12-20T19:29:50Z"
updated: "2026-12-20T19:29:50Z"
stage: "backlog"
---
Surfaced during the 2026-12-20 operator copy pass on `/` and `/join/:handle`.

- Dedicated platform-updates / zine signup CTA on the landing page (the collective's editorial surface underneath individual creators, highlighting upcoming content across creators) routing visitors through signup/intake with explicit contact preferences.
- Dovetail `/join/:handle` into:
  - Optional checkbox to also join the general S/NC mailing list / zine updates.
  - Notification cadence/volume preference (what frequency of updates the subscriber wants).
  - Contact channel preference (email vs SMS).
  - Social-follow links as an alternative for visitors who do not want another platform account.
- Route the Studio inquiry "I would like to receive updates" opt-in flow into follower-account creation with the visitor's email pre-filled so they can choose their notification preferences directly.

Pointers: `apps/web/src/components/landing/hero-section.tsx`, `apps/web/src/routes/join/$handle.tsx`, `apps/web/src/components/studio/studio-inquiry-form.tsx`, `packages/shared/src/consent.ts`.
