---
id: "y31nbhts-install-pre-commit-on-the-dev-host-so-the-git-hooks-run"
title: "Install pre-commit on the dev host so the git hooks run"
created: "2026-12-01T16:58:40Z"
updated: "2026-12-09T05:54:02Z"
workflow: "operator"
kind: "task"
stage: "done"
---
## What

The dev bootstrap now installs the repository's pre-commit hooks (gitleaks, the doc-link
check, file hygiene), but this host has neither `pre-commit` nor `pip`, so the installer
reports "NOT installed" and commits made here still skip those checks.

Install pre-commit by whichever route suits the host (for example `pipx install
pre-commit`, or the distribution package), then run from the platform repository:

```
bash scripts/dev/install-git-hooks.sh
```

Two things to know before doing it:

- Git shares one hooks directory across every worktree of the repository, so once
  installed the hooks run on agent commits too, including those made by workers in
  temporary worktrees.
- The first hook run downloads the hook repositories and builds gitleaks into
  `~/.cache/pre-commit`, which needs network access. Run `pre-commit run --all-files` once
  from an unrestricted shell so later commits from restricted shells do not fail on that.

## Done when

- `bash scripts/dev/install-git-hooks.sh` prints that the hooks are installed, and a commit
  in the platform repository runs them.

## Evidence

- `scripts/dev/install-git-hooks.sh` and its step in `scripts/dev/start-dev.sh`, added
  2026-12-01.
- On 2026-12-01 the git directory's `hooks/` held only the sample files.

## Resolution

- Installed `pre-commit` 4.2.0 from Debian 13 (`apt`) on the dev host on 2026-12-08.
- Ran `bash scripts/dev/install-git-hooks.sh` (installed `.git/hooks/pre-commit`) and warmed
  `~/.cache/pre-commit` (including `gitleaks`) with `pre-commit run --all-files`.
- Aligned `scripts/check-doc-links.py --files` with full-repo walk scope so `pre-commit run
  --all-files` passes all 6 hooks (`trailing-whitespace`, `end-of-file-fixer`, `check-yaml`,
  `check-json`, `gitleaks`, `check-doc-links`).
