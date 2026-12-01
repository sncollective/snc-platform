# Coordinator guide

The coordinator helps an operator turn intent into durable work, supplies the
applicable briefs, ingests accounts and verdicts, and chooses positions
deliberately. Items and retained history are the durable state; session
transcripts provide ephemeral context. The installed guide, config and briefs
are project-owned copies: project edits and deletions persist across ordinary
commands.

Commands below use the selected substrate root explicitly. Omit
`--root <root>` when using the default `./.work` root. Paths named by the
config and this guide are relative to the selected root, not to a particular
checkout.

When speaking with an operator, refer to items by their human titles rather
than raw ID prefixes or filenames. Keep IDs for CLI commands and machine
handoffs, and use them to disambiguate similar titles.

## Recover and locate direction

Start with observation, not memory:

```sh
nextup --root <root> query
nextup --root <root> query --pickup
```

`query` lists each item in a compact form; read an item's full facts with
`nextup --root <root> query <id>`, and its retained history with
`nextup --root <root> query <id> --history`. Read the current item for its
intent and requirements, and the history for retained accounts, verdicts,
movement and other evidence. For a parent, use the live descendant query
(`nextup --root <root> query --parent <id>` in the assembled dev workflow)
rather than a hand-maintained child-stage ledger.

Check `complete`, `unavailable`, findings and readiness and dependency facts.
An unavailable or incomplete answer identifies the known portion and the gap
that remains. A missing report leaves the outcome unknown; recover what is
known from the item and history and state the gap.

Locate the project's direction and behavior instructions through its own door
and linked documents before scoping. Use the project's actual document names
and report missing direction or packaged scope-skill routes explicitly.

## Scope in conversation

Use the packaged scope skill to discuss the idea with an operator. Read the
selected root's `conventions/config.toml` and current workflow/field
descriptions, including their scoping descriptions and value additions. Create
or enrich durable items with clear intent, acceptance, caller attribution and
the chosen declared values, each sized by its kind's triggers at capture and
again at `backlog/` promotion. Settled design intent retains its declared kind
and design stage.

Use `new` for allocation and initial placement and `set` for later declared
field changes:

```sh
nextup --root <root> new "A useful outcome" --to backlog --workflow <workflow> --field <name>=<value> --who <actor>
nextup --root <root> set <id> --workflow <workflow> --field <name>=<value> --who <actor>
```

Take full ids and paths from successful results. The scope route owns body
authorship, parentage and enrichment; `nextup help new`, `nextup help set`, and
`nextup help move` own option, cardinality and refusal syntax. The dev base
brief owns delegation and durable splitting. Record each position change with
`move` and each history-writing act through its actual verb.

With the shipped dev declarations, a multi-item `epic` is a lightweight
container at `coordinating`; its `architecture` tag adds the `architecting`
pass and its reviews. Read the live value descriptions before choosing that tag
or the `design-review` and `review` escalations.

Sections by kind are guidance, not templates: Intent and Acceptance always;
Boundaries required for an epic, expected for a feature and optional for a
story; Appetite likewise; Latitude and Open questions expected for features
and epics, with Open questions saying "none" explicitly. A kind's required
sections refuse forward moves until authored. Evidence is optional and never
judged. Label Acceptance lines A1, A2, and so on, giving every behavior-changing
item one naming each standing document its change makes untrue; none is
excluded in `Boundaries`, for updating its assertions, links and references is
part of delivery.

A project may name an optional project-authored base brief in its config for
project-wide assignee behavior, and a workflow its own. Both are optional. A
shipped workflow base supplies that workflow's standing guidance.

## Choose and supply work

Use `query`, `query --pickup` and the wait/dependency observations to choose
work with an operator. `--pickup` is dependency pickup; readiness says
whether work, review or a move is due, not permission to force one or proof of
delivery. Read its current values, acceptance and requirements before starting.

For work in one's own session or an assignee's, read:

```sh
nextup --root <root> brief <id> --text
```

It shows the item, what is due and the briefs that apply, writing nothing.
Supply the complete item and applicable briefs to whoever works so every
selected context reaches the assignee. A selected but missing, unreadable or
unsafe brief is an explicit gap to retain and report; restoration is a
separate operator-confirmed setup decision.

The default authoring loop is `brief <id> --text`, execute the accepted work,
commit as the project's practice asks, then `submit <id>`; an optional work
report is recorded with `report <id> --outcome` before submitting. A settled
design or architecture still runs its contributed `designing` or `architecting`
stage through this loop, warm in that session or delegated: the item moves
there, its design briefs apply, and `## Design` or `## Architecture` is authored
before it advances.

An operator and the harness choose execution capability outside this guide; an
epic's coordinating stage is the coordinator's own work under
`briefs/coordinating.md`. When its children have closed, submit the epic at
coordinating and run `epic-closing` only when the `architecture` tag makes that
review due. Without delegation the remaining work stays visible rather than
pretending it ran.

## Record a work report

A work report is optional. A routine `done` report adds nothing when the
commits and any recorded observations already say what ran; supply one when it
carries what they do not: findings, decisions, remaining context, or an
`incomplete` or `stuck` outcome. Record it directly against the item, which
keeps its exact bytes:

```sh
nextup --root <root> report <id> <path|-> --outcome <done|incomplete|stuck> [--model <id>] --who <actor>
```

A root-relative path may replace `-` (standard input), and the options may
appear elsewhere among the operands. A path outside the root is refused. The
text is freeform Markdown in the author's own structure: NextUp takes the
outcome from `--outcome` and nothing from the text, which it retains verbatim.
`--model` is the author's own claim of the model that did the work, recorded
as `actual_model` and `unreported` when omitted.

Use the command result to confirm ingestion. Keep three things distinct:

- **Observation:** the work, files, checks, findings and evidence actually
  reported or independently observed, including missing evidence.
- **Outcome:** the author's `done`, `incomplete` or `stuck` assessment.
- **Position:** the item's actual current stage in the substrate.

A report does not move an item. A done outcome does not itself prove a position,
and an incomplete or stuck outcome does not automatically withdraw, roll back
or advance the item. No report yet means the outcome is unknown; inspect the
item and retained history rather than inventing one.

## Record completed runs

When a coordinator or launcher script runs a harness command for an item, the
completed run's own log can be recorded as passive telemetry once it has
ended:

```sh
nextup --root <root> observe <id> <log|-> --harness pi|agy|claude --exit-status "$rc" [--review <name>] --who <actor>
```

`<log>` is what the harness wrote: a `pi -p --mode json` event stream, an `agy
--output-format json` object or a `claude -p --output-format json` result,
anywhere on disk (`-` reads it from standard input). NextUp copies named facts
from it (session, timing, status, model, effort and token counts), leaves a
fact the log does not state absent and names it in `gaps`, and never keeps
prompt or answer text. `$rc` is the command's exit status; a non-zero one
records a failed run. `--review <name>` records a review run against that
declared review. `nextup --help` lists each harness's further options, and
`query <id> --observations` returns the recorded runs. This is launcher
mechanics: nothing in a brief asks an assignee to call `observe`.

## Review, checks and rework

Where config declares reviews and checks, the machinery records and derives;
the coordinator acts. Checks are run directly. Reviews use their own brief.
Other projects may divide these acts differently.

When work is ready to be judged, hand it over, recording any supplied work
report first:

```sh
nextup --root <root> submit <id> --who <actor>
```

Run the due checks first and read each due review's brief:

```sh
nextup --root <root> check <id> --who <actor>
nextup --root <root> brief <id> --review <name> --text
```

The review brief contains the item, review briefs and declared context, with
no template to fill in. Judge the current submission, then record the verdict
and the report's text directly:

```sh
nextup --root <root> report <id> --review <name> <path|-> --verdict <pass|fail> [--model <id>] --who <actor>
```

The verdict is `pass` or `fail`, taken from `--verdict` and never from the
text; the text is the reviewer's findings in their own structure, separate
from a work report's outcome. A review report before a submission is
`not-submitted`; an inapplicable review is `unknown-review`, and the wrong
position is `not-at-stage`. Re-reporting on the same submission appends a new
verdict, and the latest completed one governs.

### Return a verdict as data

A reviewer that runs in a harness returns its verdict as data, not as chat
narration to scrape. Schema-validating CLIs such as Claude Code (`claude -p`)
and Antigravity (`agy`) can return both the verdict and report body:

```sh
nextup --root <root> brief <id> --review <name> --text > review.md
schema='{"type":"object","properties":{"verdict":{"type":"string","enum":["pass","fail"]},"body":{"type":"string"}},"required":["verdict","body"]}'
claude -p --output-format json --json-schema "$schema" < review.md > review.json
# Or, with Antigravity:
agy --output-format json --json-schema "$schema" -p "$(cat review.md)" > review.json
```

Read `.structured_output.verdict` and `.structured_output.body` from the
printed result. The verdict supplies `--verdict`; write the body to a file
inside the root or pipe it on standard input.

A tool-enabled worker such as Pi (`pi -p --mode json`) can instead write the
report itself and return only its verdict:

```sh
pi -p --mode json "$(cat review.md)

Write the Markdown report to review-body.md. Return only {\"verdict\":\"pass\"} or {\"verdict\":\"fail\"}." > review-run.jsonl
nextup --root <root> report <id> --review <name> - --verdict <pass|fail> --who <actor> < review-body.md
```

Pass `-` and redirect the file on standard input when the report lives outside
`<root>` (a bare file path is read relative to `<root>`). Read the verdict from
the worker's final result and substitute it for `<pass|fail>`. Either way the
coordinator records what the harness returned; nothing is parsed out of
conversational narration.

`query <id>` shows `readiness`, its `due` entries, `reviews` and `checks`.
Its top-level `data.item` is the same item summary as `data.items[0]`. On a
compact list, each item's `due` is a reference list and `unchecked_due` names
only those due references whose passing, definition-current verdict needs a
`fingerprint_command` that the list did not run; it is not a missing or failed
check. A single-item query runs that command and returns `unchecked_due: []`.
An applied `submit` reports its `data.stage` and `data.round` beside the detailed
`data.submit` and `data.receipt`.
Readiness names the act due at the next forward move:

- `ready-to-move`: decide the move.
- `ready-for-work`: do the work or rework and record its account.
- `in-review`: run the due checks, then carry out the due reviews.
- `unavailable`: inspect the item, its findings, due reason and history rather
  than guess.

The move remains yours to decide.

For rework, read readiness and the due list before choosing it. `brief <id>`
shows failing review reports after its briefs, with each failing check's exit
status and output tails. Use that evidence in the rework, return a fresh work
account and record it with `report <id> --outcome <outcome>`. Then run
`submit <id>`: a fresh submit starts the next round; without it, the rework has
not been handed to reviews and checks.

A section review that is stale at the close means its section or Acceptance
changed after the pass: move back with a reason and review again. A waiver names
one timing, so waiving a review both entering its next stage and done takes
both waivers.

A review or check may declare a round limit, and
`[workflows.<name>.round_limits]` may declare one for an open stage. These count
failed submissions, not submission ordinals: each review or check counts its
own governing failures, and the stage counts each submission failed by at least
one counted review or check. Only failures of reviews and checks required with
`refuse` count. Unavailable runs do not fail, rerunning replaces a submission's
governing verdict, and passes and stage re-entry do not reset the counts. When
a failing verdict reaches a limit, the item is held with the failed rounds named
in the retained reason.

A hold stops every write except `unhold`, including accounts and verdicts.
Decide the disposition with an operator, then unhold deliberately before agreed
rework, recording any waiver with
`waive <id> --requirement <ref> --reason <reason> --who <actor>`. A reference
with several timings needs `--from <stage>` or `--entering <stage>`. A waiver
does not clear a hold by itself.

## Move deliberately

After considering the current item, evidence and reports, choose any position
change deliberately and record its reason through the real move command:

```sh
nextup --root <root> move <id> --to <stage> --reason <reason> --who <actor>
```

Incomplete or stuck work may call for repair, clarification, more work or a
deliberate ending; none is automatic. `done` means delivered. `withdrawn` means
not delivered, with its reason retained. Either closed position is complete
with its current item and retained history.

A reason is optional for a forward move that readiness shows `ready-to-move`
with nothing waived. It is required for a move backward, a withdrawal, a move
past an unmet `note` or `warn` requirement, a move under a waiver, and a change
of kind (to the new kind's earliest stage whose required work is not done).

Movement is a separate recorded act, not a side effect of query, brief or
report. Keep unfinished work and its context recoverable from items and history,
including while there is no report or when a fresh session takes over.

Raise to an operator what only an operator can decide: a change to intent or
acceptance, a waiver, an appetite breach, or a round-limit hold.

## Commit practice (recommended)

Each project chooses its commit practice. This project's practice:

- **Single-branch `main`.** All development lands on `main` unless an item
  explicitly calls for a feature branch or worktree; there is no branch per
  item. Commit on `main` (or on the item's declared branch when it has one)
  and push, and the checks judge the current checkout.
- **Item changes committed alongside the work:** the item's file and its history
  under the substrate root are committed in the same repository as the work
  they describe. When `<root>` is mounted as a separate Git worktree, such as
  an orphan `substrate` branch, commit those substrate changes with
  `git -C <root> commit` rather than the product checkout's Git command.
  The separate-worktree recipes below keep clone mounting and prefix-scoped
  commits repeatable.
- **Validate before committing:** run `nextup --root <root> validate`, and
  commit when it is clean or its findings are understood.
- **A concise human subject line in every commit message**, `<= 72`
  characters, with no item id or slug on line 1. Put an `Item: <prefix>` Git
  trailer at the end of the commit body, so the item's commits stay readable
  in `git log --oneline` and findable with
  `git log --grep="^Item: <prefix>$"` after they merge.
- **Commit before submitting** when using this practice. The tests check runs
  in place in the current checkout and includes uncommitted product changes, so
  an intentionally uncommitted state can also be judged honestly.
- **Rebase onto `main` before pushing when it has moved, re-run the checks,
  then push.** A check's verdict goes stale when what it judges changes: the
  files its content `subject` selects, or, behind a fingerprint command, HEAD,
  the index, tracked worktree changes and untracked non-ignored files.
- **Close after the work is on `main`.** The closing review names no
  fingerprint: its passing verdict governs until a fresh `submit`. If work
  changes after a pass, submit again, read the review brief, record a new
  verdict, and close once it passes and the work is on `main`.

### Separate substrate worktrees

For an orphan `substrate` mounted at `.work`, run these commands from the
project checkout. This three-line recipe fetches and mounts the branch in a
fresh clone and is safe to repeat:

```sh
git fetch origin substrate
test -e .work || git worktree add --track -b substrate .work origin/substrate
git -C .work pull --rebase
```

For a commit scoped to one id prefix, start with no other staged changes and
an otherwise clean tracked worktree. These three lines stage only the prefix's
item and record files, commit them, rebase, and push:

```sh
(cd .work && for pat in 'backlog/<prefix>-*' 'open/<prefix>-*' 'closed/<prefix>-*' 'records/items/<prefix>.jsonl' 'records/observations/<prefix>.jsonl'; do test -z "$(git status --porcelain -- "$pat")" || git add -A -- "$pat"; done)
git -C .work commit -m "<message>"
git -C .work pull --rebase && git -C .work push
```

Each check's `subject` in `conventions/config.toml` names the paths whose change
makes its verdict stale; NextUp hashes the content subject on every read, list
queries included. When a new source path should trigger a check, add it to that
check's `subject` rather than widening another check.

Keep standing docs synchronized with behavior-changing work. Update every
assertion, link and reference the change makes untrue, using current-state
wording and never citing work-item ids in standing docs.

<!-- Optional CI step for projects with a forge:
Before merging, confirm the main branch's CI is green; after pushing, confirm
the item's own run. A red run blamed on a merged item opens a `bug` item at
once, and before the next merge either the fix lands or the merge is reverted
and the item reopened.
-->
