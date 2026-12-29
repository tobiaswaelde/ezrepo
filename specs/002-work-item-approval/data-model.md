# Data Model: Approve and Automate Issues and Pull Requests

Each model and enum gets its own Prisma schema file. All models have `id`, `createdAt`, and `updatedAt`.

## Changed models

| Model                   | Change                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Repository`            | Add `codingAgent` (`CLAUDE`, `CODEX`, `OPENCODE`, `CUSTOM`, default `OPENCODE`), `labelsEnabledAt`, `mergesEnabledAt`, `agentTasksEnabledAt` (all nullable, null means disabled), and `agentTimeLimitMinutes` (default 120) |
| `ApplicationSettings`   | Add `statusLabels` (JSON object with one optional name per status, validated as a DTO)                                                                                                                                      |
| `Runner`                | `tokenHash` and `tokenPrefix` become nullable. New runners use API tokens                                                                                                                                                   |
| `NotificationEventType` | Add `WORK_ITEM_ACTION_REQUIRED` and `WORK_ITEM_STATUS_CHANGED`                                                                                                                                                              |
| `NotificationDelivery`  | Add `workItemId`                                                                                                                                                                                                            |

`Repository` keeps its `codingProjectKey` as the project reference and its current validation (at most 100 characters, letters, digits, `.`, `_`, and `-`). It is a name, never a path. The runner API returns it together with `codingAgent`. The web application labels the field by agent:

| `codingAgent` | Label               | Reference                                                      |
| ------------- | ------------------- | -------------------------------------------------------------- |
| `OPENCODE`    | OpenChamber project | Name of the project in OpenChamber                             |
| `CLAUDE`      | Claude Code project | Name of the project folder in which Claude Code runs           |
| `CODEX`       | Codex project       | Name of the project folder in which Codex runs                 |
| `CUSTOM`      | Project reference   | Any name that the own script of the user in the runner accepts |

The AI repair of package updates still supports only OpenCode. For another agent, it reports `AGENT_NOT_SUPPORTED` instead of using a wrong tool.

Default labels are `ezrepo-approved`, `ezrepo-planned`, `ezrepo-in-progress`, `ezrepo-in-review`, `ezrepo-done`, `ezrepo-rejected`, and `ezrepo-failed`. `NEW` has none. Names must be unique, without commas, and have at most 50 characters.

## New models

| Model                | Key fields                                                                                                                                                                                                                                                                                                       | Rules                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WorkItem`           | `repositoryId`, `kind` (`ISSUE`, `PULL_REQUEST`), `issueId`, `pullRequestId`, `state`, `stateReason`, `stateChangedAt`, `approvedFingerprint`, `approvedTitle`, `approvedBody`, `approvedHeadSha`, `approvedTargetBranch`, `branchName`, `linkedPullRequestId`, `updateRequestId`, `appliedLabel`, `announcedAt` | Exactly one of `issueId` and `pullRequestId` is set, and each is unique. Deleted with its issue or pull request. `updateRequestId` marks the pull request of a package update, which is decided there |
| `WorkItemPlan`       | `workItemId`, `revision`, `body` (at most 60,000 characters), `commitSha`, `commentUrl`                                                                                                                                                                                                                          | Unique by item and revision. Never changed                                                                                                                                                            |
| `WorkItemDecision`   | `workItemId`, `kind` (`APPROVE`, `APPROVE_PLAN`, `REQUEST_CHANGES`, `REJECT`, `RETRY`, `WITHDRAW`, `RECONSIDER`), `comment` (only for `REQUEST_CHANGES`, at most 10,000 characters), `fingerprint`, `userId`, `username`                                                                                         | Append-only                                                                                                                                                                                           |
| `WorkItemTransition` | `workItemId`, `fromState`, `toState`, `reason`, `decisionId`                                                                                                                                                                                                                                                     | Append-only history. Without `decisionId`, the change was automatic                                                                                                                                   |
| `WorkItemTask`       | `workItemId`, `kind` (`LABEL`, `MERGE`, `PLAN`, `IMPLEMENT`), `key`, `decisionId`, `payload` (validated JSON), `status`, `leaseId`, `leaseExpiresAt`, `attempt`, `errorCode`, `startedAt`, `finishedAt`                                                                                                          | Unique by item, kind, and key. The key is the decision for `MERGE`, `PLAN`, and `IMPLEMENT`, and the transition for `LABEL`                                                                           |
| `AgentSession`       | `workItemId` (unique), `externalId` (at most 128 characters from `A-Z a-z 0-9 _ -`), `agent`, `lastUsedAt`                                                                                                                                                                                                       | One current chat per issue. A new chat, or a change of the agent, replaces the reference                                                                                                              |
| `PromptTemplate`     | `kind` (`PLAN`, `IMPLEMENT`, `REQUEST_CHANGES`), `scopeKey` (`global` or a repository ID), `repositoryId`, `body` (at most 20,000 characters), `updatedByUserId`                                                                                                                                                 | Unique by kind and `scopeKey`. Without a row, the built-in text applies                                                                                                                               |
| `ApiToken`           | `userId`, `name`, `tokenHash`, `tokenPrefix`, `permissions`, `allRepositories`, `runnerId`, `expiresAt`, `lastUsedAt`, `revokedAt`                                                                                                                                                                               | Prefix `ezrepo_api_`, plaintext shown once                                                                                                                                                            |
| `ApiTokenRepository` | `apiTokenId`, `repositoryId`                                                                                                                                                                                                                                                                                     | Used only when `allRepositories` is false                                                                                                                                                             |

A `LABEL` task that is still waiting is replaced by a newer one for the same item.

## Status transitions

| From                                           | Trigger                                                                            | To                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------- |
| None                                           | An open issue or pull request is found                                             | `NEW`                         |
| `NEW`                                          | `APPROVE`                                                                          | `APPROVED`                    |
| `NEW`, `PLANNED`, `IN_REVIEW`, `FAILED`        | `REJECT`                                                                           | `REJECTED`                    |
| `REJECTED`                                     | `RECONSIDER`                                                                       | `NEW`                         |
| `APPROVED`, `IN_PROGRESS`                      | `WITHDRAW`, or the last approving user loses manager access before the task starts | `NEW`                         |
| `APPROVED`, `PLANNED`, `IN_PROGRESS`, `FAILED` | The approved content changes and no linked pull request exists                     | `NEW`                         |
| `APPROVED` (issue)                             | The runner reports a plan                                                          | `PLANNED`                     |
| `PLANNED`                                      | `APPROVE_PLAN`                                                                     | `IN_PROGRESS`                 |
| `PLANNED`                                      | `REQUEST_CHANGES`                                                                  | `APPROVED`                    |
| `IN_PROGRESS`                                  | The runner reports a pull request, or new commits for it                           | `IN_REVIEW`                   |
| `IN_REVIEW`                                    | `REQUEST_CHANGES`                                                                  | `IN_PROGRESS`                 |
| `IN_REVIEW`                                    | The linked pull request is closed without a merge                                  | `FAILED`                      |
| `APPROVED`, `IN_PROGRESS`                      | A task fails, or a check fails for an approved pull request                        | `FAILED`                      |
| `APPROVED` (pull request)                      | No check appears within 60 minutes                                                 | `FAILED`                      |
| `FAILED`                                       | `RETRY`                                                                            | The status before the failure |
| Any status except `DONE`                       | The issue is closed, or the pull request is merged or closed                       | `DONE`                        |
| `IN_REVIEW`                                    | The linked pull request is merged                                                  | `DONE`                        |
| `DONE`                                         | The issue or pull request is reopened                                              | `NEW`                         |

- Leaving a status cancels its waiting and running tasks, except `LABEL`. The runner learns about it with the next heartbeat.
- `RETRY` creates a new decision and therefore a new task. It needs unchanged approved content. After a linked pull request was closed without a merge, it returns the issue to `IN_PROGRESS`.
- `stateReason` keeps the cause, for example `CONTENT_CHANGED`, `CHECKS_FAILED`, `TIME_LIMIT`, or `NOT_ALLOWED`.
- An approval creates a `PLAN` or `MERGE` task only if the matching automation is enabled at the time of the decision. Enabling it later creates no tasks for earlier decisions.
- A `MERGE` task becomes available only after all checks of `approvedHeadSha` pass, evaluated as in feature 001.

The fingerprint is a SHA-256 hash of the title and description for an issue, and of the head commit and target branch for a pull request. If a provider does not report the head commit, the time of its last update is used instead.

## Token permissions

| Permission                                                                    | Who can give it           | Allows                                                                                                           |
| ----------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `repositories:read`, `work-items:read`, `workflow-runs:read`, `packages:read` | Every user                | Read these resources of permitted repositories. `work-items:read` covers issues, pull requests, and their status |
| `security-alerts:read`                                                        | Users who can read alerts | Read alerts of permitted repositories                                                                            |
| `runner:packages`                                                             | System administrator      | Existing inventory and package update routes                                                                     |
| `runner:labels`, `runner:merge`, `runner:agent`                               | System administrator      | Fetch and report tasks of this kind                                                                              |

`runner:*` permissions need `runnerId` and are limited to the repositories assigned to this runner. The effective rights are the intersection of the owner's current rights, the permissions, and the repositories.

## Authorization

- `WorkItem` and its children are readable with repository read access.
- Decisions need `SYSTEM_ADMIN` or a `MANAGER` membership, enforced in the query, and a signed-in session.
- Global prompts, label names, runners, and automation settings need `SYSTEM_ADMIN`. Repository prompts need manager access.
- Users manage their own API tokens. System administrators can list and revoke all tokens.
