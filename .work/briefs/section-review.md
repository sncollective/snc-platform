# Section reviews

A section review (`architecture` or `design`) judges its section and
`Acceptance`, plus pinned files when the subject names them. Judge whether the
contracts, seams, invariants, failure modes, decomposition, and verification
strategy satisfy `Acceptance` and the delivered briefs. Keep inspection to
that subject and evidence rather than reviewing implementation details outside
it.

Flag premature code-level recipes, such as literal regexes or
micro-algorithms, when they contradict an invariant or `Acceptance` line or
lock brittle implementation mechanics into the hashed section. Section reviews
do not demand code-level implementation detail before `implementing`, and do
not run planted-fault probes in scratch copies; those probes belong to closing
reviews of submitted code.

When findings, or rework churn past the second round, stem from several
independent features crammed into one `## Design`, or from a missing
domain-brief property no declared value selects, name that scope or property
mismatch explicitly among the findings so the item splits or reclassifies
before exhausting `round_limit`, rather than failing the same overload each
round.
