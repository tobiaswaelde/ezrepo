# Contract: Runner API

Changes to the [runner API of specification 002](../../002-work-item-approval/contracts/runner-api.md). Paths, leases, and permissions stay the same.

## Claim

```json
{ "kinds": ["PLAN", "IMPLEMENT"], "agentAccess": true }
```

`agentAccess` announces a runner whose agent has access to GitHub. If it is missing or `false` and `kinds` contains `PLAN` or `IMPLEMENT`, ezRepo ends the available agent tasks of the assigned repositories with `NO_ACCESS` and returns `204`. Until phase 3 is finished, this applies only to `IMPLEMENT`.

An agent task contains the fields in [data-model.md](../data-model.md#task-payload).

## Result

| Field               | Successful `PLAN` | Successful `IMPLEMENT` | Failed task                |
| ------------------- | ----------------- | ---------------------- | -------------------------- |
| `session`           | required          | required               | if known                   |
| `branchName`        | required          | required               | if the branch exists       |
| `headSha`           | required          | required               | if the branch exists       |
| `plan.body`         | required          | not allowed            | not allowed                |
| `section`           | required          | if the section exists  | if the section exists      |
| `pullRequestNumber` | not allowed       | required               | if the pull request exists |
| `checks`            | not allowed       | `PASSED` or `MISSING`  | not allowed                |
| `errorCode`         | not allowed       | not allowed            | required                   |

`section` is `{ "body": "...", "issueUpdatedAt": "2026-12-30T12:00:00Z" }`. Its body begins and ends with the markers.

- `branchName` is accepted only if it is the proposed name, the proposed name with a suffix from `-2` to `-9`, or the name that is already stored.
- `pullRequestNumber` must be the linked number if one is stored. ezRepo accepts a synchronized pull request only from the branch of the issue in the same repository.
- `plan.commentUrl` is optional until phase 3 is finished and is refused afterwards.
- A repeated result changes nothing, as before.

## Error codes

| Code                | New meaning                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `NO_ACCESS`         | The app is not installed for the repository, a permission is missing, or the key is wrong |
| `NOT_ALLOWED`       | The access is too broad, or a protected file changed                                      |
| `HEAD_CHANGED`      | The branch does not contain the expected commit                                           |
| `CHECKS_NOT_PASSED` | A check still fails after the allowed corrections, or needs a person                      |
| `NO_CHANGE`         | The implementation has no commit after the approved one, or no pull request               |

## Web API

`WorkItemDetailDto` gets `linkedPullRequest` (`number`, `url`, and `workItemId` if the user can see it, otherwise `null`). `WorkItemPlanDto.commentUrl` becomes nullable. The types in `apps/web/app/types/api` follow.
