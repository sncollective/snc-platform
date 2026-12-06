# Operator inbox guide

The optional `operator` workflow separates decisions and privileged tasks from
agent pickup. Items and retained history remain the durable state. Use the
selected substrate root explicitly in commands, or omit `--root <root>` for
`./.work`.

## Frame, wait, and resolve

An operator `decision` or `task` at `framing` is in the orchestrator's court.
Read the item, assemble its required intake sections, and move it deliberately
to `waiting`:

```sh
nextup --root <root> query --pickup --workflow operator --stage framing
nextup --root <root> move <id> --to waiting --reason "Ready for the operator." --who <actor>
```

A decision needs Question, Context, Options and Recommendation before waiting,
then Answer before done. A task needs What and Done when before waiting, then
Resolution before done. The workflow has no work brief, submission, review or
check: writing the answer or resolution changes readiness to `ready-to-move`.

Keep the human inbox separate from agent work:

```sh
nextup --root <root> query --pickup --workflow operator --stage waiting
nextup --root <root> query --pickup --workflow dev
```

When an operator answers with another question, move the item back to `framing`
with that reason so it leaves the waiting inbox until the follow-up is
answered. After an answer or resolution, read it and fold the settled facts
into every item it unblocks before resuming worker dispatch. Close explicitly
with `move <id> --to done`, or use `withdrawn` when the request will not be
completed. An exact `until = "done"` dependency releases only at done, not at
withdrawn.
