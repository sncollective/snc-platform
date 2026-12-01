---
id: "w2kabhcx-studio-booking-beyond-inquiries"
title: "Studio booking beyond inquiries"
created: "2026-12-01T07:34:56Z"
updated: "2026-12-01T07:34:56Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["studio"]
---
## Intent

The recording studio needs a marketing site and a contact form for booking inquiries (`docs/direction.md`); that much is the current scope and is shipped. This theme holds the phases planned after it: a booking request system, shared availability, retainers and session history.

Horizon: **Later**. This item is parked direction, not a commitment to build. It
replaces 4 separate backlog ideas so the direction is kept in one place.

## State today

The landing page and inquiry form shipped in a leaner form, with inquiries going by email. Polish of that page is tracked separately and is not part of this theme.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Studio Booking Request System (Phase 2)** (`g5pe5jgt`; built so far: partly). Authenticated booking request flow for studio sessions. - Authenticated booking request form (extends existing service booking pattern) - Request includes: service type, preferred dates, session details, notes - Co-op member …
- **Studio Shared Calendar and Availability (Phase 3)** (`vb5vttwb`; built so far: no). Shared calendar showing booked and available time blocks across all space types. - Calendar view showing booked/available time blocks across all space types - Mutual exclusivity enforcement (one physical space, many use types) - …
- **Studio Subscriptions and Retainers (Phase 4)** (`p29med6s`; built so far: no). Recurring billing for podcast retainers and practice space memberships. - Podcast retainer subscriptions (recurring billing via Stripe) - Practice space memberships - Integration with existing subscription infrastructure
- **Studio Session History and Reporting (Phase 5)** (`wppcmdxq`; built so far: no). Past session log and usage reporting for clients and co-op members. - Past session log for clients and co-op members - Ties into studio carbon emissions tracking (scripts/track-studio-carbon.py) - Usage reports for cooperative …

- **Store booking inquiries and list them for stakeholders** (residue of the shipped phase 1, item `agvymvqg`). The inquiry form emails the studio and keeps no record; a stored inquiry and a stakeholder list were the part of phase 1 that did not ship.

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
