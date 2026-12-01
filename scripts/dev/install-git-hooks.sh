#!/usr/bin/env bash
# Install the pre-commit hooks declared in .pre-commit-config.yaml (gitleaks,
# the doc-link check, file hygiene) into the git checkout that holds this repo.
#
# A fresh checkout carries no hooks, so the checks in that config only run
# where they have been installed. scripts/dev/start-dev.sh runs this script on
# every dev start; it is idempotent and safe to run on its own.
#
# pre-commit is taken from PATH when it is there (pipx, brew, a package
# manager), else from the per-user pip install the devcontainer makes, and is
# installed that way when it is missing altogether.
#
# Usage: bash scripts/dev/install-git-hooks.sh
# Exit: 0 hooks installed; non-zero when they are not, with the reason on stderr.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

say() { echo "install-git-hooks: $*" >&2; }

# pre-commit needs a git directory it can write to. A submodule opened out of
# its enclosing checkout keeps its git directory elsewhere and may not see it.
if ! git rev-parse --git-dir >/dev/null 2>&1; then
  say "no usable git directory at $REPO_ROOT, so there is nowhere to install the hooks."
  exit 1
fi

pre_commit=()
if command -v pre-commit >/dev/null 2>&1; then
  pre_commit=(pre-commit)
elif python3 -c "import pre_commit" >/dev/null 2>&1; then
  pre_commit=(python3 -m pre_commit)
else
  say "pre-commit is not installed; installing it for this user (python3 -m pip install --user pre-commit)"
  if ! python3 -m pip install --user pre-commit; then
    say "could not install pre-commit. Install it yourself (pipx, brew or your package manager), then re-run this script."
    exit 1
  fi
  pre_commit=(python3 -m pre_commit)
fi

"${pre_commit[@]}" install
echo "install-git-hooks: pre-commit hooks installed (gitleaks, doc-link check, file hygiene)"
