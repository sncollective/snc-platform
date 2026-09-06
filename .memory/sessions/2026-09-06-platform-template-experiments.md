# Platform template experiments — 2026-09-06

The operator explicitly continued Platform independently of the table-games
handoff. This pass completed the ready artifact-experiments feature, not the
whole template-integration epic. No production API/web/shared code, root
package manifests or game repositories changed; no push.

## Results

- `press-template-typst-probe` and `press-template-idml-probe` are done.
- `press-kit-template-artifact-experiments` is done after one standard fresh
  Astra feature review and fix-verification of four accepted harness findings
  (closure 0e671c5). Its parent remains implementing.
- Next ready: `press-kit-template-primitives-compiler` and
  `press-kit-template-artifact-contract`, both drafting. Use the measured
  evidence and its limitations, not the old broad tool survey, as input.

## Useful evidence, not production adoption

Typst probe package: `scripts/experiments/press-templates/typst/`.
Stable JS packages0.7.0 embed Typst0.14.2; local CLI is0.15.0. Twenty-four
real case results meet expected outcomes. Equal600-character bodies produce
about335.61pt and438.63pt measured heights. Strict overflow rejects output;
missing-font warnings remain diagnostic even when bytes are emitted. Actual
WASM stress self-limits before the external deadline, not a proof of safe
in-process cancellation. Final normal rasters are pixel-identical and visually
checked. Nine Vitest tests pass, including bad worker/CLI/lifecycle cases.

IDML package: `scripts/experiments/press-templates/idml/`. Acquired an
MPL-licensed author-generated geometry corpus paired with the original
InDesign reference/export metadata, with explicit font/pairing limits. Static
Open Sans faces resolve a missing-font modal under isolated HOME. Scribus1.6.6
then opens20 pages but produces Letter versus the reference's A4 and displaces/
clips geometry. Reference embeds Minion rather than the IDML-declared Open
Sans, so no typography equality is claimed. Four receipt/PDF tests pass.
The experiment completed; **fidelity failed**. No new Rust renderer adopted.

## Verification lessons

Astra's four findings were fixed in f3443ee/e02cbf2 and host-verified:
worker bounds across every lifecycle phase; invocation failure distinct from
expected compiler diagnostics; native receipt counts checked against actual
PDF totals; exact generated case-content hashes. Standard policy required no
second independent pass. A generic heartbeat was also replaced with actual
WASM stress during host verification, and the debug footer moved outside the
measured content budget. Raw PDF byte equality is not a test requirement.

Do not re-walk the old traps: opening/exporting is not fidelity, matching an
expected diagnostic label is not proof the engine ran, and a completed
negative probe is not approval of an IDML bridge. The later interchange
feature carries the negative result explicitly.

## Ownership

Table games owns game-specific continuation. Its new cwd is games/table,
with NextUp/ARD bootstrap and importer acknowledgement coordinated by the
parent SNC agent. Until that session confirms canonical import, the separate
platform sublimate-export-adaptation item stays paused at review; it is not a
Platform dependency. Do not close or reimplement it from this evidence pass.
