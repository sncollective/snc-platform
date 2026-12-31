# Designing

Read the delivered item and all delivered briefs before working. Write a
stranger-readable design in the item so an implementer does not need this
conversation or an undisclosed design skill.

State the outcome and constraints, compare the meaningful alternatives, and
identify the chosen one. `## Design` settles contracts, interfaces and artifact
homes, invariants, ownership and trust boundaries, failure modes,
decomposition, and verification strategy, including how acceptance will be
assessed. Internal expressions, micro-algorithms, and line-by-line code
mechanics belong to `implementing` (or child items). Resolve implementation
intent without redesigning the parent's accepted architecture.

Stop early when the item is the wrong size for what designing reveals. A
`feature` whose slices each need their own `## Design` window (child
features) does not get a monolithic spec: report the seams before writing one,
so the item steps up to an `epic` whose children design and review
independently. A missing domain brief is a missing declared property to add,
not prose to improvise here.

In the Design section, describe any decomposition in prose: which children
are expected, what each is for, their kinds and order, the interfaces, and the
labelled parent Acceptance lines each claims. Whether a child's goal is
self-contained or contributes to a parent line is the decomposer's call. Keep
child splits as prose here: children are carved once `designing` and any
`design` review have settled, so review revisions never thrash pre-carved
child files. Park follow-ups unparented, never beneath in-flight work. Give
Acceptance lines stable labels (A1, A2, and so on); a revision rewrites the
line under its label. When a design review applies, it judges Design and
Acceptance, so changing either after it passes moves the item back for review:
the reviewed section stays under its review subject hash through `done`.
Before `submit`, check the draft against all delivered briefs, including
domain and boundary rules.

Settle routine internal mechanisms, local conventions, and clear implications
of accepted `Intent`/`Acceptance` autonomously in the item. Surface changes to
intent, acceptance, or appetite; unratified user-facing contracts (external
formats, syntaxes, schemas, workflows, or user-visible defaults not fixed by
`Intent`/`Acceptance`); unratified third-party service dependencies; and
genuine near-tie (`50/50`) direction forks that materially reshape product
behavior or sibling seams to the operator.

Every test serves a green goal before implementation, protects relied-on
behaviour, or supplies end-to-end proof, and describes the behaviour it
protects. A test asserts a specific outcome and fails on that assertion before
implementation. Each acceptance line that can refuse gets a refusal test; for
process, I/O or concurrency work, list the failure paths and pin each or name
the review that covers it. The default is one acceptance test per acceptance
line plus those named failure paths, not a coverage target.

Each test observes behaviour at the seam its consumer uses: a module's public
interface, a port, or the CLI's own output and exit status. It asserts no
tautological formula that restates the implementation or the fixture, trusts
no mock whose shape no current producer emits, and pins no line-for-line
substring of prose a behaviour change would leave untouched.

Record discoveries and remaining questions in the item and report the actual
result.
