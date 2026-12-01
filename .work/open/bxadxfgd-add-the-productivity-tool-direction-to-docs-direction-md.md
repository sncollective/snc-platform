---
id: "bxadxfgd-add-the-productivity-tool-direction-to-docs-direction-md"
title: "Add the productivity-tool direction to docs/direction.md"
created: "2026-12-01T07:36:08Z"
updated: "2026-12-01T07:36:08Z"
workflow: "dev"
surfaces: ["docs"]
stage: "implementing"
kind: "story"
---
## Intent

The direction document leaves out one thing the platform is meant to be: a productivity
tool for the people who work in S/NC. That intent is why Seafile was wired to the
platform's accounts.

Caller: operator, 2026-12-01 ("we've talked about the platform as a productivity tool
which is why we wired seafile").

## Acceptance

- A1. `docs/direction.md` states the productivity-tool intent, names the Seafile
  single-sign-on wiring as what exists today, and lists what else belongs in it as
  undecided.
- A2. The doc-link check passes.
