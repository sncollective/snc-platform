# Closing reviews

Hunt code-level defects and weak tests in the submitted patch and pinned
files. Passing tests earn a review, not the verdict: hunt concurrency,
cleanup, error paths, boundaries, port parity and special-casing.

A weak test fails the review. Judge excess or misplaced tests the item adds by
ownership: a test earns its place at the seam a consumer observes, the module
interface, port or CLI output, and is weak when its expected value restates
the code or fixture under test, its mock has drifted from what the real
producer emits, or it pins a prose substring that a wording change breaks while
a behaviour change passes. Problems in pre-existing tests are noted or parked,
but a pre-existing test the item breaks or weakens is in scope.

Planted-fault probes earn their cost for process, I/O, concurrency or
failure-path code, ports and rewrites, and easily faked behaviour: they catch
weak assertions, untested failure paths and tests that pass with the behaviour
broken. Skip them for prose, docs and config.
Plant each fault in a scratch copy of the submitted work and leave the item's
checkout and the substrate unchanged: verdicts on a content subject are
computed from the checkout's bytes, so a fault left there changes what is
judged. State whether the review probed and, if not, why.
