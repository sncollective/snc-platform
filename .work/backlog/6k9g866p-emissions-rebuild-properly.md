---
id: "6k9g866p-emissions-rebuild-properly"
title: "Emissions: rebuild properly"
created: "2026-12-01T07:35:02Z"
updated: "2026-12-01T07:35:02Z"
workflow: "dev"
stage: "backlog"
kind: "epic"
domain: ["emissions"]
---
## Intent

The emissions page was taken down because it was not built well, and it will be rebuilt properly (`docs/direction.md`). The ideas folded in here were written to extend the earlier ledger; treat them as a list of what the rebuild should eventually cover, not as steps to run against the old design.

Horizon: **Later**. This item is parked direction, not a commitment to build. It
replaces 11 separate backlog ideas so the direction is kept in one place.

## State today

A database, API and admin layer for the old ledger still exist alongside scripts and JSON files; the rebuild decides what of that survives.

## Ideas folded in

Each idea below was its own backlog item until 2026-12-01. Its full text is retained under
`.work/closed/` (withdrawn, with this item named as the reason); read it there before
designing that part.

- **Emissions Calculation Engine** (`8mrbx3dj`; built so far: no). Implement the server-side calculation service at `apps/api/src/services/emissions-calc.ts`. Methods to implement: - `token-type-estimate` — per-token-type Wh factors multiplied by grid intensity - `studio-hour-estimate` — …
- **Emissions Data Migration** (`3qk1d9rx`; built so far: no). Migrate historical emissions data from the JSON flat-file format into the platform database. Read `docs/emissions/data/2026.json` (and future year files). Write a migration script that parses the JSON and inserts records via POST …
- **Emissions Admin Tooling** (`36exxexa`; built so far: partly). Admin UI for managing emissions entries, offsets, and integrations. - List/filter/search entries, reusing GET `/breakdown` data - Add entry form: manual entry or calculated — select method, enter inputs, compute co2Kg - Add …
- **Emissions Public Transparency Page** (`zxnxae49`; built so far: partly). Public-facing `/emissions` route on the web app displaying the organisation's carbon footprint. - Summary stats: total co2Kg, offsets, net - Monthly chart showing breakdown over time - Breakdown by scope and category
- **Emissions CI-Based Automated Monthly Logging** (`tzdks8yt`; built so far: no; first recorded 2026-03-25). Automate monthly emissions logging via CI pipeline so entries are captured without manual intervention. Migrated from feature backlog 2026-03-25.
- **Emissions Reduction Goals and Progress Tracking** (`5v0wxrnv`; built so far: no; first recorded 2026-03-25). Surface reduction goals and track progress toward them in the platform emissions UI. Migrated from feature backlog 2026-03-25.
- **Emissions Scope 3 Merch Manufacturing and Shipping Tracking** (`zg7t9gey`; built so far: no; first recorded 2026-03-25). Track Scope 3 emissions from merch manufacturing and shipping using Shopify order data. Migrated from feature backlog 2026-03-25.
- **Emissions Streaming Transcoding and Delivery Carbon Accounting** (`b4v8jmvg`; built so far: no; first recorded 2026-03-25). Account for carbon emissions from live and VOD streaming transcoding and delivery (CDN, compute). Cross-cutting with the streaming domain. Migrated from feature backlog 2026-03-25. The concrete first implementing step: extend the …
- **Emissions JSON Files and Scripts Deprecation** (`bk44ytmc`; built so far: n/a). Retire the flat-file emissions tracking layer once the platform UI is live. - Archive `docs/emissions/data/` — keep as historical reference, add deprecation notice - Archive `docs/emissions/studio-sessions.json` - Archive Python …
- **Emissions SBTi and B Corp Certification Pathways** (`cmm87y8k`; built so far: n/a; first recorded 2026-03-25). Research and implement what the platform needs to support SBTi (Science Based Targets initiative) and B Corp certification reporting requirements. Migrated from feature backlog 2026-03-25.
- **Emissions Date Handling Convention** (`yy6ktv8h`; built so far: n/a; first recorded 2026-03-25). Formalize the UTC vs local time convention for emission log dates: storage format, display conversion, and tracking script behavior. Migrated from feature backlog 2026-03-25.

## Before promoting

Decide which slice comes first and scope that slice as its own feature or story with
Acceptance; do not promote this whole theme at once. The order within S/NC TV parity and
the scope of interoperability are listed as undecided in `docs/direction.md`.

Caller: operator, 2026-12-01 (approved folding the Next and Later feature ideas into theme
items, on the condition that no intended direction is lost).
