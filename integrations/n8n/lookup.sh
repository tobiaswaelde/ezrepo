#!/usr/bin/env bash
# Looks for package updates of one allowlisted repository and prints the result as one JSON object.
#
# Usage: lookup.sh <owner/repository>
#
# The script reads the repository only: it makes a shallow clone in a temporary directory and runs Renovate in lookup
# mode on it. Each line of the allowlist holds a repository name and its clone URL, separated by a space.
#
# Optional environment variables:
#   EZREPO_RUNNER_HOME      Directory with repositories.txt, renovate-lookup.json, updates.json, and github-token
#                           (default: script directory)
#   RENOVATE_IMAGE          Renovate container image
#   LOOKUP_TIMEOUT          Maximum duration of the Renovate run (default: 15m)
set -euo pipefail

repository=${1:-}
home=${EZREPO_RUNNER_HOME:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}
image=${RENOVATE_IMAGE:-ghcr.io/renovatebot/renovate:45.55.0}

clone_url=$(awk -v name="$repository" '$1 == name { print $2; exit }' "$home/repositories.txt")
if [[ -z $repository || -z $clone_url ]]; then
  echo 'The repository is not on the allowlist of this host.' >&2
  exit 3
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
captured_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
GIT_TERMINAL_PROMPT=0 git clone --quiet --depth 1 -- "$clone_url" "$work/repository"
commit_sha=$(git -C "$work/repository" rev-parse HEAD)
mkdir "$work/output"

# A token without any scopes lets Renovate look up public GitHub releases, for example of GitHub Actions.
if [[ -r $home/github-token ]]; then
  GITHUB_COM_TOKEN=$(<"$home/github-token")
  export GITHUB_COM_TOKEN
fi

if ! timeout "${LOOKUP_TIMEOUT:-15m}" docker run --rm --user "$(id -u):0" \
  --volume "$work/repository:/usr/src/app:ro" \
  --volume "$work/output:/output" \
  --volume "$home/renovate-lookup.json:/config.json:ro" \
  --workdir /usr/src/app \
  --env RENOVATE_CONFIG_FILE=/config.json \
  --env RENOVATE_REPORT_TYPE=file \
  --env RENOVATE_REPORT_PATH=/output/report.json \
  --env GITHUB_COM_TOKEN \
  "$image" >"$work/output/log" 2>&1; then
  tail -n 20 "$work/output/log" >&2
  exit 1
fi

printf '{"capturedAt":"%s","commitSha":"%s","report":' "$captured_at" "$commit_sha"
cat "$work/output/report.json"
# The workflow tells ezRepo which repair rules are configured for the repository.
printf ',"updateSettings":'
if [[ -r $home/updates.json ]]; then cat "$home/updates.json"; else printf '{}'; fi
printf '}\n'
