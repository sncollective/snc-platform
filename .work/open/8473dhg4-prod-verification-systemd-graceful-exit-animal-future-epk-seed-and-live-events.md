---
id: "8473dhg4-prod-verification-systemd-graceful-exit-animal-future-epk-seed-and-live-events"
title: "Prod verification: systemd graceful exit, Animal Future EPK seed, and live events"
created: "2026-12-01T01:06:15Z"
updated: "2026-12-01T01:06:15Z"
workflow: "operator"
kind: "task"
stage: "waiting"
---
## What

Run the remaining host-lifecycle, Animal Future press-seed, and public-event checks on the deployed environment.

### systemd graceful exit

- On the production user-station host, run `systemctl restart snc-api`.
- Confirm the restart completes within approximately 35 seconds without hanging.
- Confirm no pg-boss lock leftovers remain after restart.

### Animal Future creator press / EPK seed

1. Apply migration `0033`, which adds `creator_press_configs`.
2. Run `apps/api/src/scripts/seed-press.ts` against the real Animal Future creator in the target environment. The development seed is not sufficient because Animal Future is absent from the local sandbox database.
3. Confirm `content.enabled` is true and `press@s-nc.org` is live.
4. Open `/creators/animalfuture/press` and confirm the public EPK renders.
5. Open `/press/releases/the-illusionist` and confirm the release one-sheet renders.
6. Download both `one-pager.pdf` and `one-sheet.pdf` successfully.
7. Check OG tags through a real share-preview resolution.
8. Add press photos through the manage editor once the shoot set is delivered; until then, confirm the page degrades gracefully with the photo slots empty.

### Upcoming live events

- Confirm the Animal Future 2026-04-24 event row appears in `GET /api/events/upcoming` and renders in the landing page `Coming Up` section. See `docs/animal-future-live-show-2026-04-24.md`.

## Done when

- `systemctl restart snc-api` finishes within the approximately 35-second budget and leaves no pg-boss locks.
- Migration `0033` and the real Animal Future seed complete; both public press routes render, both PDFs download, OG previews resolve, `content.enabled` and the press contact are correct, and empty-photo degradation is acceptable pending the shoot set.
- The Animal Future event is returned by the upcoming-events API and visibly rendered in the landing Coming Up section.
- Any failed production-only check generates a linked follow-up rather than being treated as covered by development evidence.

## Evidence

Consolidated from `.work.legacy-staging/active/release-0.4.0.md` §Prod verification (`systemd-graceful-exit` and `Creator press / EPK page`) and `.work.legacy-staging/releases/0.3.0/release-0.3.0.md` §Prod verification (`landing-page-redesign coming-up section`).
