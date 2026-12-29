#!/usr/bin/env bash
# Performs one ezRepo task for an issue or pull request of a repository that is allowed in work-items.json.
#
# Usage: work-item.sh <owner/repository> <task as Base64-encoded JSON>
#
# Prints the result as one JSON object. Without a result, for example because the provider is not available, the exit code
# is not 0 and ezRepo offers the task again later. The host needs Bash and Docker only.
#
# Optional environment variables:
#   EZREPO_RUNNER_HOME      Directory with work-item.mjs, work-items.json, and work-item-token (default: script directory)
#   NODE_IMAGE              Node.js container image
#   WORK_ITEM_TIMEOUT       Maximum duration (default: 5m)
set -euo pipefail

home=${EZREPO_RUNNER_HOME:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}
repository=${1:-}
task=${2:-}
if [[ ! $repository =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ || ! $task =~ ^[A-Za-z0-9+/]+=*$ ]]; then
  echo 'Usage: work-item.sh <owner/repository> <task as Base64-encoded JSON>' >&2
  exit 2
fi

WORK_ITEM_TOKEN=$(<"$home/work-item-token")
export WORK_ITEM_TOKEN
exec timeout "${WORK_ITEM_TIMEOUT:-5m}" docker run --rm --user "$(id -u):$(id -g)" \
  --cap-drop ALL --security-opt no-new-privileges --read-only \
  --volume "$home/work-item.mjs:/runner/work-item.mjs:ro" \
  --volume "$home/work-items.json:/runner/work-items.json:ro" \
  --env WORK_ITEM_TOKEN \
  "${NODE_IMAGE:-node:24-alpine}" node /runner/work-item.mjs "$repository" "$task"
