#!/usr/bin/env bash
# Performs approved ezRepo jobs for repositories that are allowed in updates.json.
#
# Usage:
#   apply.sh start <job id> <owner/repository> <job as Base64-encoded JSON>
#   apply.sh status <job id>
#
# "start" returns immediately and never runs the same job twice at the same time. "status" prints {"running":true} or the
# result as one JSON object. Jobs run one after the other. The host needs Bash and Docker only.
#
# Optional environment variables:
#   EZREPO_RUNNER_HOME      Directory with the other files of the runner (default: script directory)
#   EZREPO_RUNNER_STATE     Directory for running jobs and their logs (default: ~/.local/state/ezrepo-runner)
#   RENOVATE_IMAGE          Renovate container image
#   APPLY_TIMEOUT           Maximum duration of one step (default: 30m)
set -euo pipefail

script=$(realpath "${BASH_SOURCE[0]}")
home=${EZREPO_RUNNER_HOME:-$(dirname "$script")}
state=${EZREPO_RUNNER_STATE:-$HOME/.local/state/ezrepo-runner}
image=${RENOVATE_IMAGE:-ghcr.io/renovatebot/renovate:45.55.0}

fail() {
  echo "$1" >&2
  exit "${2:-2}"
}

# Runs one container of the job and removes it even when the time limit stopped the client.
run_container() {
  local status=0
  timeout "${step_timeout:-${APPLY_TIMEOUT:-30m}}" docker run --rm --name "$container" \
    --cap-drop ALL --security-opt no-new-privileges "$@" || status=$?
  docker rm --force "$container" >/dev/null 2>&1 || true
  return "$status"
}

# Runs apply.mjs with the write token.
run_trusted() {
  RENOVATE_TOKEN=$(<"$home/update-token")
  export RENOVATE_TOKEN
  run_container --user "$(id -u):0" \
    --volume "$work:/work" \
    --volume "$home/apply.mjs:/runner/apply.mjs:ro" \
    --volume "$home/updates.json:/runner/updates.json:ro" \
    --env RENOVATE_TOKEN --env "REPAIR_STATUS=${2:-}" \
    "$image" node /runner/apply.mjs "$1"
}

# Runs the coding session of an AI repair. This container gets the password of OpenCode, but not the write token.
run_coding() {
  local directory step_timeout
  directory=$(<"$work/coding-directory")
  # The session is interrupted at its own time limit. This one only stops a step that hangs.
  step_timeout=$(($(<"$work/coding-seconds") + 300))
  if [[ ! -d $directory/.git || ! -d $directory.ezrepo ]]; then
    echo "$directory must be a Git repository, and the directory $directory.ezrepo must exist." >&2
    return 2
  fi
  OPENCODE_PASSWORD=$(<"$home/opencode-password")
  export OPENCODE_PASSWORD
  # The group of the project gives both the runner and OpenCode access to the worktree.
  run_container --user "$(id -u):$(stat --format %g "$directory.ezrepo")" --network host \
    --volume "$work/coding.json:/work/coding.json:ro" \
    --volume "$work/git:/work/git:ro" \
    --volume "$work/changes:/work/changes" \
    --volume "$home/ai-repair.mjs:/runner/ai-repair.mjs:ro" \
    --volume "$directory:$directory" \
    --volume "$directory.ezrepo:$directory.ezrepo" \
    --env HOME=/tmp --env OPENCODE_PASSWORD \
    "$image" node /runner/ai-repair.mjs
}

# Performs the steps of one job and writes result.json.
run_job() {
  local status=0
  run_trusted start || status=$?
  if [[ $status -eq 0 && -f $work/repair-rule ]]; then
    local repair_status=0
    # No token, no Git directory, and no other mount than the files of the branch.
    env -u RENOVATE_TOKEN docker pull --quiet "$(<"$work/repair-image")" || true
    run_container --user "$(id -u):$(id -g)" \
      --volume "$work/files:/repository" \
      --volume "$home/repair.sh:/runner/repair.sh:ro" \
      --entrypoint bash \
      "$(<"$work/repair-image")" /runner/repair.sh "$(<"$work/repair-rule")" || repair_status=$?
    if [[ $repair_status -eq 124 ]]; then status=124; else run_trusted finish-repair "$repair_status" || status=$?; fi
  elif [[ $status -eq 0 && -f $work/coding.json ]]; then
    local coding_status=0
    # A subshell, so that the write token is not in the environment.
    (unset RENOVATE_TOKEN && run_coding) || coding_status=$?
    if [[ $coding_status -eq 124 ]]; then status=124; else run_trusted finish-ai-repair "$coding_status" || status=$?; fi
  fi
  if [[ $status -eq 124 ]]; then
    echo '{"outcome":"FAILED","errorCode":"TIME_LIMIT"}' >"$work/result.json"
  elif [[ $status -ne 0 || ! -f $work/result.json ]]; then
    echo '{"outcome":"FAILED","errorCode":"INTERNAL"}' >"$work/result.json"
  fi
}

action=${1:-}
id=${2:-}
[[ $id =~ ^[0-9a-f-]{36}$ ]] || fail 'The job ID is not valid.'
job=$state/jobs/$id
work=$job/work
container=ezrepo-$id

case $action in
  start)
    repository=${3:-}
    [[ $repository =~ ^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)+$ ]] || fail 'The repository name is not valid.'
    umask 077
    mkdir -p "$state/jobs" "$state/locks"
    exec 8>"$state/locks/$id"
    if ! flock --nonblock 8; then
      echo '{"running":true}'
      exit 0
    fi
    # Logs of finished jobs are kept for a week.
    find "$state/jobs" -mindepth 1 -maxdepth 1 -mtime +7 -exec rm -rf {} +
    rm -rf "$job"
    mkdir -p "$work"
    base64 --decode <<<"${4:-}" >"$work/job.json"
    echo "$repository" >"$work/repository"
    # The background process inherits lock 8 and holds it until the job ends.
    setsid "$script" run "$id" </dev/null >"$job/log" 2>&1 &
    echo '{"running":true}'
    ;;
  run)
    docker rm --force "$container" >/dev/null 2>&1 || true
    # A coding session may take hours, so it does not block the other jobs.
    queue=queue
    if grep --quiet '"kind":"AI_REPAIR"' "$work/job.json"; then queue=ai-queue; fi
    exec 7>"$state/locks/$queue"
    flock 7
    run_job
    mv "$work/result.json" "$job/result.json"
    rm -rf "$work"
    ;;
  status)
    [[ -d $job ]] || fail 'The job is unknown.' 4
    if ! flock --nonblock "$state/locks/$id" true; then
      echo '{"running":true}'
    elif [[ -f $job/result.json ]]; then
      cat "$job/result.json"
    else
      fail 'The job was interrupted.' 4
    fi
    ;;
  *)
    fail 'Usage: apply.sh start <job id> <owner/repository> <job> | apply.sh status <job id>'
    ;;
esac
