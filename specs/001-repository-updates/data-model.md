# Data Model: Keep Repositories Up to Date

Each model and enum gets its own Prisma schema file, following the existing layout. All models have `id`, `createdAt`, and `updatedAt`.

## Changed models

| Model                     | Change                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `NotificationChannel`     | Add `deliveryMode` (`IMMEDIATE`, `HOURLY`, `DAILY`; default `IMMEDIATE`) and `urgentSeverity` (default `HIGH`, nullable to disable)     |
| `NotificationDelivery`    | Add `dueAt`, `digestId` (shared by deliveries sent together), `packageUpdateId`, and `updateRequestId`                                  |
| `NotificationChannelType` | Add `TELEGRAM`                                                                                                                          |
| `NotificationEventType`   | Add `PACKAGE_UPDATE_AVAILABLE`, `UPDATE_ACTION_REQUIRED`, and `UPDATE_COMPLETED`                                                        |
| `Repository`              | Add `updatesEnabled` (default `false`) `codingProjectKey` (nullable name resolved by the runner), and `aiTimeLimitMinutes` (default 30) |
| `PullRequest`             | Add `headSha` (nullable), filled by the read-only provider synchronization                                                              |

## New models

| Model               | Key fields                                                                                                                                                                                                                                                                                      | Rules                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `PackageInventory`  | `repositoryId`, `capturedAt`, `commitSha`                                                                                                                                                                                                                                                       | One per repository. The first import creates it and is the silent baseline         |
| `PackageUpdate`     | `repositoryId`, `manager`, `packageName`, `manifest`, `currentVersion`, `newVersion`, `updateType`, `engineBranch`, `state` (`AVAILABLE`, `GONE`), `fixesSecurityAlert`, `announcedAt` (null until its notification is queued)                                                                  | Unique by repository, manager, manifest, package, current version, and new version |
| `UpdateRequest`     | `repositoryId`, `state`, `updateType`, `pullRequestNumber`, `headSha`, `aiAttempted`, `failureUrl`, `cancelReason` (`USER`, `ACCESS_LOST`, `PULL_REQUEST_CLOSED`, `VERSION_MISMATCH`), `stateChangedAt`, `finishedAt`                                                                           | At most one active request per package update                                      |
| `UpdateRequestItem` | `updateRequestId`, `packageUpdateId`, `manager`, `manifest`, `packageName`, `fromVersion`, `toVersion`, `updateType`, `activePackageUpdateId` (unique, null once the request is final)                                                                                                          | Versions are copied at approval and never changed                                  |
| `UpdateDecision`    | `updateRequestId`, `kind` (`APPLY`, `MERGE`, `AI_REPAIR`, `CANCEL`), `userId`, `username` (copy that survives the user), `headSha`                                                                                                                                                              | Append-only                                                                        |
| `UpdateJob`         | `updateRequestId`, `kind` (`APPLY`, `REPAIR`, `AI_REPAIR`, `MERGE`), `repairRule`, `headSha` (start commit), `status` (`AVAILABLE`, `LEASED`, `SUCCEEDED`, `NO_CHANGE`, `FAILED`, `CANCELLED`), `leaseId`, `leaseExpiresAt`, `attempt`, `errorCode`, `resultHeadSha`, `startedAt`, `finishedAt` | Unique by request, kind, repair rule, and head commit                              |
| `Runner`            | `name`, `tokenHash`, `tokenPrefix`, `lastSeenAt`, `revokedAt`                                                                                                                                                                                                                                   | Plaintext token shown once                                                         |
| `RunnerRepository`  | `runnerId`, `repositoryId`, `repairRules` (ordered names)                                                                                                                                                                                                                                       | A runner sees only assigned repositories. Each repository has at most one runner   |

## Update request states

| State            | Leaves when                                                       | Next state                 |
| ---------------- | ----------------------------------------------------------------- | -------------------------- |
| `QUEUED`         | Runner reports the pull request                                   | `CHECKING`                 |
| `QUEUED`         | Runner cannot create the pull request                             | `NEEDS_HELP`               |
| `CHECKING`       | All checks of `headSha` pass, patch or minor, no AI change        | `MERGING`                  |
| `CHECKING`       | All checks of `headSha` pass, major or AI change                  | `AWAITING_MERGE`           |
| `CHECKING`       | A check fails and an unused repair rule exists                    | `REPAIRING`                |
| `CHECKING`       | A check fails and no rule is left                                 | `NEEDS_HELP`               |
| `CHECKING`       | No check appears for `headSha` within 60 minutes                  | `NEEDS_HELP`               |
| `REPAIRING`      | Runner reports a new head commit                                  | `CHECKING`                 |
| `REPAIRING`      | Runner reports no change                                          | Next rule, or `NEEDS_HELP` |
| `NEEDS_HELP`     | User confirms AI and none was attempted                           | `AI_REPAIRING`             |
| `NEEDS_HELP`     | A user pushes a new head commit                                   | `CHECKING`                 |
| `NEEDS_HELP`     | All checks of `headSha` pass after a rerun                        | As from `CHECKING`         |
| `AI_REPAIRING`   | Runner reports a new head commit                                  | `CHECKING`                 |
| `AI_REPAIRING`   | Failure, time limit, or a lease that is no longer extended        | `NEEDS_HELP`               |
| `AWAITING_MERGE` | User confirms the current `headSha`                               | `MERGING`                  |
| `AWAITING_MERGE` | The head commit changes                                           | `CHECKING`                 |
| `MERGING`        | Provider sync shows the merge                                     | `COMPLETED`                |
| `MERGING`        | Runner refuses or fails to merge                                  | `AWAITING_MERGE`           |
| `MERGING`        | The head commit changes                                           | `CHECKING`                 |
| Any active state | User cancels, pull request is closed, or versions no longer match | `CANCELLED`                |
| Any active state | Provider sync shows a merge, including a manual one               | `COMPLETED`                |

`COMPLETED` and `CANCELLED` are final. Missing or pending checks never count as passed. Checks are the workflow runs that ezRepo tracks for `headSha`. The runner also refuses a merge when the provider reports required checks as not passed.

## Authorization

- `PackageUpdate` and `UpdateRequest` are readable with repository read access.
- Approving, confirming, and cancelling need `SYSTEM_ADMIN` or a `MANAGER` membership for the repository, enforced in the query.
- `Runner` administration needs `SYSTEM_ADMIN`.
