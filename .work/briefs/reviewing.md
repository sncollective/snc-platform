# Reviewing

Read the delivered item and all delivered briefs, then judge what the review
names. Inspect the actual work against Acceptance, the item's stated
boundaries and intent, and the available evidence. Check relevant integration
boundaries and important edge cases rather than relying on the assignee's
summary alone.

When `previous-review` is present without a substantive change to Intent,
Acceptance, or Design, verify the prior blocking findings and inspect only the
rework and its direct blast radius. Probe only changed failure paths rather
than re-auditing untouched surfaces.

Every finding names what it breaks: the acceptance line, boundary or intent
it threatens, with enough location, reasoning and evidence for the owner to
act. A finding that threatens none is out of scope: verdict-neutral, and noted
on the item or
parked. Give the verdict, pass or fail: pass when nothing within the item's ask
is broken, fail otherwise. State what was inspected, and the limits or
unavailable evidence. Separate observed facts from judgment and do not hide
remaining uncertainty.

A section review (`architecture` or `design`) judges its section and
`Acceptance`, plus pinned files when the subject names them. Judge whether the
contracts, seams, invariants, failure modes, decomposition, and verification
strategy satisfy `Acceptance` and delivered briefs. Flag premature
code-level recipes, such as literal regexes or micro-algorithms, when they
contradict an invariant or `Acceptance` line or lock brittle implementation
mechanics into the hashed section. Section reviews do not demand code-level
implementation detail before `implementing`.

When findings, or rework churn past the second round, stem from several
independent features crammed into one `## Design`, or from a missing
domain-brief property no declared value selects, name that scope or property
mismatch explicitly among the findings so the item splits or reclassifies
before exhausting `round_limit`, rather than failing the same overload each
round.

A parent's closing review checks the children against the decomposition and
the labelled lines' coverage, using the descendants index. Implementation and
closing reviews hunt code-level defects and weak tests in the submitted patch
and pinned files. Passing tests earn a review, not the verdict: hunt
concurrency, cleanup, error paths, boundaries, port parity and special-casing.

A weak test fails the review. Judge excess or misplaced tests the item adds by
ownership. Problems in pre-existing tests are noted or parked, but a
pre-existing test the item breaks or weakens is in scope. Planted-fault probes
earn their cost for process, I/O, concurrency or failure-path code, ports and
rewrites, and easily faked behaviour: they catch weak assertions, untested
failure paths and tests that pass with the behaviour broken. Skip them for
prose, docs and config. Plant each fault in a scratch copy of the submitted
work and leave the item's checkout and the substrate unchanged: verdicts on a
content subject are computed from the checkout's bytes, so a fault left there
changes what is judged. State whether the review probed and, if not, why.

A verdict does not move the item. NextUp records it against the submitted
work; the orchestrator reads the item's readiness and chooses any later
position. The item and project declarations define the review's scope,
evidence, and any additional procedure.
