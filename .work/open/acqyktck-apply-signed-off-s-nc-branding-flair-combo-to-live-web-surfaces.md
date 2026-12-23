---
id: "acqyktck-apply-signed-off-s-nc-branding-flair-combo-to-live-web-surfaces"
title: "Apply signed-off S/NC branding flair combo to live web surfaces"
created: "2026-12-23T00:21:54Z"
updated: "2026-12-23T00:22:09Z"
workflow: "dev"
tags: ["review"]
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
---
# Apply signed-off S/NC branding flair combo to live web surfaces

## Intent

Apply the operator's signed-off visual flair combination (from `fvn5e2s7` / `.mockups/screens/flair-candidates/selected-combo.html`) across S/NC's real web surfaces in `0.5.0` using pure semantic CSS tokens and component styling — **zero copy changes and zero fake placeholder data**.

## Acceptance

- **A1 — Spine Stripe (`#1`) & Tube-Amp Surface Depth (`#9`) across both modes:**
  - Add pure CSS `::before` left spine accent bars (clipped cleanly via `overflow: hidden` — zero border-radius corner-pinch hooks) to primary landing hero / editorial callout / auth card frames using semantic route-resolved accent tokens (`var(--color-accent)`).
  - Add tactile Tube-Amp surface depth tokens under `apps/web/src/styles/tokens/` consumed by primary elevated cards across dark and light modes: subtle warm top inset sheen + warm bevel shadow in dark mode (explicitly suppressed on any card carrying a colored top bar so zero double-edge seam appears) and subtle warm letterpress top highlight + crisp warm paper shadow in light mode.
- **A2 — Solid Imprint Color Tabs (`#3`) & Card Catalog Headers (`#7c`, sans badges):**
  - Add `::before` `3px` voice-colored top bars (`--voice-tv-accent`, `--voice-records-accent`, `--voice-studio-accent`, `--voice-parent-accent` via existing route/voice CSS scoping — never raw `--voice-*` in generic components!) and solid voice-colored type pills on home/feed content & channel cards (preserving calm Parent `/` `ON AIR` readability and `>= 4.5:1` WCAG AA contrast in both modes).
  - Apply `#7c` card metadata header polish: hairline bottom rule on the card metadata header row + crisp `2px` corners on content type badges while **keeping standard sans-serif font on badges** (NO mono badge font, NO invented `SNC-014` catalog numbers, NO `#7a` section numbers, NO `#7b` double-rule dividers, NO `#7d` tabular-nums overrides).
- **A3 — Creator Sleeve Accent (`#4`, no background wash) & `/live` Broadcast Monitor Frame (`#5`, single-color TV teal):**
  - On `/creators/$handle` (`creator-header`), render a clean `3px` `::before` top sleeve bar and subtle avatar ring/halo driven by the creator's existing validated `--creator-brand` / `--color-accent` with **zero background gradient wash** (clean elevated surface in both dark & light modes; legible light-mode contrast via `color-mix` if needed).
  - On `/live`, frame the player / channel bar / chat panel with `#5`'s crisp `2px` broadcast monitor bezel and a **single-color TV teal (`var(--color-accent)` under `data-route="tv"`) `3px` top accent rule** on the channel bar and chat panel (NO 4-color SMPTE strip, NO fake `1080P60 / 4.8 MBPS` telemetry strings — keep real stream state only).
- **A4 — Studio Brass Accent (`#6`) & untouched exclusions (`#2`, `#8`):**
  - On `/studio`, add semantic Studio brass/copper icon wells on service cards and subtle `::before` `2px` Studio accent top bars on service/selected-work cards; optionally show a clean subtle `Recorded at S/NC` brass chip strictly on explicitly Studio-credited Selected Work items (e.g., *Survived By* in `studio-page-content.ts`) without changing any other copy.
  - Keep `#2` (paper grain / tonal washes) and `#8` (footer mark seal — keep `S/NC - Signal to Noise Collective`) **strictly OFF**, keep Parent gold/amber active nav on desktop + mobile, keep Newsreader on `/studio` + `/studio/inquire`, and make **zero copy changes** to existing product text.
- **A5 — Token discipline & verification:**
  - Zero raw colors outside `apps/web/src/styles/tokens/**` (zero new exemptions in `color-leaks.test.ts`), all new semantic token pairs verified `>= 4.5:1` / `>= 3:1` in `token-contrast.test.ts` (including explicit `[data-theme="dark"]` + `prefers-color-scheme: dark` parity), `bun run typecheck`, all 6 `test:unit` suites, `platform-lint`, `doc-links`, live before/after screenshot capture + independent vision review (`screen-audit` skill) across dark/light 1280/390, and cold cross-family closing review pass.
