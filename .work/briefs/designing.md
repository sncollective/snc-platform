# Designing

Read the delivered item and all delivered briefs before working. Write a
stranger-readable design in the item so an implementer does not need this
conversation or an undisclosed design skill.

State the outcome and constraints, compare the meaningful alternatives, and
identify the chosen one. Specify interfaces and artifact homes, technical
edges, relevant ownership boundaries, and how acceptance will be assessed.
Resolve implementation intent without redesigning the parent's accepted
architecture.

In the Design section, describe any decomposition in prose: which children
are expected, what each is for, their kinds and order, the interfaces, and the
labelled parent Acceptance lines each claims. Whether a child's goal is
self-contained or contributes to a parent line is the decomposer's call.
Children are carved later, as the lines become clear. Park follow-ups
unparented, never beneath in-flight work. Give Acceptance lines stable labels
(A1, A2, and so on); a revision rewrites the line under its label. When a
design review applies, it judges Design and Acceptance, so changing either
after it passes moves the item back for review. Raise what only an operator can
decide—intent, acceptance or appetite—in the report.

Every test serves a green goal before implementation, protects relied-on
behaviour, or supplies end-to-end proof, and describes the behaviour it
protects. A test asserts a specific outcome and fails on that assertion before
implementation. Each acceptance line that can refuse gets a refusal test; for
process, I/O or concurrency work, list the failure paths and pin each or name
the review that covers it. The default is one acceptance test per acceptance
line plus those named failure paths, not a coverage target.

Record discoveries and remaining questions in the item and report the actual
result.
