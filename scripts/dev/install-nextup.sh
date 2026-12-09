#!/usr/bin/env bash
# Install the pinned NextUp CLI — the `nextup` binary behind `.work/`.
#
# NextUp is the work-tracking CLI; AGENTS.md asks for `nextup validate` before
# every commit. The devcontainer runs this script when it is created
# (postCreateCommand); a setup outside the container runs it once by hand.
#
# The executable is the static Linux x86_64 release of the version pinned
# below, taken from the project's Forgejo releases. Nothing is installed until
# the downloaded tarball matches the SHA-256 published beside it. Moving the
# pin is a one-line change here.
#
# Where it goes: NEXTUP_INSTALL_DIR when that is set, else /usr/local/bin (on
# PATH for every shell) — written directly when the directory is writable,
# otherwise through passwordless sudo. When neither is possible the executable
# goes to ~/.local/bin, and the script says when its directory is not on PATH.
# Without NEXTUP_INSTALL_DIR, a nextup of the pinned version already on PATH
# ends the run: nothing is downloaded or replaced.
#
# Needs curl, tar, awk and coreutils (sha256sum, install, mktemp).
#
# Usage: bash scripts/dev/install-nextup.sh
# Exit: 0 nextup is installed at the pinned version; non-zero when it is not,
#       with the reason on stderr.
set -euo pipefail

readonly NEXTUP_VERSION="0.4.1"
readonly RELEASES_URL="https://code.s-nc.org/Kevoun/NextUp/releases/download"
readonly TARGET="x86_64-unknown-linux-musl"

say() { echo "install-nextup: $*" >&2; }

# `nextup --version` prints `nextup <version> (<build>)`; empty when there is no nextup on PATH.
version_on_path() {
  nextup --version 2>/dev/null | awk '{ print $2 }' || true
}

os="$(uname -s)"
machine="$(uname -m)"
if [[ "$os" != "Linux" || "$machine" != "x86_64" ]]; then
  say "the pinned release is a static Linux x86_64 binary, and this host is ${os} ${machine}."
  say "build nextup ${NEXTUP_VERSION} from a NextUp source checkout instead:"
  say "cargo install --locked --path /path/to/nextup --bin nextup"
  exit 1
fi

on_path="$(version_on_path)"
if [[ -z "${NEXTUP_INSTALL_DIR:-}" && "$on_path" == "$NEXTUP_VERSION" ]]; then
  echo "nextup ${NEXTUP_VERSION} is already on PATH at $(command -v nextup)"
  exit 0
fi

name="nextup-${NEXTUP_VERSION}-${TARGET}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if ! curl -fsSL -o "$work/$name.tar.gz" "$RELEASES_URL/v$NEXTUP_VERSION/$name.tar.gz" \
  || ! curl -fsSL -o "$work/$name.tar.gz.sha256" "$RELEASES_URL/v$NEXTUP_VERSION/$name.tar.gz.sha256"; then
  say "could not download the ${name} release from ${RELEASES_URL} — nothing was installed."
  exit 1
fi

# The sidecar names the tarball, so it is checked from inside the work directory.
if ! (cd "$work" && sha256sum --check --strict "$name.tar.gz.sha256"); then
  say "the downloaded tarball does not match its published SHA-256 — nothing was installed."
  exit 1
fi

tar -xzf "$work/$name.tar.gz" -C "$work" "$name/nextup"
extracted="$work/$name/nextup"

dest="${NEXTUP_INSTALL_DIR:-/usr/local/bin}"
mkdir -p "$dest" 2>/dev/null || true
if ! install -m 0755 "$extracted" "$dest/nextup" 2>/dev/null; then
  # A system directory such as /usr/local/bin is not writable by this user.
  if sudo -n true 2>/dev/null; then
    sudo -n mkdir -p "$dest"
    sudo -n install -m 0755 "$extracted" "$dest/nextup"
  else
    dest="$HOME/.local/bin"
    mkdir -p "$dest"
    install -m 0755 "$extracted" "$dest/nextup"
  fi
fi

# The installed file has to run here and report the pin: a file that cannot be
# executed, or is not the pinned release, is a failed install.
if ! reported="$("$dest/nextup" --version 2>/dev/null)" || [[ "$reported" != "nextup $NEXTUP_VERSION "* ]]; then
  say "${dest}/nextup does not report nextup ${NEXTUP_VERSION} (got: '${reported}')."
  exit 1
fi

if [[ -n "$on_path" ]]; then
  say "nextup ${on_path} is first on PATH at $(command -v nextup); the pinned ${NEXTUP_VERSION} is at ${dest}/nextup."
fi
case ":${PATH:-}:" in
  *":$dest:"*) ;;
  *) say "${dest} is not on PATH — add it before calling nextup from this shell." ;;
esac
echo "nextup ${NEXTUP_VERSION} installed to ${dest}/nextup"
