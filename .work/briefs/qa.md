# Exploratory QA and UAT

Use the `qa` workflow for a cold, evidence-bearing audit of behavior a user can
observe. It complements `dev`: ordinary implementation, unit tests, and E2E
suites stay with their dev items instead of acquiring an exploratory pass on
every story.

Choose `probe` for a bounded check of one journey, surface, or suspected seam.
Choose `sweep` for a multi-story wave or milestone UAT audit; decompose a broad
sweep into child probes when surfaces or owners differ. Run one at a composed
wave or milestone, or attach one beneath a dev epic when exploratory acceptance
gates epic closeout. A dev item may also depend on `<qa-id>@done`. Do not add QA
to routine per-story work merely because a feature changed.

## Cold, read-only discovery

Dispatch auditing in a fresh session with only the delivered item and briefs.
The auditor is an outsider following user-visible promises, not the implementer
retracing code. The product checkout is strictly **read-only** during
discovery: do not edit product source, tests, fixtures, or shared development
data. Start an isolated temporary server, fixture copy, or CLI sandbox and keep
scratch scripts, logs, downloads, database state, and screenshots in an external
evidence directory. Stop and report when an isolated target cannot be provided.

A `sweep` or `probe` may pin a standing user-story catalog and its story tests
with repeatable `--field stories=<path>` values on `new` or `set`. These are
ordinary product documents and tests that stand on their own without referring
to work items.
The pin binds their exact bytes to the findings check. Omit `stories` when the
project has no standing story catalog; the charter still supplies the expected
behavior.

## Lifecycle and evidence

- `## Charter` names the outsider persona, isolated target, user-language
  promises, journeys or seams in scope, viewports or invocation modes, and
  explicit bounds. Commit to the journeys before exploring implementation.
- At `auditing`, perform black-box discovery first, then compare observed
  behavior with existing tests. Record reproducible evidence and test-oracle
  analysis in `## Findings`, including the required `### Test gaps` and
  `### Verified clean` subsections. The orchestrator submits and runs
  `check:findings` before moving the item to `triaging`; later Charter,
  Findings, or pinned-story drift requires a fresh pass while still auditing.
- At `triaging`, the orchestrator deduplicates and dispositions every finding in
  `## Triage`, spawning or updating the appropriate work. A sweep closes only
  after its children close. There is no mandatory person review: recorded
  triage and closed descendants are the closing floor.

Keep the audit honest about environment limits, unexercised journeys, and
negative results. A clean run records what actually passed; it never infers a
pass from a green test suite alone.
