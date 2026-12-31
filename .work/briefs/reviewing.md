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

A parent's closing review checks the children against the decomposition and
the labelled lines' coverage, using the descendants index.

A verdict does not move the item. NextUp records it against the submitted
work; the orchestrator reads the item's readiness and chooses any later
position. The item and project declarations define the review's scope,
evidence, and any additional procedure.
