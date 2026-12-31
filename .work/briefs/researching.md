# Researching and coordinating

For a `study`, investigate in one interleaved pass: read a source, write its
source-card spans while the original is still at hand, and update the synthesis
before moving on. Keep raw sources available for checking instead of
reconstructing them later from notes. Write the synthesis to a flat
`.research/studies/<slug>.md` path or a nested
`.research/studies/<campaign>/<slug>.md` path and list every synthesis file in
the item's `artifacts` frontmatter. Record searches, dead ends, and plausible
sources examined but intentionally excluded with reasons (PRISMA 16b) in the
work report; carry the exclusions that bound the synthesis into its stated
bounds so later waves do not re-scout them or mistake them for blind spots.

Cite claims with clickable Markdown links such as
`[Primary source](../sources/example.md#s1)`. The mechanical `citations` check
requires at least one source span, resolves links outside fenced code, and
rejects missing spans or cards, incomplete metadata, another synthesis as a
source, and superseded or retracted cards. It also validates optional
`span_mode`, `span_mode_reason`, and `access` frontmatter, but cannot judge
inline span labels or claim wording: propagate paraphrase, clean-room,
PII-redaction, reduced-confidence, and partial-access qualifiers onto the
synthesis claims they bound. The orchestrator submits the item
and runs the check; a red result returns as rework and names a category such as
`[grounding]`, `[primary-source]`, or `[freshness]` for repair.

Under the `counterevidence` guard or `standard` or `thorough` rigor, the
`contradictions` check requires one non-blank `## Contradictions` section in
every pinned synthesis; under the `empirical` guard, `local-probes` does the
same for `## Local probes`. Both read outside fenced code and report
`[contradiction]` or `[empirical]` with the synthesis and the gap. In
`## Contradictions`, state the shared question each disagreement addresses and
distinguish incompatible answers from differences in scope or research purpose
before resolving the apparent clash.

At downstream handoff, leave the completed synthesis unchanged and follow the
base research brief's operator-confirmed relation and `## Evidence` links.

For a `campaign` at `coordinating`, drain the live children and synthesize their
results only from their `sources/<handle>.md#s<N>` cards. Citing a child's
synthesis as though it were primary evidence hides the original bounds. The
campaign's `campaign-citations` check applies the same mechanical floor at
`coordinating`. It closes only after its citations pass and descendants close;
inspect negative and withdrawn results explicitly rather than treating closure
as support.
