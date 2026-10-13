---
id: idea-press-story-paragraph-structure
created: 2026-10-13
updated: 2026-10-13
tags: [press, content]
---

# Release EPK story processing flattens paragraph structure

Operator reported the story closer running on as “You try Third single…” even
though the release input retained a `\n\n` separator. Confirmed in
`apps/api/src/services/press-pdf.ts`: `truncateAtWord()` normalizes all whitespace
to spaces even below its length cap, and `releaseEpkSheet` emits the result in
one `<p class="story">`. The quote-to-accent helper is not responsible.

This caused misleading capacity guidance in the October 13 campaign iteration:
the 405/408-character story plus closer fit four lines only as continuous text.
Represented as explicit zero-margin paragraphs, the main occupied four lines
and the closer one, adding 17px and overflowing the then-current runtime layout
by 15.765625px. The operator subsequently authorized a 16px centered hero trim
for the interim render; with that explicit trade the separate paragraphs fit.

The interim recipe preserves two escaped, accented paragraphs explicitly. It
is not a production fix, and seed-only publication does not reproduce it.
The product path still flattens paragraph structure. Relevant campaign evidence:
its-a-scam-epk-PARAGRAPH-fit-evidence.json and the current INTERIM evidence in
Animal Future's deliverables/output directory. The full crop-fidelity workstream
is operator-parked; this capture does not resume it or authorize implementation.
