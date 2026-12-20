---
id: "373aqgz9-unified-public-and-role-scoped-calendar-with-audience-filters"
title: "Unified public and role-scoped calendar with audience filters"
created: "2026-12-20T06:03:16Z"
updated: "2026-12-20T06:03:16Z"
stage: "backlog"
domain: ["calendar","studio"]
---
Replace the `/calendar` -> `/governance/calendar` 301 redirect with a single role-aware `/calendar` view carrying toggleable scope filters so a user wearing multiple hats (creator project contributor/editor, co-op governance stakeholder, studio customer/founder, and public listener) can view and filter all permitted calendars in one place.

## Context & Scope Direction
- **Public layer (anonymous + logged-in):** Public events, shows, and upcoming releases — reachable without a login wall.
- **Creator-member layer (logged-in creator members):** Events and project milestones across all creators/projects the user belongs to (while `/creators/:id/manage/calendar` stays as the focused single-creator management screen).
- **Co-op governance layer (stakeholders):** Governance events and cooperative projects.
- **Studio booking layer (synergy with `w2kabhcx`):** Logged-in studio customers see open booking blocks and select them; founders see the full studio calendar.
