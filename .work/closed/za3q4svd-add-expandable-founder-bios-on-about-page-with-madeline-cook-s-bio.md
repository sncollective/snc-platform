---
id: "za3q4svd-add-expandable-founder-bios-on-about-page-with-madeline-cook-s-bio"
title: "Add expandable founder bios on About page with Madeline Cook's bio"
created: "2026-12-21T21:40:54Z"
updated: "2026-12-21T21:46:44Z"
surfaces: ["ui"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
---
## Intent

Add expandable/collapsible founder bios to the Personnel cards on `/about`, update Madeline Cook's role to include Studio in her manager parenthetical, and publish Madeline's operator-authored bio so `/about` stays scannable while accommodating partial bios cleanly (Kevin and Doug's bios and headshots remain TBD).

## Acceptance

- **A1 — Role update:** On `/about` (`apps/web/src/routes/about.tsx`), Madeline Cook's role reads `Manager (Studio, Business, Press, and Booking), Artists and Repertoire`.
- **A2 — Expandable bio disclosure:** `BoardMember` supports optional `bio` paragraphs and optional `contact` (`label` + `email`). When a member has a bio, their card renders an accessible expand/collapse control built on `CollapsibleRoot` / `CollapsibleTrigger` / `CollapsibleContent` / `CollapsibleIndicator` (`apps/web/src/components/ui/collapsible.tsx`), collapsed by default, toggling between `Read bio` and `Hide bio` (with accessible name including the member's name, e.g. `Read bio for Madeline Cook`). Members without a bio render no toggle or empty placeholder.
- **A3 — Madeline's bio verbatim:** Expanding Madeline Cook's card displays her verbatim three-paragraph bio and a clickable `mailto:booking@s-nc.org` contact line (`Contact Madeline at booking@s-nc.org.`). All styling uses semantic design tokens (passes `color-leaks.test.ts`), and `about.tsx` avoids a nested `<main>` landmark inside `__root.tsx`'s `<main id="main-content">`.
- **A4 — Verification:** Unit tests in `apps/web/tests/unit/routes/about.test.tsx` cover default collapsed state, expanding and collapsing Madeline's bio, verbatim copy + `mailto:booking@s-nc.org` link, updated role text, absence of toggles for Kevin/Doug, and no nested `<main>`. `tests`, `platform-lint`, and `doc-links` pass, and `/about` is visually verified (collapsed + expanded, desktop + mobile) on the dev server.

## Boundaries

- Full-mode `/about` page only (`apps/web/src/routes/about.tsx`, `apps/web/src/routes/about.module.css`, and `apps/web/tests/unit/routes/about.test.tsx`); minimal launch mode continues redirecting `/about` to `/`.
- Do not modify shared `apps/web/src/components/ui/collapsible.tsx` or backend/E2E files.
