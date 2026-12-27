#!/usr/bin/env bash
# Runs one repair rule on the files of an update branch. apply.sh starts it in a container without any credentials,
# because the rules execute code of the repository and its packages.
#
# Usage: repair.sh <rule>
set -euo pipefail

export COREPACK_ENABLE_DOWNLOAD_PROMPT=0 HOME=/tmp
cd /repository

# pnpm would otherwise create its store in the repository, which is a separate mount.
pnpm_options=(--ignore-scripts --store-dir /tmp/pnpm-store)

# Newer Node.js images do not contain Corepack.
run_corepack() {
  if command -v corepack >/dev/null; then corepack "$@"; else npx --yes corepack "$@"; fi
}

case ${1:-} in
  regenerate-lockfile)
    if [[ -f pnpm-lock.yaml ]]; then
      run_corepack pnpm install --lockfile-only --no-frozen-lockfile "${pnpm_options[@]}"
    elif [[ -f yarn.lock ]]; then
      run_corepack yarn install --mode=update-lockfile
    elif [[ -f package-lock.json ]]; then
      npm install --package-lock-only --ignore-scripts
    fi
    ;;
  format)
    if [[ -f pnpm-lock.yaml ]]; then
      run_corepack pnpm install --frozen-lockfile "${pnpm_options[@]}"
      run_corepack pnpm run format
    elif [[ -f yarn.lock ]]; then
      run_corepack yarn install --immutable --mode=skip-build
      run_corepack yarn run format
    elif [[ -f package-lock.json ]]; then
      npm ci --ignore-scripts
      npm run format
    fi
    ;;
  *)
    echo 'Unknown repair rule.' >&2
    exit 2
    ;;
esac
