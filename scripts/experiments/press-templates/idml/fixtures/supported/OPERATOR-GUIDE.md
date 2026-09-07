# Operator station guide: authoring the IDML positive pairs

You (the operator) author two small InDesign documents at your station and
export four files. No design skill needed — follow the coordinates exactly.
Total time ~30–45 min including the Adobe trial signup. Everything lands in
this directory; the agent fills `manifest.json` and runs the gate.

## Why this can't be fetched

The gate needs a **designer-authored IDML paired with a reference PDF exported
by the same authoring tool from the same state** (independent ground truth),
plus a **separately authored edited state** with its own reference. A public
sample or self-rendered reference would be circular; the edited-state pair
cannot exist unless authored. This is the spec's one bounded
acquisition/author-reference act.

## Files you produce (drop into this directory)

| File | What |
|---|---|
| `baseline.idml` | Save-As IDML of document A |
| `baseline.pdf` | PDF exported from document A |
| `edited.idml` | Save-As IDML of document B (edited state) |
| `edited.pdf` | PDF exported from document B |

## Step 0 — Setup (once)

1. Install the InDesign **free trial** (7 days is plenty) on your station.
2. **Before opening InDesign**, install the exact fixture font so no document
   ever falls back: copy these two files from the platform repo and
   double-click → Install:
   - `scripts/experiments/press-templates/typst/fixtures/fonts/LiberationSans-Regular.ttf`
     (sha256 `bade59d822652f76…`)
   - `scripts/experiments/press-templates/typst/fixtures/fonts/LiberationSans-Bold.ttf`
     (sha256 `1b5f2da6f4cadce4…`)
   These are OFL-licensed static TTFs already committed with provenance — the
   gate reuses the same bytes, guaranteeing an exactly matched static font.
3. Note your InDesign version (Help > About) — it goes in the manifest.

## Step 1 — Document A (baseline)

1. File > New > Document:
   - Intent: **Print**; Pages: **1**; Start page 1.
   - Page size: **Letter** (8.5 × 11 in = 612 × 792 pt). (Half-letter 5.5×8.5
     also acceptable — Letter is the default choice.)
   - Columns: 1; Margins: any (e.g. 0.5 in); **no** Facing Pages, **no**
     Primary Text Frame, **no** master items.
2. Rectangle: draw one rectangle with these exact coordinates (choose the
   \` icon in the control bar to type coordinates): **X 144pt, Y 144pt,
   W 216pt, H 144pt** (2in, 2in, 3in, 2in). Fill: **Black** (or any solid
   process color). Stroke: **None**. Do not rotate/skew.
3. Text frame: draw one text frame at **X 144pt, Y 360pt, W 324pt, H 60pt**.
   Type exactly: `SNC IDML fidelity baseline`. Font: **Liberation Sans
   Regular**, 18 pt. No styles beyond Basic Paragraph; single line is fine.
4. Save the .indd locally (your working copy, not shipped).
5. **Export order matters** (pairs the reference to the exact source state):
   a. File > Export → **Adobe PDF (Print)** → save as `baseline.pdf`.
      Preset: **[High Quality Print]** (defaults). Note the preset name.
   b. Immediately File > Save As → format **InDesign Markup (IDML)** →
      `baseline.idml`.
   c. (Preferred, not blocking) Hash both right now so "hash recorded at
      reference export" is literal — macOS/Linux: `shasum -a 256 baseline.pdf
      baseline.idml`; Windows PowerShell:
      `Get-FileHash baseline.pdf,baseline.idml -Algorithm SHA256`. Paste the
      output into a note or just leave the files untouched; the agent re-hashes
      at intake either way.

The two frames are deliberately placed at 2in/5in insets — this produces the
required **translated frames with nonzero local bounds** (not corner-anchored
at the page origin), which checkpoint 1's coordinate-conversion proof needs.

## Step 2 — Document B (edited state)

1. Open `baseline.indd`, File > Save As `edited.indd`.
2. Change **only** two things:
   - Text: select the text and change it to `SNC IDML fidelity edited`.
   - Rectangle: move it to **X 252pt, Y 288pt** (3.5in, 4in). Same size,
     fill, no other edits.
3. Export in the same order: `edited.pdf` ([High Quality Print]), then
   Save As `edited.idml`.
4. Optional hash step as above.

## Step 3 — Drop the files + tell the agent

Copy the four files into this directory
(`scripts/experiments/press-templates/idml/fixtures/supported/`). Tell the
agent:

- your name as author (+ org/contact for the manifest, optional),
- InDesign version + platform (e.g. `20.1 / macOS 15`),
- export preset used (`[High Quality Print]`),
- permission line — suggested: *"Operator-authored for S/NC test fixtures;
  released under CC0 / S/NC-internal, redistribution allowed."*

The agent then: fills `manifest.json` (hashes, bindings, prototype plan),
verifies the IDML preflight (page size, identity page/spread transforms,
static font binding, translated frames), runs the bounded native gate
(`python3 scripts/experiments/press-templates/idml/feasibility.py`), and
proceeds through the carrier/writer checkpoints if it passes twice on the
recorded build.

## Don't do

- No images, colors beyond the rectangle fill, master-page content, grouped
  frames, rotated/sheared objects, threaded stories, or second pages.
- Don't re-export a PDF after saving the IDML (order above pairs them).
- Don't substitute the font with a web/dynamic/variable version — Liberation
  Sans **static** TTFs from the repo only.
- If anything can't be followed exactly, note the deviation and tell the
  agent rather than improvising — the gate's candidate preflight will catch
  mismatches, and honest deviations are cheaper than silent ones.
