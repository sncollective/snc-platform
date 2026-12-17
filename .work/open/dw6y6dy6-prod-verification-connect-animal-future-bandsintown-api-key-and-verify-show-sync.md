---
id: "dw6y6dy6-prod-verification-connect-animal-future-bandsintown-api-key-and-verify-show-sync"
title: "Prod verification: connect Animal Future Bandsintown API key and verify show sync"
created: "2026-12-17T18:10:58Z"
updated: "2026-12-17T18:10:58Z"
workflow: "operator"
stage: "waiting"
kind: "task"
depends_on: ["98jhcbsv-events-integration-pull-show-data-from-bandsintown-as-source-of-truth@done"]
---
## What

After the Bandsintown integration ships to demo/production, generate Animal Future's per-artist API key in **Bandsintown for Artists → Settings → General → Get API Key**, connect it under `/creators/animal-future/manage/calendar` (using `https://www.bandsintown.com/a/15532000-animal-future` or `id_15532000`), and verify live show sync across the Press page, Animal Future creator profile, and Landing "Coming Up".

## Done when

- Animal Future's Bandsintown connection validates and syncs cleanly in production without exposing the API key in responses or logs.
- Upcoming shows render accurately (correct local dates, venues, cities, ticket links, and "More on Bandsintown ↗" attribution) on `/creators/animal-future/press`, `/creators/animal-future`, and `/` ("Coming Up").
- Manual "Sync now" refreshes cached rows and cooldown/error states behave as expected.
