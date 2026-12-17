---
id: "rzec0bke-studio-landing-page-polish-and-content-details"
title: "Studio Landing Page Polish and Content Details"
created: "2026-12-01T01:08:44Z"
updated: "2026-12-01T07:43:16Z"
workflow: "dev"
stage: "backlog"
domain: ["studio"]
kind: "story"
---
Miscellaneous design, copy, and asset work for the `/studio` public marketing page, parked pending human-written/approved copy and studio photography from co-op members.

**Human-authorship boundary (operator direction, 2026-12-17):** all customer-facing marketing copy and visual assets (photos, portfolio samples, rates, gear list) on `/studio` must be human-written or explicitly human-approved before launch. The client interest intake form itself is split out and tracked independently in `0rtgd4b6` (`/studio/inquire`) so it can go live first.

- Align marketing page service lineup with what S/NC Studio actually offers today: **Recording**, **Mixing**, **Mastering**, **Audio / Podcast Production**, and **Live Field Recording (Audio & Video)** (drop placeholder Practice Space and Venue Hire sections — no space for those yet; deferred to `w2kabhcx` if space expands later)
- Embed or link cleanly to the shared `/studio/inquire` client interest form (`0rtgd4b6`)
- Nav link from platform already wired ("Studio" > external) — platform side is complete once role-based-nav Phase 1 ships
- Photo gallery component with real studio photography — reuse or extend existing image handling patterns
- Rate range / community-access / sliding-scale display — exact prices vs. "starting from" ranges
- Real equipment list structure — flat list vs. categorized (replacing placeholder generic gear)
- Audio / podcast production and live field recording (audio & video) showcase details (sample work, client/artist credits)
- Studio-specific testimonials/portfolio section
- Link session history (Phase 5) to carbon tracking script

## Folded in (2026-12-01)

These were separate backlog items covering the same ground. Each is withdrawn with this item named as the reason and keeps its full text under `.work/closed/`.

- **Studio Mobile-Optimized Gallery/Carousel** (`m795jy0f`). Mobile-optimized gallery or carousel component for studio photos on the `/studio` landing page. *Triage:* Studio family; one-sentence stub.
