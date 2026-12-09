---
id: "wsxzze9d-select-empty-state-pattern-direction-for-production-rollout"
title: "Select empty-state pattern direction for production rollout"
created: "2026-12-01T01:06:15Z"
updated: "2026-12-01T01:06:15Z"
workflow: "operator"
kind: "decision"
stage: "waiting"
---
## Question

Which verified empty-state mockup direction, if any, should platform scope for production component extraction and route rollout?

## Context

The mockup-only exploration is complete and vision-verified at 1280px. Org owns the words; platform owns the patterns. The governing principles are signal-not-noise, expectation plus one honest door, quiet grammar except for the TV-voice off-air state, degraded not abandoned (`unloaded` must never be indistinguishable from missing), and a compact band rather than a dead section.

The four explored patterns are:

1. **EmptyBand** — compact Coming Up/feed/merch band with a mark-or-slash moment, one reference-copy line, and one action.
2. **MonogramAvatar** — spine-type initials on a deliberate ground/border for a person not yet photographed, at card 80px and press-hero sizes.
3. **ScrimHero** — designed degradation for type over variable imagery, especially the press light hero.
4. **OffAirSlate** — the TV-voice exception associated with live-off-air work.

The complete legacy feature record, including verification and scope constraints, follows.

Org's brief (org/.mockups/design-system/empty-state-voice-brief.md) owns the words; platform
owns the patterns. Principles that shape the pattern language: signal-not-noise; expectation
+ ONE honest door; grammar quiet (off-air excepted — TV voice); degraded ≠ abandoned
("unloaded must never be indistinguishable from missing"); compact band, never dead section.

### Pattern components to design (mockup exploration first)

1. **EmptyBand** — the compact band pattern (Coming Up / feed / merch): mark-or-slash
   moment, one line (brief's exemplars), one door (action link/button).
2. **MonogramAvatar** — no-avatar treatment: spine-type initials + deliberate ground/border
   (reads "person not yet photographed", not broken image). Sizes: card 80px, press hero.
3. **ScrimHero** — designed degradation for type-over-variable-imagery (press light hero).
4. **OffAirSlate** — the TV-voice exception (rides with live-off-air work).

### Stories

1. `empty-state-patterns-mockup` — done. The four patterns are rendered against visibly marked
   reference copy in both modes and verified by a vision-capable reviewer.

### Future operator decision (not scoped)

Production component extraction and route rollout may be scoped only after the operator reviews
and selects from the mockup. No rollout story exists in this feature's current boundary.

### Operator decisions (2026-08-15, relaunch scope)

- **MOCKUPS ONLY** — phase 2 (component extraction + route rollout) is a separate future
  decision after operator reviews the mocks.
- **All copy in mocks = marked placeholders.** Org's brief exemplar lines are reference
  drafts rendered as `PLACEHOLDER — pending human copy pass`; no unapproved voice ships.
  Copy-work is human-in-the-loop from here on.

### Mockups

- Exploration: `.mockups/design-system/empty-states/index.html`
- Status: vision-verified at 1280px and ready for operator review; no production direction selected.

### Implementation notes

- Mockups-only scope completed through child story `empty-state-patterns-mockup`.
- EmptyBand, MonogramAvatar, ScrimHero, and OffAirSlate each render in-context and isolated in
  dark and light, with structural notes grounded in “unloaded ≠ missing” and one-honest-door.
- All product copy is visibly governed as `PLACEHOLDER — pending human copy pass`; exemplar lines
  are reference drafts, not final voice.
- Two visual passes ran in one `openai-codex/gpt-5.6-sol` vision session with one implementation
  iteration between them. The second pass verified the artifact for operator review at 1280px.
- No components, routes, production tokens, public assets, or sibling work-item paths changed.
- Rollout remains a separate future operator decision; feature review is the visual-alignment
  handoff, not permission to ship these patterns.

## Options

1. **Adopt the complete four-pattern language.** Scope production extraction and route rollout for EmptyBand, MonogramAvatar, ScrimHero, and OffAirSlate as one coherent system, while keeping human copy approval and the separate live-off-air implementation boundary explicit.
2. **Adopt a bounded subset first.** Select named patterns and routes for an initial production slice; leave the remaining patterns at verified-mockup status with explicit follow-up scope.
3. **Hold production rollout.** Retain the mockups as exploration evidence and revisit after further org copy, visual-direction, or live-off-air decisions. This does not invalidate the completed mockup work.

## Recommendation

Choose option 1 if the operator approves the reviewed visual direction: the four patterns address one cross-surface empty/degraded-state problem and benefit from a shared language. Scope rollout as new production work rather than treating the mockup feature as authorization to ship. Preserve the human copy gate: all current product copy is marked `PLACEHOLDER — pending human copy pass`, and org's exemplar lines are drafts rather than approved final voice. If the full system is too broad for the next slice, choose option 2 with explicitly named patterns and routes instead of an ambiguous partial approval.

## Evidence

Source: `.work.legacy-staging/active/features/empty-state-pattern-language.md`; exploration artifact: `.mockups/design-system/empty-states/index.html`; completed child: `empty-state-patterns-mockup`. No production components, routes, tokens, or public assets were changed by that exploration.
