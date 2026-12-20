# Development workflow base

Read the item and every selected brief before acting. Keep work inside the
accepted intent and artifact boundaries, verify the behavior changed, and
report evidence separately from inference or remaining uncertainty. Preserve
useful discoveries and unfinished context in the durable item.

Automated tests, dev verification loops, and cold QA probes stay hermetic
against live third-party endpoints and vendor quotas. Use injected fakes,
checked-in fixtures, local emulators, or explicit vendor sandboxes; route live
account or credential checks to `operator` tasks or `### Needs prerequisites`.

## Delegation and splitting

Two kinds of helper exist. A native harness subagent, forked context or
checklist pass is temporary: use it freely inside an assigned boundary to
read, search or verify part of the stage without creating a ledger item, and
record only what it settles in the work report. A durable item exists only at
a real boundary: another context window, a different topical brief, a
dependency or landing another item must wait on, or a review gate.

Anyone may create a needed item with caller attribution and relevant context,
directly in a warm or inline flow or, from an isolated stage worker, as a
proposal in its work report for the orchestrator to apply. Inline tasks remain
checklist lines; work another item must depend on is a durable item. Split
only at a meaningful responsibility, sequencing or risk boundary. When the
harness offers delegation, preserve the relevant item, delivered briefs and
caller context, and describe deliberate narrowing in the work report. If
delegation is unavailable, continue inline when feasible or report the
remaining work honestly.
