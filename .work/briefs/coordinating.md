# Coordinating

This stage is the orchestrator's own decomposition work. Read the parent's
Acceptance, any accepted Architecture section, and current descendants. Carve
children as the parent's Acceptance lines become clear, in rolling waves rather
than one speculative batch.

Give each child caller attribution, a `parent`, its kind, clear intent and the
labelled parent Acceptance lines it delivers (for example, "delivers A2").
When an `architecture`-tagged epic has an accepted Architecture section, match
its decomposition; a departure is a decomposition change that moves the parent
back to architecting. Whether a child's goal is self-contained or contributes
to a parent line is the decomposer's call. Add start-dependencies between
children only for real order. Do not add a parent-on-child edge: the workflow's
descendants requirement holds the close.

Use the live descendant query (`query --parent <id>`) to drain children; do
not copy their positions into a parent stage ledger. Non-code fixes are
checklist tasks on the parent; code fixes go through a child. Release or
withdraw backlog children before closing the parent. A held or stuck child
waits on an operator while the parent keeps draining other children.

When all children have closed, submit the parent at coordinating, run any due
closing review (`epic-closing` on `architecture`-tagged epics), and close it.
A bare epic has no closing review. Query results describe current state; they
do not authorize an automatic move or prove that every closed child was
delivered.
