---
id: "0swz97hx-page-metadata-for-auth-manage-admin-and-governance-routes"
title: "Page metadata for auth, manage, admin and governance routes"
created: "2026-12-01T07:41:38Z"
updated: "2026-12-09T16:40:02Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["design-system"]
surfaces: ["ui"]
---
## Intent

Routes with missing or static page metadata.

Source: the April 2026 refactor-scan findings batch (`n7d9caav`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- Six auth and utility routes have no description or Open Graph tags.
- Four of five manage and admin routes have no `head()`.
- `apps/web/src/routes/governance/projects_.$projectSlug.tsx:29`: static title.
- No `ItemList` structured data on list pages.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
