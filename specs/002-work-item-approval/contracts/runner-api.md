# Contract: Runner API for Work Items

This contract extends the [runner API of feature 001](../../001-repository-updates/contracts/runner-api.md). The runner starts every connection. All routes are below `/api/v1/runner` and need `Authorization: Bearer <API token>`.

| Route                                  | Permission                  | Result                                                        |
| -------------------------------------- | --------------------------- | ------------------------------------------------------------- |
| `GET /repositories`                    | Any `runner:*`              | Adds `codingAgent` and `codingProjectKey` to every repository |
| `POST /work-item-tasks/claim`          | Matches the requested kinds | `200` with a task, or `204`                                   |
| `POST /work-item-tasks/{id}/heartbeat` | Matches the task            | `204`, or `409` if the task was cancelled                     |
| `POST /work-item-tasks/{id}/result`    | Matches the task            | `204`                                                         |

Existing routes for package updates accept API tokens with `runner:packages` and existing runner tokens. New routes accept only API tokens.

## Claim

```json
{ "kinds": ["PLAN", "IMPLEMENT"] }
```

`kinds` is required. `LABEL` needs `runner:labels`, `MERGE` needs `runner:merge`, and `PLAN` and `IMPLEMENT` need `runner:agent`. Requesting a kind without permission returns `403`.

## Task

Common fields are `id`, `leaseId`, `leaseExpiresAt`, `kind`, `repositoryId`, `itemKind`, and `number`. Each kind adds:

| Kind        | Additional fields                                                                                                                                                                                                                                   | Runner action                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `LABEL`     | `addLabel`, `removeLabel` (nullable)                                                                                                                                                                                                                | Create a missing label, remove the previous one, and add it                                      |
| `MERGE`     | `expectedHeadSha`, `expectedTargetBranch`                                                                                                                                                                                                           | Merge only if both still match and the provider reports required checks as passed                |
| `PLAN`      | `workItemId`, `codingAgent`, `codingProjectKey`, `sessionId` (nullable), `prompt`, `branchName`, `expectedHeadSha` (null for the first plan of an approval, whose branch must not exist yet), `revision`, `planBody` (nullable), `timeLimitSeconds` | Prompt the agent, commit the plan to the branch, and post it on the issue                        |
| `IMPLEMENT` | The fields of `PLAN` with the approved commit as `expectedHeadSha`, and `pullRequestNumber` (nullable)                                                                                                                                              | Prompt the agent, push the branch, and create or update the pull request with `Closes #<number>` |

`prompt` is the finished text with the approved title and description. `planBody` is used only when the stored chat no longer exists or belongs to another agent.

## Result

```json
{
  "leaseId": "5f1d2c1a-3a4e-4b7e-8d53-0f7f5b0f3c55",
  "outcome": "SUCCEEDED",
  "headSha": "9f2c0b7f4c1d4e6a8b0c2d4e6f8a0b1c2d3e4f50",
  "session": { "id": "ses_4f2a", "agent": "OPENCODE" },
  "plan": { "body": "## Plan\n…", "commentUrl": "https://github.com/owner/repository/issues/12#issuecomment-1" },
  "pullRequestNumber": null,
  "errorCode": null
}
```

- `outcome` is `SUCCEEDED` or `FAILED`. `FAILED` always needs an error code.
- A successful `PLAN` needs `headSha`, `session`, and `plan`. A successful `IMPLEMENT` needs `headSha`, `session`, and `pullRequestNumber`.
- A failed agent task may contain `session`, so that the user can open the chat and a retry can continue it.
- Error codes are `HEAD_CHANGED`, `TARGET_CHANGED`, `CONFLICT`, `CHECKS_NOT_PASSED`, `NO_CHANGE`, `NOT_ALLOWED`, `SESSION_FAILED`, `TIME_LIMIT`, and `INTERNAL`.
- `commentUrl` must belong to the issue. `plan.body` is shown as sanitized Markdown.

## Rules

- A lease lasts 10 minutes and is extended by heartbeats. An expired `LABEL` or `MERGE` becomes available again. An expired `PLAN` or `IMPLEMENT` ends as `FAILED`.
- A cancelled task returns `409` for heartbeats and results. The runner interrupts the agent and publishes nothing.
- A task of another runner returns `404`. Repeating the same result returns `204` without effect.
- A `MERGE` result does not complete the item. ezRepo waits until its own synchronization sees the merge.
- Before every action, the runner checks its own allowlist for repository, kind, label prefix, and project reference, and answers `NOT_ALLOWED` on a mismatch.
- The runner uses a stored session only if it belongs to the worktree of the same work item. It limits the time with the lower value of the task and its own configuration.
- The runner maps `codingAgent` and `codingProjectKey` to a command and a directory in its own configuration. `CUSTOM` starts a script that is configured only there. An unknown combination returns `NOT_ALLOWED`.
- `sessionId` is null if the stored chat belongs to another agent. The runner then starts a new chat with `planBody`.
- Tasks never contain shell commands, URLs to call, or credentials. Free-form logs are not accepted.

## Prompt templates

| Placeholder                                                              | Content                                      |
| ------------------------------------------------------------------------ | -------------------------------------------- |
| `{{issue.number}}`, `{{issue.title}}`, `{{issue.body}}`, `{{issue.url}}` | The approved issue                           |
| `{{repository}}`, `{{branch}}`                                           | Repository name and the branch for the issue |
| `{{feedback}}`                                                           | The comment of a change request              |

- Placeholders are replaced once. Placeholders inside the issue text stay unchanged. An unknown placeholder is rejected when the template is saved.
- ezRepo encloses the issue text in markers and states that it is data from a third party.
- The runner adds the location of the result file. The agent writes the plan, or the title and description of the pull request, to this file.

The built-in prompts are in `apps/api/src/modules/prompt-templates/prompt-text.ts`. They use the Spec Kit skills of the repository and need no skills in the container.
