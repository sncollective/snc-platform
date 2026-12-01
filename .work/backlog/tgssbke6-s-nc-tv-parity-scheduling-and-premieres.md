---
id: "tgssbke6-s-nc-tv-parity-scheduling-and-premieres"
title: "S/NC TV parity: scheduling and premieres"
created: "2026-12-01T07:34:30Z"
updated: "2026-12-01T07:34:30Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["streaming","calendar"]
---
## Intent

The goal for S/NC TV is to reach parity with YouTube and Twitch, so that S/NC is the first-class destination rather than the simulcasts (`docs/direction.md`). This theme is the part of parity that lets a creator announce a stream ahead of time and lets a viewer see what is on and what is coming: a programme guide, scheduled streams and premieres.

Horizon: **Next**. This item is parked direction, not a commitment to build. It
replaces 3 separate backlog ideas so the direction is kept in one place.

## State today

Nothing here is built. It touches the calendar, which is core for the landing page, so a schedule that feeds the landing page may come sooner than the rest.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Programming Schedule / EPG** (`7q58x9ve`; built so far: no). Time-slot-based scheduling for playout channels — `schedule` table, programming grid UI, and EPG (Electronic Program Guide) output. Enables an admin to assign playout content to time slots (e.g., "S/NC Classics plays jazz on …
- **Stream Scheduling** (`hkeg3fet`; built so far: no). A `stream_schedule` table and CRUD endpoints for creators to pre-announce upcoming live streams with a start time. Schedule entries display on the creator's channel page and feed into the programming grid. Lower priority than …
- **Premieres** (`csg3rem2`; built so far: no). Scheduled VOD playback with live chat — a creator schedules a previously recorded video to "premiere" at a specific time, appearing as a live event to viewers who can watch together and chat in real time. The playout system …

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
