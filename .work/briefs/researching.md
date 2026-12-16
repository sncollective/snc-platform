# Researching and coordinating

For a `study`, investigate in one interleaved pass: read a source, write its
source-card spans while the original is still at hand, and update the synthesis
before moving on. Keep raw sources available for checking instead of
reconstructing them later from notes. Write the synthesis to
`.research/studies/<slug>.md` and list every synthesis file in the item's
`artifacts` frontmatter.

Cite claims with clickable Markdown links such as
`[Primary source](../sources/example.md#s1)`. The mechanical `citations` check
requires at least one source span, resolves links outside fenced code, and
rejects missing spans or cards, incomplete metadata, another synthesis as a
source, and superseded or retracted cards. Run the due check after submitting;
a red result names a category such as `[grounding]`, `[primary-source]`, or
`[freshness]` for repair and later analysis.

Under the `counterevidence` guard or `standard` or `thorough` rigor, the
`contradictions` check requires one non-blank `## Contradictions` section in
every pinned synthesis; under the `empirical` guard, `local-probes` does the
same for `## Local probes`. Both read outside fenced code and report
`[contradiction]` or `[empirical]` with the synthesis and the gap.

For a `campaign` at `coordinating`, drain the live children and synthesize their
results only from their `sources/<handle>.md#s<N>` cards. Citing a child's
synthesis as though it were primary evidence hides the original bounds. The
campaign's `campaign-citations` check applies the same mechanical floor at
`coordinating`. It closes only after its citations pass and descendants close;
inspect negative and withdrawn results explicitly rather than treating closure
as support.
