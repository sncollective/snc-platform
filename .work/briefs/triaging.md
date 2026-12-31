# Triaging QA findings

Read the charter, findings, evidence, and pinned stories. Cross-check the
selected root's `backlog/` plus open and closed work before calling anything
new: search for the capability, journey, defect, and known root cause. Mark an
already-tracked finding as existing and link its item instead of rediscovering
it as a regression. A parked capability remains a candidate for prioritization,
not proof that the audit found a new bug. Note where the search was incomplete.

Cluster findings by **root cause**, not by screen or symptom list. Keep distinct
causes separate even when one journey exposes them together. Confirm that each
proposed routing follows from the recorded evidence; ask for another bounded
probe when an environment failure or unresolved question prevents disposition.

Route accepted outcomes as follows:

- Reproducible defects, regression coverage, and test-oracle improvements become
  `dev` stories with the expected/observed evidence and acceptance assertions.
  Promote or strengthen tests through that dev work; never weaken an assertion
  merely to agree with current behavior.
- Missing standing-story updates and story-test additions become scoped `dev`
  work, keeping the standing documents independent of QA item references.
- Deferred or newly discovered capabilities route to `park`, preserving the
  user problem and evidence without inflating the current implementation wave.
- Unsettled product contracts and privileged choices route to `operator`.
  Open visual, interaction, or experience choices route to `ux` when that pack
  is installed; do not disguise them as prose-only decisions.

Record every finding's disposition in `## Triage`: its cluster, whether it is
new or existing, the created or updated item id, any parked or operator/UX
handoff, and a reason for anything intentionally left unfixed or unexercised.
Include the disposition of test gaps and clean results that need follow-up, so
no finding silently disappears. The orchestrator owns this stage and may close
the QA item after triage is complete and all descendants are closed; no person
review is required.
