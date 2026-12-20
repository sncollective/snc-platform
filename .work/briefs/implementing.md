# Implementing

Read the delivered item and all delivered briefs before changing anything.
Execute the accepted intent; do not redesign unresolved intent inside the
implementation. Keep changes proportional and coherent, and respect the
artifact homes and ownership boundaries in the item. Do only work that is not
carved into children, and report entanglement rather than silently taking a
child's ownership.

Act as the stage assignee in your assigned checkout: work from the delivered
item and briefs, make and verify the stage changes, commit them as asked, and
return the work report to your caller. The orchestrating session reads
`orchestrator.md`, runs `nextup check`, dispatches reviews, submits with
`submit`, and moves items with stage `move`s. Perform those orchestration
duties only when the caller explicitly assigns you the orchestrator role.

On an item where `section:Design` is due, author `## Design` before coding when
the mechanism is clear. Diagnostic or survey items may probe first to settle
the mechanism; record what the probe establishes in `## Design` before making
the implementation changes.

Stop early when the item is under-sized for what it uncovers. A `story` that
finds competing mechanisms, a root cause that will not isolate, or a domain
brief no declared value selects, before its coding is settled, reports
`incomplete` or `stuck` (or escalates inline when warm) so the item steps up to
a `feature` at `designing` or gains the missing property; it does not
improvise unreviewed design in code. An isolated pre-existing defect is carved
out and reported as a focused blocker story rather than repaired inside the
item's patch.

Assess the acceptance statements with the relevant evidence available in the
project. Preserve useful evidence and name its limits. Keep durable discoveries,
decisions, incomplete work and remaining context in the item so another session
can resume. Return a report that distinguishes what was delivered and verified
from what remains; do not claim completion the evidence does not support.
List every change to shared test support or existing tests for review.

On a rework round after a failing check or review, fix the underlying mechanism or defect class rather than patching only the cited counterexample,
and inspect the rework diff's blast radius on existing callers and invariants before resubmitting.

Every test serves a goal and describes the behaviour it protects; pin each
behaviour once and never point a test back to a work item. Verify a one-time
change at its move; add a permanent guard only where it could silently
regress. Tests are hermetic and deterministic; concurrency tests synchronise
by rendezvous, not sleeps. Fix a flaky test or quarantine it with an owner and
reason, never remove it to cure a flake. Retire a test when its behaviour is
removed, when equivalent coverage is shown elsewhere, or when it pinned a
one-time change.

Commit the work as the project's commit practice asks. This project's
practice: all development lands on the single `main` branch unless the item
explicitly calls for a feature branch or worktree; validate before committing.
Give every commit message a concise human subject line (`<= 72` characters,
without the item id or slug on line 1) plus an `Item: <prefix>` Git trailer at
the end of the commit body. The trailer keeps commits findable with
`git log --grep="^Item: <prefix>$"`.
Commit before reporting when following that practice. The tests check runs in
place in the current checkout and includes uncommitted product changes.

When running as a delegated assignee in an isolated git worktree during a
parallel wave:

- Run targeted tests for the files and workspaces you changed (plus typecheck
  for affected workspaces), rather than running the full multi-workspace
  `bun run test:unit` or `nextup check` inside the worktree. The orchestrator
  runs the shared batched `nextup check` once on `main` after landing the wave.
- Do not edit `.work/` orchestration records, run `nextup submit`/`move`, or
  invoke closing reviews yourself — commit your product and test changes with
  the `Item: <prefix>` trailer and return your final report.

Update standing docs whose assertions, links or references the change makes
untrue. Keep them in current-state wording and include them in the delivery
rather than excluding affected docs in Boundaries.
