# Documentation

Keep standing documents true for the current state of the project. Update every
assertion made untrue by the change, and follow affected links and references
to renamed, moved or removed material. Replace stale wording in place rather
than retaining a historical account in the standing document.

Where the work produces documentation, that documentation carries the truth of
the change: a reader gets the current state from the docs alone, and the docs
stand on their own without citing the work item that produced them. Keep in
the item what the docs do not hold, such as the decision and what remains
open.

Include affected documentation in the item's delivery; do not exclude it in
Boundaries. Never cite work-item IDs in standing documentation: the item and
Git history carry that provenance.

## READMEs are human orientation

READMEs serve people cloning the repo, browsing the forge or contributing:
what a directory is, how to acquire gitignored material, how to read the
artifacts without an agent. Do not restate agent conventions, item shapes or
workflow rules (those live in `AGENTS.md`, `.agents/skills/` and
`.work/orchestrator.md`), do not duplicate the file tree, and never use a
README as a progress or session log. A README earns its place by filling an
orientation gap; a passing link check is not proof the wording is still true.

## Path references

- A reference a reader may click is a file-relative Markdown link,
  `[text](../foo.md)`, anchored to the source document's directory.
- A prose mention of a file is a backticked repo-rooted path, for example
  `apps/api/src/config.ts` or `docs/streaming.md`. Never backtick a
  `..`-relative path (the link checker cannot validate it) or an absolute
  machine path.
- Durable artifacts (rules, `docs/*.md`, `README.md`, `AGENTS.md`,
  `.research/analysis/positions/`) never link or cite into `.work/` items
  (`backlog/`, `open/`, `closed/`); name the behaviour or the durable output
  instead. Items freely reference durable substrate; the reverse is the
  violation. `scripts/check-doc-links.py` enforces both directions.
- Write links so they survive a viewer render, the link checker and any cwd
  an agent runs from.
