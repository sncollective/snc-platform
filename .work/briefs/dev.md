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

Anyone may create a needed item with caller attribution and relevant context.
Inline tasks remain checklist lines; work another item must depend on is a
durable item. Split only at a meaningful responsibility, sequencing or risk
boundary. When the harness offers delegation, preserve the relevant item,
delivered briefs and caller context, and describe deliberate narrowing in the
work report. If delegation is unavailable, continue inline when feasible or
report the remaining work honestly.
