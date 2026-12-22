---
id: "z8v6r666-redesign-studio-landing-page-first-pass-demo"
title: "Redesign Studio landing page first-pass demo"
created: "2026-12-22T18:24:44Z"
updated: "2026-12-22T18:25:44Z"
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["studio"]
---
# Redesign Studio landing page first-pass demo

## Intent

Build a first-pass Demo redesign of `/studio` for `0.5.0` that removes raw placeholder hourly pricing, places the Studio inquiry CTA at both the top and bottom of the page, introduces an accessible photo carousel (supporting real room photos with clean semantic-token placeholders until photos are added), adds a clearly marked TBD section for Doug Wooldridge's audio production philosophy paired with a session walkthrough strip, highlights selected work (*Animal Future — Survived By*), upgrades the equipment list to an expandable gear inventory, and keeps all editable studio copy/photos/gear centralized in one repo config module for fast swaps.

## Acceptance

- **A1 — Centralized studio content config (`apps/web/src/components/studio/studio-page-content.ts`):** Consolidate `/studio` hero copy, photo carousel slides (`id`, `title`, `caption`, `alt`, `src: string | null`), service cards (4 real S/NC services without raw dollar rates), pricing-approach note, Doug's TBD audio production philosophy block, 3-step *How a session works* strip, selected work credits (*Animal Future — Survived By*), categorized gear list, and compact studio team strip in one well-typed config module with zero em dashes in public copy and clear inline comments marking TBD copy/photo/gear swap points.
- **A2 — Hero with top Inquiry CTA & live free-demo note:** `/studio` loads `StudioConfigResponse` from `GET /api/studio/config` in its route loader (`try/catch` fallback `{ freeDemoEnabled: true }`). `StudioHero` renders `<h1>S/NC Studio</h1>`, Northern Colorado positioning copy, a primary **Submit a Studio inquiry** link to `/studio/inquire`, and (when `freeDemoEnabled` is `true`) a calm note highlighting the limited-time free demo offer. The bottom inquiry CTA band also renders a **Submit a Studio inquiry** link to `/studio/inquire` (inquiry links at both top and bottom).
- **A3 — Accessible Studio Photo Carousel (`StudioPhotoCarousel`):** Render a semantic-token carousel (`region` with `aria-roledescription="carousel"`, accessible Previous/Next controls, slide counter `1 / N`, clickable slide indicator tabs/dots, keyboard Left/Right navigation, and caption). When a slide has a non-null `src`, render a responsive `<img>` (`loading="lazy"` on non-active slides); when `src` is `null`, render a clean architectural placeholder frame using only semantic CSS tokens (no broken images, no raw hex/rgb colors).
- **A4 — Services without raw pricing, Philosophy (Doug TBD), Selected Work, Gear List & Team:**
  - Replace the old `$30/hr`, `$25/hr`, and `Custom quote` service cards with 4 updated service cards (**Recording, Mixing & Mastering**, **Audio & Podcast Production**, **Live Field Recording**, **Video, Photography & Release Support**) containing zero raw hourly rates, plus one calm pricing-approach callout explaining custom project quotes and flexible / sliding-scale options subject to availability and mission fit.
  - Render an **Audio Production Philosophy** section attributed to **Doug Wooldridge** (*Lead Engineer — Recording, Mixing, and Mastering*, with no em dash in rendered copy: use comma or colon/pipe) clearly marked as draft/TBD copy ready for Doug's own words, plus a 3-step **How a session works** strip.
  - Render a compact **Selected Work** credit card featuring **Animal Future — Survived By** (linking to `/creators/animal-future`).
  - Upgrade `StudioEquipment` to an accessible collapsible **Gear List** using `@ark-ui/react`'s `Collapsible` (matching `/about`'s expandable pattern) with categorized gear groups (e.g., *Microphones*, *Preamps & Outboard*, *Conversion & DAW*, *Monitoring & Headphones*, *Instruments & Backline*, *Video & Field Capture*), removing stale venue/PA lighting bullets, with the first two categories open by default so desktop reads substantively while mobile stays scannable.
  - Render a compact **Studio Team** strip naming Doug, Madeline (`mailto:booking@s-nc.org`), and Kevin with a link to `/about`.
- **A5 — Preserved route guards, semantic CSS & verification:**
  - Preserve minimal launch mode redirect (`/studio` `307 -> /studio/inquire`) and `FEATURE_BOOKING=false` `<ComingSoon feature="booking" cta={{ to: "/studio/inquire", ... }} />` unchanged.
  - All new/updated CSS uses only semantic `var(--token-name)` tokens in both light and dark modes (`color-leaks.test.ts` passes).
  - Update and add unit tests covering `StudioPage`, `StudioHero`, `StudioPhotoCarousel`, `StudioServiceSection` (no raw prices), `StudioEquipment` (collapsible categories), and both top and bottom `/studio/inquire` links. `tests` (including `typecheck` and `color-leaks`) and `platform-lint` pass, plus live desktop and mobile screenshot inspection of `http://localhost:3080/studio`.
