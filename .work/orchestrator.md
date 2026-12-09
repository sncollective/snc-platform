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

Follow the global fleet routing envelope (`~/.gemini/config/AGENTS.md` /
`~/.pi/agent/AGENTS.md`) for eligible model families, quota guards, and
cross-family review separation. Work and review may run warm in the
orchestrating session, in a fork that inherits its context, or cold in a fresh
agent — choose routes per act rather than fixing one route for the whole item:

| Act | Platform routing policy |
| --- | --- |
| `designing` | warm in the orchestrating session by default; fork for sustained reading; cold Gemini / delegated designer when isolation or another family is warranted |
| `implementing` | cold headless Pi worker (`kimi-coding/k3.1-pro` or `zai/glm-5.4` at `--thinking high`) or Gemini subagent in `agy`; small contextual acts inline |
| each review | cold cross-family reviewer from a distinct family than the author (default: standalone OAuth `claude -p` for Gemini/Kimi/GLM-authored work; Gemini 4 high for Claude-authored work; never GLM as primary reviewer) |

Single, batched and fanned-out acts use the same context choices within the
write-surface bounds and launch recipes below.

## Launching assignees and reviewers

An assignee receives `brief <id1> [<id2> ...] --text` as its whole prompt, or a
pointer naming only that command, the root and checkout. Read that brief again
whenever an item enters a stage, including when the same warm session continues
from designing to implementing, so the new stage's brief applies. Its final
work report returns through the launch recipe; per-run instructions belong in a
brief.

Successful `brief`, `report`, `submit` and `move` calls capture run windows
passively in recognized Pi, Claude Code and Antigravity sessions. `brief`
writes an untracked cursor and a later command harvests it; no lifecycle hooks
or hand-cut turn windows are needed. Ephemeral `pi -p --no-session` runs have
no session file, so when dispatching headless `pi -p` workers in this
repository, pass `--mode json --no-session --no-extensions --no-mcp --no-skills`
so resident mesh sessions and legacy global skills do not interfere, and record
completed runs explicitly with `observe <id> <log> --harness pi --exit-status
"$rc"`.

A reviewer receives `brief <id> --review NAME --text`. Where the harness
supports schema-validating output, return the verdict and exact Markdown body
as data. When launching a headless reviewer as a proxy from the orchestrating
session, set `NEXTUP_PASSIVE_OBSERVE=0` on the proxy `brief --review` / `report
--review` calls and record the reviewer's own output with `observe --review`
so passive capture does not attribute the review to the orchestrator's session.
For example, with standalone OAuth Claude Code (always unset API key vars and
never pass `--bare`) or Antigravity:

```sh
NEXTUP_PASSIVE_OBSERVE=0 nextup --root <root> brief <id> --review <name> --text > review.md
schema='{"type":"object","properties":{"verdict":{"type":"string","enum":["pass","fail"]},"body":{"type":"string"}},"required":["verdict","body"]}'
env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN \
  claude -p --model sonnet --no-session-persistence \
  --tools "Read,Grep,Glob" --allowedTools "Read,Grep,Glob" \
  --disable-slash-commands --strict-mcp-config --setting-sources user \
  --effort high --output-format json --json-schema "$schema" < review.md > review.json
rc=$?
nextup --root <root> observe <id> review.json --harness claude --review <name> --exit-status "$rc"
# Or, with Antigravity (within gatekeeper rules):
agy --output-format json --json-schema "$schema" -p "$(cat review.md)" > review.json
rc=$?
nextup --root <root> observe <id> review.json --harness agy --review <name> --exit-status "$rc"
```

Read `.structured_output.verdict` and `.structured_output.body` from the
result. A tool-enabled worker can instead write `review-body.md` and return
only its verdict. Record the body and verdict through `report --review`
(passing `NEXTUP_PASSIVE_OBSERVE=0` when already observed above); never scrape a
verdict from conversational narration. For an interactive or discoverable review
session, `report --review` harvests it passively. Run `check` again after
`report --review` when a declared check reads observations (such as
`stage-isolation`): its observation-store fingerprint makes a pre-review
pending pass stale, and the recheck judges the review before `move`.

## Operator inbox and escalation

When an act requires the operator, pause that item in the substrate and
continue unrelated work. On a `dev`-only root without the `operator` workflow
(`[workflows.operator.*]`), hold the blocked item directly (`hold <id> --reason
"Waiting on operator: <question and options>." --who <actor>`, or extending a
round-limit hold), ask in conversation, and unhold once answered. With the
operator pack installed here (`[workflows.operator.*]` and `operator.md`),
file an `operator` `decision` or `task` into the `framing -> waiting` inbox
instead and attach `--add-depends-on <operator-id>@done`:

```sh
nextup --root <root> query --pickup --workflow operator --stage waiting
```

Fold the settled answer into the waiting item before resuming work.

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
