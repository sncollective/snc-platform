---
id: "wvh2nxjq-public-emissions-page-500s-for-logged-out-visitors"
title: "Public emissions page 500s for logged-out visitors"
created: "2026-12-01T01:07:40Z"
updated: "2026-12-01T07:37:50Z"
workflow: "dev"
tags: ["bug"]
stage: "withdrawn"
kind: "story"
domain: ["emissions","identity"]
---
`/emissions` (the public carbon-transparency page) SSR-fetches `/api/emissions/breakdown`,
which returns 401 without a session — the loader throws and the page renders a 500 instead
of the transparency data. Reproduced with the API freshly restarted (not env flake).

Fix direction: the breakdown endpoint should be public (transparency is the page's purpose)
or the route should degrade gracefully (summary without breakdown). Confirm intended
auth model before opening the endpoint.

## Resolution (2026-08-15, operator)

Not a bug — the emissions page is INTENTIONALLY DOWN pending a more robust ledger/
representation rebuild (operator decision). The 500 was the down-state leaking: web flag
defaulted on while the API endpoint stayed stakeholder-gated.

Mechanism now: `VITE_FEATURE_EMISSIONS=false` in ecosystem web env (matches web-staging's
existing matrix) + `FEATURE_EMISSIONS=false` in dev .env. Nav link hides; direct /emissions
renders the designed `ComingSoon` component; API routes unregistered. Auth model question is
moot — reads stay gated until the rebuild decides the transparency surface's shape.
Reopen when the ledger rebuild work starts.

## Evidence

- Legacy gate origin: found during public-screen inventory 2026-08-15
