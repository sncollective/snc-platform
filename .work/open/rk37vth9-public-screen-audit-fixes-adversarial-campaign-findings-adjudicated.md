---
id: "rk37vth9-public-screen-audit-fixes-adversarial-campaign-findings-adjudicated"
title: "Public screen audit fixes (adversarial campaign findings, adjudicated)"
created: "2026-12-01T01:06:34Z"
updated: "2026-12-17T22:26:09Z"
workflow: "dev"
surfaces: ["ui"]
stage: "implementing"
parent: "yw8z1mp7-visual-identity-exploration-audit-the-public-surface-build-the-agent-tooling-brainstorm-directions"
kind: "feature"
domain: ["design-system"]
---
## Context

Live off-air restructure items landed separately in `live-offair-restructure`. Before implementation, verify the remaining unchecked findings against that landed work rather than reimplementing already-resolved findings.

Campaign: 48 captures (12 routes × 2 modes × 2 widths), 3 vision reviewers, orchestrator
adjudication. Screenshots in /tmp/screens (regenerable via the harness).

## Adjudicated OUT (artifact, recorded for the discipline)

- **Tab-bar/footer overlap on merch/pricing/login/register mobile** — fullPage stitching
  artifact. Verified clean via real-viewport capture at scroll-bottom (footer reserves
  tab-bar height correctly). Lesson folded into screen-audit SKILL §4.

## Confirmed findings (work list)

**Live off-air cluster (verified already resolved on current `main`, 2026-12-17):**
- [x] Contradictory state: resolved in `OffAirStandby` + `ScheduledChatPanel` + `StreamStatusBar` (`apps/web/src/routes/live.tsx`).
- [x] Branded off-air slate: resolved using Live cyan + parent spine (`live.module.css`).
- [x] Mobile channel selector wrapping: resolved (`flex-wrap: wrap` + full-width `.channelControl`, verified in 390px BEFORE capture).

**Press page:**
- [ ] Light hero: title + location + banner credit over dark scrim / variable imagery — use `--color-on-media` / `--color-on-media-muted` ink, accent bar punctuation on location, and ensure banner photo credit sits above the scrim.
- [ ] Duplicate full-PDF actions (floating `PressDownloadAction` pin + contact-section link, both `fullPressPdfUrl`) — remove redundant floating pin; keep one grouped pair in `PressFooter` (primary filled Full Press PDF + secondary outlined One-Sheet PDF).

**Studio:** dark-mode body legibility (small Newsreader faint on indigo cards) + mobile line-height/density polish.

**Creators:** placeholder avatar near-invisible in dark + "0 posts" compounds the abandoned read — monogram initials + visible border/ground treatment + friendlier empty copy (`No posts yet`); bio clamp breaks words ("Co-o…").

**Home:** lead Fresh Drops card visually underfilled (add excerpt + type CTA affordance + balanced featured styling); empty Coming Up section collapses to a compact horizontal band.

**Merch (explicit boundary — deferred to `pxpbjnh2` / operator decision `wsxzze9d`):**
- "coming soon" empty-state module belongs to the operator-gated empty-state pattern rollout (`pxpbjnh2`, held on `wsxzze9d`). Not pre-empted here.

**Auth polish cluster:** align login/register headings to the 400px form column and remove dead hidden-error spacer; 44–48px touch-target heights on inputs/buttons; explicit `:focus-visible` outline and tinted `.inputError` invalid state.

## Tool follow-ups (harness)

- [ ] Authed-surface captures (`--storage-state <path>` in `apps/e2e/scripts/capture-screens.mjs`).
- [ ] State captures (`--states` in `apps/e2e/scripts/capture-screens.mjs` for focused-field and invalid-submit states on `/login` and `/register`).

## Acceptance

- **A1 (Press hero & PDF hierarchy):** On `/creators/$creatorId/press` (Templates A and B), `.wordmark` renders with `--color-on-media` ink and high-contrast scrim/accent bar in both light and dark modes (banner photo credit legible above the scrim). The redundant floating `PressDownloadAction` pin is removed; `PressFooter` renders one grouped PDF action pair with a primary filled Full Press PDF button and secondary outlined One-Sheet PDF button.
- **A2 (Studio legibility & mobile density):** On `/studio`, service card descriptions, feature lists, hero subheading, and equipment list items use high-contrast primary text (`--color-text`), comfortable line-height, and tightened mobile (`< 768px`) card padding and section spacing.
- **A3 (Creators card polish):** `CreatorCard` renders an accessible initials monogram (`aria-hidden="true"`) with a visible bordered ground when no avatar URL is present (grid 80px and list 40px), displays `"No posts yet"` instead of `"0 posts"` when `contentCount === 0`, and truncates long bios cleanly without mid-word breaks.
- **A4 (Home Fresh Drops & Coming Up):** In `RecentContent`, the lead card in `.heroSlot` renders a `featured` variant with a clean 2–3 line excerpt (when `description` or `body` is present) and a type-appropriate CTA affordance (`Watch →` / `Listen →` / `Read →`). In `ComingUp`, an empty event list collapses into a compact horizontal band rather than a tall empty block.
- **A5 (Auth form polish & touch targets):** `/login` and `/register` left-align headings to the `400px` form column, omit dead spacer height when no server error is present, enforce `min-height: 44px` on form inputs/selects/buttons (including social login buttons), and render clear `:focus-visible` rings (`var(--color-focus)`) and tinted invalid-field states (`var(--color-error)` / `var(--color-error-bg)`).
- **A6 (Capture harness & visual verification):** `apps/e2e/scripts/capture-screens.mjs` supports `--storage-state <path>` and `--states` (focused + invalid auth captures). Before/after screenshots across light and dark modes (1280px and 390px) are visually verified via a vision pass with zero unaddressed regressions; all semantic CSS token and `color-leaks.test.ts` checks pass with zero raw color leaks.

## Design

### Token & CSS Compliance
All visual updates strictly consume existing semantic tokens under `apps/web/src/styles/tokens/**` (`--color-on-media`, `--color-on-media-muted`, `--color-overlay-strong`, `--color-text`, `--color-surface`, `--color-bg-input`, `--color-border`, `--color-accent`, `--color-on-accent`, `--color-focus`, `--color-error`, `--color-error-bg`) — zero raw hex/rgba values in component CSS modules.

### Surface-by-Surface Implementation Plan
1. **Press (`press-sections.tsx`, `press-sections.module.css`, `press-template-a.tsx`, `press-template-b.tsx`):**
   - Remove floating `<PressDownloadAction>` from `PressTemplateA` and `PressTemplateB` (retain/export only if needed or remove unused pin CSS cleanly; update footer bottom padding from `clamp(6rem, 10vw, 8rem)` to `var(--space-2xl)`).
   - In `PressFooter`, style the Full Press PDF link as primary filled (`.pdfPrimary`: `--color-accent` background, `--color-on-accent` ink, bold) and One-Sheet PDF link as secondary outlined (`.pdf`).
   - In `PressHero` / `press-sections.module.css`, remove `z-index: -2` stacking trap on `.banner` (use `z-index: 0` on `.banner img`, `z-index: 1; pointer-events: none` on `.hero::after`, `z-index: 2` on `.banner figcaption` and `.wordmark`), strengthen bottom scrim for reliable contrast across bright imagery, set `color: var(--color-on-media)` on `.wordmark`, `color: var(--color-on-media-muted)` on `.heroFacts`, and style `.heroFacts span:first-child` with `color: var(--color-on-media)` + an accent side rule (`border-right: 3px solid var(--color-accent)` desktop, `border-left` mobile) so light-mode red never sits directly as text over dark scrim.
2. **Studio (`studio.module.css`, `studio-hero.module.css`, `studio-service-section.module.css`, `studio-equipment.module.css`, `studio-inquiry-form.module.css`):**
   - Raise body copy contrast on elevated dark cards by switching `.description`, `.feature`, `.item`, and hero/inquiry subheadings to `var(--color-text)` with `line-height: 1.65` and `font-size: var(--font-size-base)` on equipment items.
   - Add mobile-first density adjustments (`< 768px`: tighter card padding `var(--space-lg)` / `var(--space-md)` and section gap `var(--space-lg)` expanding to `var(--space-xl)` / `var(--space-2xl)` at `>= 768px`).
3. **Creators (`creator-card.tsx`, `creator-card.module.css`, `optional-image.tsx`):**
   - Extend `OptionalImage` with optional `placeholderContent?: React.ReactNode` so fallback containers can render accessible decorative children (`aria-hidden="true"`).
   - Derive 1–2 letter uppercase initials from `creator.displayName` and render them inside `.avatarPlaceholder` / `.listAvatarPlaceholder` with `background: var(--color-bg-input)`, `border: 1px solid var(--color-border)`, and `color: var(--color-text)`.
   - Display `"No posts yet"` when `creator.contentCount === 0` (keeping `"1 post"` / `"N posts"` for `>= 1`).
   - Add word-boundary truncation helper for card bios (`<= 115` chars on word boundary) paired with `overflow-wrap: break-word; word-break: normal` so bios never clip mid-word like `"Co-o…"`.
4. **Home (`recent-content.tsx`, `recent-content.module.css`, `content-card.tsx`, `content-card.module.css`, `coming-up.tsx`, `coming-up.module.css`):**
   - Pass `featured` to the first `ContentCard` in `RecentContent`. When `featured` is true, display a sanitized plain-text excerpt (`item.description` or stripped `item.body`, clamped to 3 lines) and a type-aware action cue (`Watch →` / `Listen →` / `Read →`), with enlarged `.title` and balanced horizontal spacing.
   - Collapse empty `ComingUp` into a compact single-row band (`.emptyBand`: elevated surface with border, inline `Calendar` icon `size={18}`, message text, compact vertical section padding).
5. **Auth (`auth-form.module.css`, `form.module.css`, `social-login-buttons.module.css`, `login-form.tsx`, `register-form.tsx`):**
   - Align `.heading` to the `400px` form column (`width: 100%; max-width: 400px; text-align: left; margin-bottom: var(--space-lg)`).
   - Conditionally render `.serverError` inside a persistent `aria-live="polite"` wrapper only when `serverError` is non-empty (eliminating the ~45px dead gap).
   - Enforce `min-height: 44px` on `.input`, `.select`, `.submitButton`, and social `.button`.
   - Replace `outline: none` with accessible `:focus-visible` rings (`outline: 2px solid var(--color-focus); outline-offset: 2px;`) and give `.inputError` `background: var(--color-error-bg)` + `border-color: var(--color-error)`.
6. **Capture Harness (`apps/e2e/scripts/capture-screens.mjs`):**
   - Add `--storage-state <path>` to load Playwright auth storage state for gated routes (e.g., `/governance/calendar`).
   - Add `--states` boolean flag that additionally captures focused-field and invalid-submit screenshots on `/login` and `/register`.

## Direction items → synthesis (feature body `visual-identity-exploration`)

Identity unevenness (pricing/merch/auth template-feel), empty-state system, live voice
resolution, identity-asset extension (favicon/og/PDF letterhead).
