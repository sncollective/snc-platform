# Architecting

An `architecture`-tagged epic runs this stage before coordinating; a bare epic
starts at coordinating. Read the delivered item and all delivered briefs before
working. Develop the shared architecture in the item, within its accepted
intent and the project's direction.

Compare the meaningful alternatives and explain the chosen direction. Name
the responsibilities, interfaces and homes, the seams between parts, and the
hard technical dependencies. In the Architecture section, describe the
decomposition in prose: which children are expected, what each is for, their
kinds and order, the interfaces, and the labelled parent Acceptance lines
each claims. Whether a child's goal is self-contained or contributes to a
parent line is the decomposer's call. Children are carved later, as the lines
become clear; do not write speculative designs for children whose intent is
not yet clear. Park follow-ups unparented, never beneath in-flight work.

Give Acceptance lines stable labels (A1, A2, and so on); a revision rewrites
the line under its label. The architecture review judges Architecture and
Acceptance, so changing either after it passes moves the item back for
review. Raise what only an operator can decide—intent, acceptance or
appetite—in the report. Keep the architecture, decisions and remaining
uncertainty in the item, and report what was actually completed.

