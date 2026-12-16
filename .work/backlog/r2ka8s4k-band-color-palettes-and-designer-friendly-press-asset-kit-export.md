---
id: "r2ka8s4k-band-color-palettes-and-designer-friendly-press-asset-kit-export"
title: "Band color palettes and designer-friendly press asset-kit export"
created: "2026-12-16T16:11:57Z"
updated: "2026-12-16T16:11:57Z"
workflow: "dev"
stage: "backlog"
domain: ["press","creators"]
---
Spark parked after withdrawing the IDML/Scribus interchange lane (`ee9v6pzv`).

### Operator Context
Trying to generate both bespoke stylized print EPKs and structured web EPKs from one shared automated layout process breaks down quickly once an artist establishes their own visual identity (Animal Future outgrew the default house kit almost immediately). Keep the existing CSS/Chromium and Typst templates for proofs of concept and bands that want the default house kit; for bespoke identity, shift focus to absorbing band palettes and emitting designer-friendly asset kits / overrides.

### Concrete Opportunities & Sibling SNC Pointers
Aligned with SNC's completed creative-design toolchain research and sibling `informs-platform` backlog item `1wb4hvtn`:
- **Configurable band color palettes & brand tokens:** Draft-scoped `brandTokens` (allowlisted, WCAG AA-checked W3C DTCG `2025.10` subset) stored in press draft/publish config rather than mutating `brandColor` live on the creator profile, plus public press-page runtime CSS variable injection.
- **Wordmark & custom print PDF override:** Optional `wordmark` slot on `PressContentSchema` (transparent PNG immediately; SVG later if sanitized) and `application/pdf` upload for an artist/designer-authored custom print EPK override (falling back to the house Chromium/Typst renderer), paired with an empirical upload size-cap review.
- **Designer-friendly asset-kit export:** One-click export of structured copy & credits (`00-COPY-AND-CREDITS.md` style), brand palette token files, wordmark, and curated/treated press assets ready to drop into Canva, GIMP, Affinity, or InDesign without clobbering human layout work (Option C anti-clobber bookends).

### Reference Artifacts (Sibling SNC Repo on Host)
- `/home/agent/projects/SNC/.work/backlog/1wb4hvtn-right-bookend-press-kit-extensions-on-snc-platform.md`
- `/home/agent/projects/SNC/.research/studies/org/creative-design-toolchain-and-agentic-handoff.md`
- `/home/agent/projects/SNC/.research/studies/org/cdt-bookend-and-platform-architecture.md`
- `/home/agent/projects/SNC/.research/studies/org/cdt-agentic-seams-and-probes.md`
- `/home/agent/projects/SNC/.research/studies/org/cdt-ux-print-and-licensing.md`
- `/home/agent/projects/SNC/records/animal-future/deliverables/output/animalfuture-epk-canva-starter-kit/00-COPY-AND-CREDITS.md`
- `/home/agent/projects/SNC/records/animal-future/deliverables/output/animalfuture-epk-gimp/README.txt`
