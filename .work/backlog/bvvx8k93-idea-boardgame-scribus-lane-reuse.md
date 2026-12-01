---
id: "bvvx8k93-idea-boardgame-scribus-lane-reuse"
title: "Idea boardgame scribus lane reuse"
created: "2026-12-01T01:07:52Z"
updated: "2026-12-01T07:42:55Z"
workflow: "dev"
stage: "backlog"
domain: ["press"]
kind: "feature"
---
Board-game production flow (operator, runs outside platform today): a
spreadsheet of cards is mail-merged into a Scribus template via
scribus-generator, then the Python Scripter surface programmatically
outputs print-and-play PDFs and Tabletop Simulator card-deck PNGs.

Operator interest (2026-09-04): machinery built for the press-kit template
integration lane could serve this flow too. Structural rhymes with the
platform press lane: content-as-data (spreadsheet ↔ PressContent),
data-merge into a designer template (generator ↔ template render),
designer artifact as source of truth (SLA template ↔ designer-regime
IDML), multi-target render with per-target geometry (PnP PDF + TTS deck
sheets ↔ print/web twins + per-slot image specs), text-fitting capacity
(card text ↔ variant capacity contracts). scribus-mcp (Scripter over MCP)
is of direct interest to the operator's lane independently of platform.

Reuse is an opportunity, not a requirement to build a board-game platform
or extract a universal product core. A portable package envelope may carry
card-shaped data while platform adapters stay PressContent-specific.
Native SLA documents and Scripter/MCP can be evaluated without a bespoke
SLA parser or an IDML detour. Current evaluation boundaries live in
`docs/scribus-bridge-and-finisher.md`. Board-game production work remains
outside platform's scope.
