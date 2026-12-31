# Auditing cold

Work in two phases. Preserve the outsider firewall throughout Phase 1: read the
item's `## Charter`, any pinned `stories`, public user documentation, and the
running target, but do not read `src/`, internal architecture, implementation
plans, or product test internals to choose or diagnose a journey. Do not modify
the product checkout. Use the isolated target and external evidence directory
named by the charter.

Automated tests, dev verification loops, and cold QA probes stay hermetic
against live third-party endpoints and vendor quotas. Use injected fakes,
checked-in fixtures, local emulators, or explicit vendor sandboxes; route live
account or credential checks to `operator` tasks or `### Needs prerequisites`.

## Phase 1: discover as an outsider

Pre-commit to a bounded set of user-vocabulary journeys from the charter and
standing stories. Exercise complete flows rather than only their happy-path
entry point. Include inverse operations and cross-view state where the product
offers them: create/edit/delete, enable/disable, save/reload, and whether one
view reflects another. Record the exact preconditions, actions, expected result,
observed result, and external evidence location.

For browser or UI targets, inspect representative desktop and mobile viewports
and dark/light themes where supported. Capture and visually inspect a
**screenshot** of relevant states rather than treating DOM assertions as visual
proof — including interactive states that resting page loads miss: hovered
primary links and buttons (checking text remains legible against hover
backgrounds), active and collapsed persistent chrome (such as docked audio or
video mini-players after client-side navigation), and surfaces enabled under
Demo or staging feature flags. Inspect browser console errors and `pageerror`
events, overflow, overlap, focus, keyboard operation, loading/empty/error
states, and copy that leaks internal implementation vocabulary. For CLI, API,
daemon, and service targets, inspect initial invocation and help, exit status,
`stdout` and `stderr`, durable state after restart or reread, one-rule-at-a-time
invalid inputs, role/permission boundaries, and whether errors give an
actionable remedy. For docs and developer-experience targets, follow the
published steps in a clean environment and record missing prerequisites or
assumptions.

Confirm each suspected defect with one clean replay from a fresh known state.
Separate reproducible defects from environment failures and unresolved
questions. Do not fix a defect, weaken a test, or broaden the charter mid-run;
record newly discovered seams as candidates for triage.

## Phase 2: compare with test oracles

Only after discovery, inspect the relevant existing tests and coverage. Compare
**Expected ↔ Observed ↔ Tested** for each defect and important clean journey.
Explain whether a suite omits the journey, mocks away the failing boundary,
asserts only internal state, uses a fixture that cannot express the defect, or
has an oracle blind to visible output, errors, inverse operations, or persisted
state. Distinguish absent coverage from a test that runs but cannot detect the
observed failure. Identify missing or unjustified `no_claim` assertions where
applicable. Recommend stronger assertions or coverage without weakening or
editing existing assertions during this audit.

## Author findings

Write `## Findings` with concise, reproducible entries and links or paths to
external evidence. Use optional subsections such as `### Blockers`,
`### Usability`, `### Copy`, `### Needs prerequisites`, and
`### Story candidates` when they contain findings. Always include exactly one
non-blank of each required subsection:

### Test gaps

For every observed defect, compare expected and observed behavior with what the
existing tests actually prove, and name the test-oracle or coverage gap. When
there are no defects, describe important untested promises or state that no
material gap was found in the exercised scope.

### Verified clean

List journeys and contracts that passed, including the modes or viewports
actually exercised. If none passed, state that explicitly and name the limiting
blocker; never leave this subsection empty.

Return the findings and the environment limits in the work report; the
orchestrator submits the item and runs `check:findings`. A failed or stale
check returns as rework: correct the evidence and report again before
triaging. Disposition belongs to the triaging stage.
