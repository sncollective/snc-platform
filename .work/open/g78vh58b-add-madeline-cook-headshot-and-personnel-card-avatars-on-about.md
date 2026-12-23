---
id: "g78vh58b-add-madeline-cook-headshot-and-personnel-card-avatars-on-about"
title: "Add Madeline Cook headshot and Personnel card avatars on /about"
created: "2026-12-23T22:55:39Z"
updated: "2026-12-23T22:55:39Z"
tags: ["review"]
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
---
## Context

On `/about`, the Personnel section lists S/NC's three co-founders and board of directors (Kevin Cook, Doug Wooldridge, Madeline Cook), with Madeline's expandable bio already live. The operator provided Madeline's headshot in `.memory/scratchpad/9100.jpeg` (936×955 JPEG) and chose to show circular avatars in every Personnel card header — Madeline's portrait plus subtle initials placeholders (`KC`, `DW`) for Kevin and Doug until their photos arrive — targeted for `0.5.0`.

## Scope

- `apps/web/public/images/team/madeline-cook.webp` and `apps/web/public/images/team/madeline-cook.jpg` (EXIF-stripped, centered square-cropped, web-optimized from `.memory/scratchpad/9100.jpeg`)
- `apps/web/src/routes/about.tsx`
- `apps/web/src/routes/about.module.css`
- `apps/web/tests/unit/routes/about.test.tsx`

## Acceptance

- **A1 — Optimized static team portrait asset:**
  - Generate EXIF-stripped, upright, centered square `512×512` web assets at `apps/web/public/images/team/madeline-cook.webp` and `apps/web/public/images/team/madeline-cook.jpg` from `.memory/scratchpad/9100.jpeg` (preserving full head/smile framing, no clipping, reasonable web file size).
- **A2 — Consistent avatar headers across all three Personnel cards (`apps/web/src/routes/about.tsx`, `about.module.css`):**
  - Extend `BoardMember` with an optional `avatar?: { readonly webp: string; readonly jpg: string; readonly alt: string }` (or equivalent typed shape). Populate Madeline Cook's entry with `/images/team/madeline-cook.webp`, `/images/team/madeline-cook.jpg`, and descriptive `alt="Madeline Cook"`.
  - Render a circular avatar (`56px` on mobile, `64px` at `>= 640px`, `border-radius: 50%`, `flex-shrink: 0`) beside the member's name and role in a `.personHeader` row on every card.
  - When `member.avatar` is present, render `<picture>` (`<source type="image/webp">` + `<img>` with explicit `width={64} height={64}`, `loading="lazy"`, `decoding="async"`, `object-fit: cover; object-position: center 20%`).
  - When `member.avatar` is absent (Kevin Cook, Doug Wooldridge), render a matching circular initials monogram using `getInitials(member.name)` from `../lib/format.js` (`KC`, `DW`) marked `aria-hidden="true"` so screen readers do not announce redundant initials before the name.
  - Keep all colors strictly semantic (`var(--color-*)` tokens only, matching `creator-card.module.css` conventions; `color-leaks.test.ts` passes in both modes). Keep Madeline's expandable bio full-width below the header row with zero copy changes.
- **A3 — Unit tests & visual verification:**
  - Update `apps/web/tests/unit/routes/about.test.tsx` to verify Madeline's portrait `<img>` (`alt="Madeline Cook"`, `/images/team/madeline-cook.jpg`, `width`/`height`/`decoding`/`loading`) and `<source>` (`/images/team/madeline-cook.webp`), initials placeholders (`KC`, `DW`) with `aria-hidden="true"` on Kevin and Doug's cards, and unchanged bio expand/collapse behavior.
  - Run `@snc/web` unit tests (including `about.test.tsx` and `color-leaks.test.ts`), `@snc/web typecheck`, and `bun run --filter @snc/web build`.
  - Capture live `/about` screenshots at desktop (1280px) and mobile (390px) in dark and light modes (collapsed + Madeline's bio expanded) and verify visually via a vision-capable cold cross-family closing reviewer.
