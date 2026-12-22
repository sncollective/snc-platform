---
id: "fvn5e2s7-explore-s-nc-flair-and-color-enhancement-candidates"
title: "Explore S/NC flair and color enhancement candidates"
created: "2026-12-22T20:09:56Z"
updated: "2026-12-22T22:25:23Z"
workflow: "ux"
stage: "exploring"
kind: "direction"
mockups: [".mockups/screens/flair-candidates/index.html",".mockups/screens/flair-candidates/baseline.html",".mockups/screens/flair-candidates/selected-combo.html",".mockups/screens/flair-candidates/direction-a-print-zine.html",".mockups/screens/flair-candidates/direction-b-four-room.html",".mockups/screens/flair-candidates/direction-c-analog-console.html",".mockups/screens/flair-candidates/shared-styles.css",".mockups/screens/flair-candidates/screenshots/index-dark-1280.png",".mockups/screens/flair-candidates/screenshots/baseline-dark-1280.png",".mockups/screens/flair-candidates/screenshots/baseline-light-1280.png",".mockups/screens/flair-candidates/screenshots/selected-combo-dark-1280.png",".mockups/screens/flair-candidates/screenshots/selected-combo-light-1280.png",".mockups/screens/flair-candidates/screenshots/selected-combo-dark-390.png",".mockups/screens/flair-candidates/screenshots/selected-combo-light-390.png",".mockups/screens/flair-candidates/screenshots/direction-a-dark-1280.png",".mockups/screens/flair-candidates/screenshots/direction-a-light-1280.png",".mockups/screens/flair-candidates/screenshots/direction-b-dark-1280.png",".mockups/screens/flair-candidates/screenshots/direction-b-light-1280.png",".mockups/screens/flair-candidates/screenshots/direction-c-dark-1280.png",".mockups/screens/flair-candidates/screenshots/direction-c-light-1280.png",".mockups/screens/flair-candidates/screenshots/direction-c-dark-390.png",".mockups/screens/flair-candidates/screenshots/direction-c-light-390.png"]
---
# Explore S/NC flair and color enhancement candidates

## Intent

Visually compare non-committal flair and color candidates from the 2026-12-22 Branding & Style Drift audit side-by-side against S/NC's post-Wave-2 clean baseline (dark + light modes, desktop + mobile) so the operator can inspect and cherry-pick any elements they want before committing code changes.

## Mockups

Interactive comparison hub + 4 standalone direction captures under `.mockups/screens/flair-candidates/`:

- **Interactive Hub, Mix-and-Match Playground & Side-by-Side Compare:** `.mockups/screens/flair-candidates/index.html` (live toggles for Candidates `#1`–`#9`, independent `#3` Restrained vs Solid pill sub-toggle, Dark/Light theme sync, and side-by-side iframe compare; screenshot: `screenshots/index-dark-1280.png`).
- **Baseline (Control — Clean Post-Wave-2):** `.mockups/screens/flair-candidates/baseline.html` (`screenshots/baseline-dark-1280.png`, `screenshots/baseline-light-1280.png`).
- **Direction A — Press Proof & Print Zine (`#1` `#2` `#7` `#8`):** `.mockups/screens/flair-candidates/direction-a-print-zine.html` (`screenshots/direction-a-dark-1280.png`, `screenshots/direction-a-light-1280.png`).
- **Direction B — Four-Room Federation (`#3` solid `#4` `#5` `#6`):** `.mockups/screens/flair-candidates/direction-b-four-room.html` (`screenshots/direction-b-dark-1280.png`, `screenshots/direction-b-light-1280.png`).
- **Direction C — Warm Analog Console (`#1` `#3` restrained `#6` `#8` `#9`):** `.mockups/screens/flair-candidates/direction-c-analog-console.html` (`screenshots/direction-c-dark-1280.png`, `screenshots/direction-c-light-1280.png`, `screenshots/direction-c-dark-390.png`, `screenshots/direction-c-light-390.png`).

### Verification
- Independent vision **Mockup Validator**: `PASS` across all 15 desktop + mobile captures (zero overflow, clipping, overlap, em dashes, or `snc.org` typos).
- Independent vision **Mockup Adversarial Design Reviewer**: R1 surfaced 4 `block` + 9 `should-fix` findings; all resolved in R2 and re-verified `PASS` across all 15 regenerated captures.
- Awaiting operator `person` sign-off (pick a full direction, cherry-pick individual `#1`–`#9` candidates, or keep clean baseline).
