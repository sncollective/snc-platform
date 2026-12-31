---
id: "ds3a9dap-admin-management-for-studio-portfolio-releases-and-gallery-photos"
title: "Admin management for Studio portfolio releases and gallery photos"
created: "2026-12-31T16:40:10Z"
updated: "2026-12-31T16:40:10Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["studio"]
---
Replace the static `STUDIO_SELECTED_WORK` and `STUDIO_PHOTO_SLIDES` arrays in `apps/web/src/components/studio/studio-page-content.ts` with structured admin-managed records once S/NC Studio and S/NC Records outgrow occasional Git edits.

## Why park this now
- Today `/studio` holds one upcoming release (*Survived By*, `SNCR-007-LP`) and placeholder photo slots, while static editorial copy is cleanly isolated in Git (`studio-page-content.ts`, `about-copy.ts`, `emissions-copy.ts`, `landing-copy.ts`, `founder-copy.ts`, `launch-landing-copy.ts`).
- Building a full CMS for institutional prose is premature while a small founding team edits prose occasionally, and Git keeps audit history + Demo preview for free.
- Structured, repeatable catalog items (releases, album artwork, studio room photos, credits, upcoming vs. released status) are the first surface where admin CRUD pays off — especially when non-dev co-op members (e.g. Madeline or Doug) want to add new sessions, releases, or photos without editing code.

## Trigger to promote
Promote when Studio/Records has ~3-5+ active/past releases to showcase, or when non-developer co-op members want self-serve updates to Selected Work, Studio photos, or the gear list.

## Context & natural seams
- Reuse the existing image upload pipeline for square release covers and studio room photos.
- Consider a shared `releases` record (artist/creator link, title, status `upcoming` | `released`, release date/window, format, catalog number, cover art, credits, `recordedAtStudio` flag) that can feed both `/studio` Selected Work and artist `/creators/$handle` discographies or future S/NC Records catalog views without duplicating metadata.
- Keep page layout and institutional/legal prose in Git unless non-dev editing demand later justifies editorial copy overrides.
