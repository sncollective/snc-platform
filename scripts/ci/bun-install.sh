#!/usr/bin/env bash
set -euo pipefail

# Bun 1.3 leaks the workspace root package.json into npm_package_json when
# running dependency lifecycle scripts, causing re2's install-from-cache to
# fetch from code.s-nc.org (and skip verify-build) before falling back to
# `node-gyp -j max rebuild`.
#
# Installing with --ignore-scripts avoids the broken Bun lifecycle env and
# avoids compiling C++ from source across parallel CI containers; we then
# fetch and SHA-256-verify re2's official prebuilt directly with re2's own
# package.json whenever build/Release/re2.node is missing or ABI-mismatched.

bun install --frozen-lockfile --ignore-scripts

bun_bin="$(command -v bun)"
for re2_dir in node_modules/.bun/re2@*/node_modules/re2; do
  [ -d "$re2_dir" ] || continue
  if [ -f "$re2_dir/build/Release/re2.node" ] && (cd "$re2_dir" && node scripts/verify-build.js >/dev/null 2>&1); then
    continue
  fi
  echo "==> Fetching prebuilt re2 native addon in $re2_dir..."
  (
    cd "$re2_dir"
    npm_package_json=package.json \
    npm_execpath="$bun_bin" \
    node ../.bin/install-from-cache \
      --artifact build/Release/re2.node \
      --host-var RE2_DOWNLOAD_MIRROR \
      --skip-path-var RE2_DOWNLOAD_SKIP_PATH \
      --skip-ver-var RE2_DOWNLOAD_SKIP_VER \
      --force-build-var RE2_DOWNLOAD_FORCE_BUILD
  )
done
