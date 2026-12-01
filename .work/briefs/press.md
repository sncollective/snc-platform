# Press brief (`press` surface)

Applies to creator EPKs, release one-sheets, the template registry, and Typst / PDF / IDML
generation in `apps/api/src/services/press*.ts`, `template-*.ts`, `typst-template-render.ts`,
`packages/shared/src/press*.ts` and `workers/template-render/`. Read
`.agents/skills/print-design/SKILL.md` (the enforcement layer) and
`.agents/skills/typst-ts-v0-7/SKILL.md` with the base brief.

## Contained execution boundary

- Untrusted templates render only inside the digest-pinned Docker worker under the
  `typst-docker-cgroup2` profile: hard CPU and memory limits, process-tree cancellation, no
  network, package-root-only mounts, a read-only root filesystem and dropped capabilities. Never
  render a template in the API process, and never accept an image reference that is not a
  `sha256:` digest (`template-runtime.ts`, `template-worker-protocol.ts`).
- The controller and the worker speak the framed protocol in `template-worker-protocol.ts`:
  bounded header and JSON sizes, one page request per run, a captured failure record instead of a
  partial PDF.
- A cold-start containment prerequisite that is unavailable (worker image not built) fails the
  integration suite; it is an environment finding, not a reason to skip the test.

## Artifact admission and PDF inspection

- A template package is admitted by `admitTemplateDirectory` before anything is rendered:
  descriptor and manifest schemas, per-file and total size bounds, entry count and depth limits,
  hashes, no symlink traversal (`O_NOFOLLOW`), and `checkTemplateRequirements` against the
  profile. Treat the package as hostile input.
- Every generated PDF goes through `inspectTemplatePdf` before it is offered: page geometry
  against the declared page box, with `LIMIT_EXCEEDED` and `PDF_INSPECTION_FAILED` surfaced as
  `TemplateArtifactError` variants.
- Artifact outcomes are typed, not boolean: `READY`, `FALLBACK`, `FIT_REJECTED`, `ASSET_FAILED`,
  `RENDER_FAILED` and friends travel as discriminated unions with captured evidence. Map a new
  failure to a variant rather than a thrown string, and keep fallback content honest (a fallback
  is reported as a fallback, never as ready).

## Print rules (pre-flight before "done")

- **Geometry**: `@page { size: letter portrait }` with a declared margin; trim is `8.5in × 11in`
  (`612 × 792pt`, `816 × 1056px` at 96px/in). The `@page` margin and `.sheet` box never
  double-count. A bleed claim carries `0.125in` of artwork beyond trim and a print-provider
  confirmation.
- **Grid**: a 6- or 12-column editorial grid with declared gutter and spans, and a `4px = 3pt`
  baseline every line box and vertical gap snaps to.
- **Type floors**: body at least `7.5pt` (prefer `9–10.5pt`), metadata at least `6.5pt`, leading
  `120–145%`, measure 45–75 characters. Overflow is solved by editing copy or spans, never by
  shrinking type below a floor.
- **Images**: 300 source pixels per inch at final printed size after crop, evaluated on the
  cropped pixels. `object-fit: cover` with a persisted crop and focal point; never stretch, never
  upscale a web derivative.
- **QR**: at least `0.8in` including a four-module quiet zone, at least `0.4mm` per module, vector
  or 1-bit output, a customizable creator URL with the human-readable URL printed beside it, and
  a scan test from a printed proof.
- Export at 100% with browser headers and footers disabled, then inspect the PDF page by page at
  real size.
