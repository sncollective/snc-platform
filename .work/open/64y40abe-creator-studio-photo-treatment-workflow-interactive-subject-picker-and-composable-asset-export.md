---
id: "64y40abe-creator-studio-photo-treatment-workflow-interactive-subject-picker-and-composable-asset-export"
title: "Creator Studio photo-treatment workflow, interactive subject picker, and composable asset export"
created: "2026-12-16T23:00:29Z"
updated: "2026-12-16T23:00:52Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["ui","api","press"]
stage: "designing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press","creators"]
depends_on: ["8e7gpgvk-photo-treatment-pg-boss-queues-lan-worker-bridge-garage-s3-layer-storage-and-api-routes"]
---
## Intent

Build the creator-facing photo-treatment workflow in `@snc/web` so authorized creator `owner`/`editor` users can run palette-driven printmaking treatments on their press photos, optionally open an interactive subject-inclusion picker (`detect-candidates` / `segment-from-prompts` / editable mask round-trip), inspect composable raster layers and download attachment-only vector SVGs, and explicitly choose whether to attach staged outputs to a press kit without clobbering human layout tools. Claims parent epic Acceptance **A5** (creator workflow).

## Boundaries

- Owns `apps/web/` creator manage UI routes/components/styles (`color-leaks.test.ts` clean) and Vitest UI/interaction tests, plus minimal `@snc/api` read/view-model adjustments only if strictly needed by the UI contract.
- Does NOT build the full multi-color band palette editor UI, wordmark slot, custom print PDF overrides, or designer ZIP asset-kit export (parked in `r2ka8s4k`).
- Never auto-publishes or overwrites live creator press kits — treated outputs remain staged creator assets until an authorized human explicitly selects and attaches them.
- Never renders user/worker SVG outputs inline in public or manage DOM (downloadable attachment links only; raster previews use PNG/WebP).

## Acceptance

- **A1 — Treatment trigger, palette/recipe controls & surface-tier guardrails:** Authorized creator `owner`/`editor` can trigger photo-treatment jobs from the creator press/media manage surface with band palette selection, medium/cut/matte controls, bounded `TreatmentDials`, surface tier selection (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive`), and enforced continuous-tone `web_safe_fallback` selection when targeting `web_responsive` with a 1-bit/halftone medium.
- **A2 — Interactive subject-inclusion picker & editable mask round-trip:** Provides an optional **"Adjust Cutout"** flow calling Child 3's `detect-candidates` and `segment-from-prompts` endpoints so creators can toggle detected subjects (`Person`, `Guitar`, `Drums`, `Cymbal`, `Microphone`, `Cat`) or click `+/-` points, plus direct download/re-upload of `active_mask.png`, reusing the cached human-confirmed mask across downstream print mediums without re-running Stage 1.
- **A3 — Composable asset preview, attachment-only SVG download & anti-clobber explicit attach:** Displays async job status/errors, previews composable raster layers (`subject_cutout`, `silhouette_halo`, `paper_box`, `active_mask`) and `snc.look-recipe/v1` metadata, exposes vector SVGs strictly as attachment downloads (zero inline `<svg>` injection), and requires an explicit creator action to attach any staged asset to a press kit.
- **A4 — Semantic CSS token discipline & UI verification:** Uses route-resolved semantic CSS tokens in both modes (`color-leaks.test.ts` passing) and ships Vitest component/interaction tests covering auth gating, web-safe fallback enforcement, subject-picker toggles + mask upload round-trip, attachment-only SVG links, and anti-clobber staging.
