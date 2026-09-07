# Press-kit template integration — implementation autopilot to IDML gate (2026-09-08)

## Entry

Resumed the operator-approved implementation handoff recorded in
`.work/active/epics/press-kit-template-integration.md` (§Implementation-autopilot
handoff) after the operator recovered the prompt from the epic body. GLM-5.3
(high) orchestrated; every worker was `openai-codex/gpt-5.6-luna` xhigh and
every review `openai-codex/gpt-6-astra` xhigh, one standard-weight pass per
feature, exactly as the handoff froze. Stop conditions honored: no fallback
execution, no push, no design expansion, no games-side work.

## Landed this run

- **artifact-contract** done: shared schemas/admission core, pdf-lib 1.17.1
  inspector, source-bound CSS evidence path, real-Chromium contract proof.
  Astra pass found 8 (binding-bounds bypass, print-only readiness, image
  observation honesty, test-integrity gaps, ref sanitization, evidence
  preservation, decision ordering, fixture paths); all fixed and closed.
- **primitives-compiler** done: frozen point source, CSS/Typst/IDML
  projections, generated token owner, Chromium page-variable proof, Typst CLI
  compile fixture. One review finding (non-discriminating inset assertions)
  fixed in-closure with pdftotext/pdftoppm+Pillow raster checks added.
- **typst-track** done: contained Docker runtime (cgroup2 CPU/memory/pids,
  network-none, nonroot, readonly rootfs), fixed Typst module ABI (engine
  0.14.2 proven from trusted probe source before package load), internal
  adapter. Astra pass found 8 (notably: inspector copied-not-bundled so PDF
  mode rejected, and the containment receipt proving via a swapped probe
  entrypoint with a nondiscriminating network check — reproduced on host).
  All fixed: in-worker protected PDF inspection, production-boundary proof
  22/22 on image sha256:c197801f…, controller concurrency/quarantine,
  supervisor no-follow finalization.
- **idml-interchange** honestly blocked: feasibility machinery + negative
  reproduction (Scribus 1.6.6, A4→Letter +16.724/−49.890pt, 396pt frame
  displacement) complete; `feasibility.py` exits 2 awaiting the operator's
  designer-authored baseline + edited-state IDML/PDF pairs.
- Parked: pre-epic color-leaks failure (triptych `#fff`/`#fade` pigments, red
  since 807804b) as `idea-color-leaks-triptych-pigments`.

## Boundary state (VM reboot checkpoint)

Verification: shared 746 / API unit 2,113 / API integration 87 / typechecks
green; tree clean at `aa4bb162`. Worker image `sha256:c197801f…` survives
reboot in Docker daemon storage; preflight re-verifies it per job. Resume by
supplying the IDML pairs (manifest schema at
`scripts/experiments/press-templates/idml/fixtures/supported/`), running the
bounded native gate, then the carrier/writer checkpoints and epic aggregate +
final completion reviews.

## Learnings

- Swapped-entrypoint containment proofs are weaker than they look: proof must
  exercise the production supervisor/controller boundary with discriminating
  negative controls (a real listener for network denial, not a dead DNS name).
  Astra reproduced the false positive on the host.
- "Bundled" is not "copied": a copied module whose imports are absent from the
  image cannot execute there; bundling must carry the dependency closure.
- Delayed subagent-update replays (including superseded amend hashes) arrived
  for hours after completions; git history is the only ground truth — verify
  claimed hashes against the branch before reacting.
- Operator input dependencies (IDML positive pairs) should be surfaced at
  kickoff, not when the branch blocks — this run flagged it in the first
  summary and the branch blocked anyway, but with the request already queued.
