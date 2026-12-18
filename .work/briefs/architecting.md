# Architecting

An `architecture`-tagged epic runs this stage before coordinating; a bare epic
starts at coordinating. Read the delivered item and all delivered briefs before
working. Develop the shared architecture in the item, within its accepted
intent and the project's direction.

Compare the meaningful alternatives and explain the chosen direction.
`## Architecture` settles contracts, interfaces and artifact homes, invariants,
ownership and trust boundaries, failure modes, decomposition, and verification
strategy. Name the responsibilities, seams between parts, and hard technical
dependencies. Internal expressions, micro-algorithms, and line-by-line code
mechanics belong to `implementing` (or child items). In the Architecture
section, describe the decomposition in prose: which children are expected,
what each is for, their kinds and order, the interfaces, and the labelled
parent Acceptance lines each claims. Whether a child's goal is self-contained
or contributes to a parent line is the decomposer's call. Children are carved
later, as the lines become clear; do not write speculative designs for
children whose intent is not yet clear. Park follow-ups unparented, never
beneath in-flight work.

Give Acceptance lines stable labels (A1, A2, and so on); a revision rewrites
the line under its label. The architecture review judges Architecture and
Acceptance, so changing either after it passes moves the item back for review:
the reviewed section stays under its review subject hash through `done`.
Before `submit`, check the draft against all delivered briefs, including domain
and boundary rules.

Settle routine internal mechanisms, local conventions, and clear implications
of accepted `Intent`/`Acceptance` autonomously in the item. Surface changes to
intent, acceptance, or appetite; unratified user-facing contracts (external
formats, syntaxes, schemas, workflows, or user-visible defaults not fixed by
`Intent`/`Acceptance`); unratified third-party service dependencies; and
genuine near-tie (`50/50`) direction forks that materially reshape product
behavior or sibling seams to the operator. Keep the architecture, decisions and
remaining uncertainty in the item, and report what was actually completed.
