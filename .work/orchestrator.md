# Orchestrator guide

The orchestrator delivers durable work through the project's declared workflow.
The packaged `orchestrate` skill owns the generic pickup, brief, report,
submission, review and movement loop; `scope` owns conversational shaping.
This guide holds only project-owned execution policy. The installed guide,
config and briefs are copy-once project files: edits and deletions persist
across ordinary commands.

Commands use `nextup --root <root>` to name the selected substrate. Paths in
the config and this guide are root-relative; a file passed to a command is read
relative to the working directory or by its absolute path. Refer to items by
title with the operator and by full id in commands and machine handoffs.

## Direction and authority

Locate project direction and behavior through its own door (`AGENTS.md`,
`docs/direction.md`, and `CHANGELOG.md`) before work. Report a missing
direction, skill route or selected brief rather than substituting generic
behavior. The `coordinating` stage name belongs to the dev workflow;
`orchestrator` names the delivery role and this policy file.

The orchestrator decides routine assignment, sequencing and movement within
accepted intent. The operator decides changes to intent or acceptance, waivers,
appetite breaches, releases, tags and other privileged acts. Record an
orchestrator decision in the item when another session needs its rationale;
never edit a returned report's bytes.

## Models

Model families, effort levels, quota guards, and default provider/harness routes
are owned by the global fleet routing envelope (`~/.gemini/config/AGENTS.md` /
`~/.pi/agent/AGENTS.md`) — defer exact model selection there rather than
pinning model IDs in this file.

Work and review may run warm in the orchestrating session, in a fork that
inherits its context, or cold in a fresh agent — choose routes per act rather
than fixing one route for the whole item:

| Act | Platform execution posture |
| --- | --- |
| `designing` | warm in the orchestrating session by default; fork for sustained reading; cold delegated designer from the fleet envelope when isolation or another family is warranted |
| `implementing` | cold worker from the fleet's routine implementation lane; small contextual acts inline |
| each review | cold cross-family reviewer from a distinct family than the author, per the fleet's cross-model review policy |

Single, batched and fanned-out acts use the same context choices within the
write-surface bounds and launch recipes below.

## Launching assignees and reviewers

When grouping or fanning out concurrent work, project list or `--pickup` reads
to partition candidate waves without per-item queries:

```sh
nextup --root <root> query --pickup --workflow <workflow> --fields id,prefix,title,stage,readiness,parent,fields
```

Use declared `fields` such as `kind`, `surfaces`, and `tags`, together with
`parent`, to group work across disjoint surfaces or parents. Confirm each
selected item's write surface from its Acceptance, Boundaries and Design before
dispatch.

An assignee receives `brief <id1> [<id2> ...] --text` as its whole prompt, or a
pointer naming only that command, the root and checkout. Read that brief again
whenever an item enters a stage, including when the same warm session continues
from designing to implementing, so the new stage's brief applies. Its final
work report returns through the launch recipe; per-run instructions belong in a
brief.

Successful `brief`, `report`, `submit` and `move` calls capture run windows
passively in recognized Pi, Claude Code, Antigravity and local OpenTelemetry
GenAI sessions. `brief` writes an untracked cursor and a later command harvests
it; no lifecycle hooks or hand-cut turn windows are needed. Ephemeral
`pi -p --no-session` runs have no session file, so when dispatching headless
`pi -p` workers in this repository, pass
`--mode json --no-session --no-extensions --no-mcp --no-skills` so resident
mesh sessions and legacy global skills do not interfere, and record completed
runs explicitly with `observe <id> <log> --harness pi [--checkout PATH]
--exit-status "$rc"`.

Explicit observation stamps live Git `workspace` metadata from `PATH` (or the
caller's working directory when omitted) and retires the calling session's
matching passive work or review cursors so later proxy calls do not harvest the
orchestrator too. When an interactive orchestrator runs `brief`, `report`,
`submit` or `move` purely as a proxy for an externally observed run, set
`NEXTUP_PASSIVE_OBSERVE=0` on those calls as an additional explicit opt-out.
Native in-harness subagents can return text in memory without creating a
discoverable child run: explicitly `observe --harness` the subagent's own
session/transcript log whenever native subagents do not run discoverable
workflow commands themselves, passing `--review NAME` for reviews and
`--checkout <checkout>` when observing from elsewhere. In a worktree wave, pass
`--checkout <item-worktree>` on `observe --harness` once the worker's
`Item: <prefix>` commit exists in that worktree; an earlier base-checkout
observation does not contain the item patch. At closing review,
`checks/stage-isolation` accepts the same head, a wave-advanced descendant with
no new item commit, or a rebased/cherry-picked head with the same non-empty
ordered `git patch-id --stable` sequence for the item above the merge base.

A reviewer receives `brief <id> --review NAME --text`. Where the harness
supports schema-validating output, return the verdict and exact Markdown body
as data. Use an empty `<scratch>` directory outside the checkout for review
files and run one-shot `agy` from that scratch directory so it does not
auto-load `<checkout>/AGENTS.md` as an orchestrator session; pass
`--checkout <checkout>` when observing the review. Follow the fleet envelope's
credential guards (for standalone OAuth `claude -p`, always unset
`ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` and never pass `--bare`):

```sh
NEXTUP_PASSIVE_OBSERVE=0 nextup --root <root> brief <id> --review <name> --text > <scratch>/review.md
schema='{"type":"object","properties":{"verdict":{"type":"string","enum":["pass","fail"]},"body":{"type":"string"}},"required":["verdict","body"]}'
env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN \
  claude -p --model <fleet-review-model> --no-session-persistence \
  --tools "Read,Grep,Glob" --allowedTools "Read,Grep,Glob" \
  --disable-slash-commands --strict-mcp-config --setting-sources user \
  --effort <fleet-effort> --output-format json --json-schema "$schema" < <scratch>/review.md > <scratch>/review.json
rc=$?
nextup --root <root> observe <id> <scratch>/review.json --harness claude --review <name> --checkout <checkout> --exit-status "$rc"
# Or, with one-shot Antigravity (subshell leaves caller cwd unchanged):
(cd <scratch> && agy --output-format json --json-schema "$schema" -p "$(cat review.md)" > review.json)
rc=$?
nextup --root <root> observe <id> <scratch>/review.json --harness agy --review <name> --checkout <checkout> --exit-status "$rc"
```

Read `.structured_output.verdict` and `.structured_output.body` from
`<scratch>/review.json`. For a batched `brief <id1> <id2> ... --review <name>`
run, use per-item structured JSON `items: [{id, verdict, body}]` (requiring
every briefed id once and non-empty bodies, including passes) and map each
entry to its own `report <id> --review <name> ... --verdict ...` call.

A tool-enabled worker can instead write `review-body.md` and return only its
verdict. Record the body and verdict through `report --review` (passing
`NEXTUP_PASSIVE_OBSERVE=0` when already observed above); never scrape a verdict
from conversational narration. For an interactive or discoverable review
session, `report --review` harvests it passively. Bare `check` runs only
current-stage checks that are not already `met`; use `check --all` to force
every current-stage check to run again. Run bare `check` again after the review
when a declared check reads observations (such as `stage-isolation`): its
observation-store fingerprint makes a pre-review pending pass stale, and the
recheck judges the review before `move`.

## Operator inbox and escalation

After `review:architecture` passes with no unratified user-facing contracts or
near-tie forks, `architecting -> coordinating` remains autonomous by default. A
greenfield or high-blast-radius cross-cutting epic may optionally require
operator ratification before `coordinating` and Child 1: either opt into a
`reviewer = "person"` architecture review entering `coordinating`, or queue an
`operator` `decision` and hold the epic under the policy below.

When an act requires the operator, pause that item in the substrate and
continue unrelated work. With the operator pack installed here
(`[workflows.operator.*]` and `operator.md`), file an `operator` `decision` or
`task` into the `framing -> waiting` inbox and attach
`--add-depends-on <operator-id>@done`:

```sh
nextup --root <root> query --pickup --workflow operator --stage waiting
```

Fold the settled answer into the waiting item before resuming work.

With `[workflows.ux.*]` installed here, route open visual direction, token,
layout, journey, or tactile interaction choices on `dev` work to a `ux` item
(`--to exploring --workflow ux`) and attach
`<dev-id> --add-depends-on <ux-id>@done`. Do not file those choices as prose
`operator` multiple-choice decisions; discrete prose-settleable contract and
policy choices still use the escalation above. An unlocked aesthetic direction
waits for an interactive UX session, while a `person` `review:signoff` queues
for the operator with the pinned screenshots. Minor extensions of an
already-mocked pattern remain ordinary `dev` work.

## Commit practice

This project's commit practice:

- **Single-branch `main`.** All development lands on `main` unless an item
  explicitly calls for a feature branch or worktree; there is no branch per
  item. Commit on `main` (or on the item's declared branch when it has one),
  and the checks judge the current checkout.
- **Item changes committed alongside the work.** Commit the item's file and its
  history under the substrate root alongside the work they describe. Use a
  concise human subject line in every commit message (`<= 72` characters,
  without the item id or slug) and put `Item: <prefix>` at the end of the
  commit body, keeping commits readable and findable with
  `git log --grep="^Item: <prefix>$"`. Run `validate` before committing and
  commit before submitting when using this practice. Checks run in place in the
  item's current checkout and include uncommitted product changes, so an
  intentionally uncommitted state can also be judged honestly.
- **Scoped content subjects.** Each check's `subject` in
  `conventions/config.toml` (`tests`, `platform-lint`, `migrations`,
  `doc-links`, `integration`, `e2e`) names the paths whose change makes its
  verdict stale; NextUp hashes content subjects on every read, list queries
  included. When a new source path should trigger a check, add it to that
  check's `subject` rather than widening another check. Keep standing docs
  synchronized with every behavior change, using current-state wording and
  never citing work-item ids or item paths in standing docs.

### Landing policy

Work lands directly on `main` (or merges back to `main` when an item explicitly
declared a campaign/feature branch). Required checks and reviews pass first;
when `main` has moved ahead of a local checkout or branch, rebase onto `main`
and re-run checks whose selected bytes changed before closing (`move <id> --to
done`). Pushing to remotes, tagging, and releases remain separate
operator-confirmed acts.

The closing review hashes `Acceptance`, `Design` (when present), and the stable
patch ids of commits carrying `Item: <prefix>` via `checks/item-patch`
(commits confined to `$NEXTUP_ROOT` do not alter `checks/item-patch`): rebase,
fast-forward and `--no-ff` merges preserve a passing verdict when the item's
attributed patches are unchanged, whereas squashing multiple attributed
commits, changing patch content, or adding a non-substrate attributed commit
after the pass stales it and requires a fresh `submit` and review round.

### Separate substrate worktree (optional)

When `<root>` is mounted as a separate Git worktree, such as an orphan
`substrate` branch, commit substrate changes with `git -C <root> commit`
rather than the product checkout's Git command. In a fresh clone, this recipe
fetches and mounts the branch at `.work` and is safe to repeat:

```sh
git fetch origin substrate
test -e .work || git worktree add --track -b substrate .work origin/substrate
git -C .work pull --rebase
```

For a commit scoped to one id prefix, start with no other staged changes and an
otherwise clean tracked worktree. These three lines stage only the prefix's
item and record files, commit them, rebase, and push:

```sh
(cd .work && for pat in 'backlog/<prefix>-*' 'open/<prefix>-*' 'closed/<prefix>-*' 'records/items/<prefix>.jsonl' 'records/observations/<prefix>.jsonl'; do test -z "$(git status --porcelain -- "$pat")" || git add -A -- "$pat"; done)
git -C .work commit -m "<message>"
git -C .work pull --rebase && git -C .work push
```
