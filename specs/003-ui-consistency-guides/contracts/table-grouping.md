# Contract: Table Grouping and Loading

## Request

`GET /api/v1/<resource>/group-by` accepts the grouping request of `@querry-kit/nuxt` 1.1 with one field in `by`, the same `where` and `search` as the list, ordering by value or count, and paging. The route is registered before `:id`.

- Unknown fields and fields that the user cannot see return 400 with the same message.
- Existing static filters of a page, such as the kind of a security alert, also apply to groups.
- The second level uses the value of the first level in `where`.

## Response

The response is the one of `QueryService.groupBy` with one additional property:

```json
{
  "items": [{ "repositoryId": "1f0c…", "_count": { "_all": 12 } }],
  "labels": { "repositoryId": { "1f0c…": "tobiaswaelde/ezrepo" } }
}
```

- `items` and the paging properties follow the installed Query Kit version. T010 fixes the exact shape in a test.
- `labels` exists only for the kind `foreignKey` and contains only the values of the response.
- The sum of all counts equals the total of the list with the same filter.
- `null` is a valid value. The web application shows "Without author", "Without repository", and so on.

## Fields

Kinds: **S** `scalar`, **F** `foreignKey`, **R** `relationEnum`, see [research R5](../research.md#r5-grouping-by-enum-values-and-relations).

| Table                                      | Resource                          | Fields                                                                                                                                                                 |
| ------------------------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workflow runs                              | `workflow-runs`                   | `status` S, `workflowId` F, `event` S, `headBranch` S, `changeRequestState` S, `repositoryId` F, `providerType` R                                                      |
| Runs that need attention                   | `workflow-runs/needs-attention`   | Same as workflow runs                                                                                                                                                  |
| Awaiting approval                          | `workflow-runs/awaiting-approval` | Same as workflow runs without `status`                                                                                                                                 |
| Issues                                     | `issues`                          | `state` S, `milestone` S, `authorId` F, `repositoryId` F, `providerType` R, `workItemState` R                                                                          |
| Pull requests                              | `pull-requests`                   | `state` S, `draft` S, `workflowStatus` S, `targetBranch` S, `authorId` F, `repositoryId` F, `providerType` R, `workItemState` R                                        |
| Package updates                            | `package-updates`                 | `updateType` S, `manager` S, `packageName` S, `state` S, `fixesSecurityAlert` S (needs access to alerts), `repositoryId` F, `providerType` R                           |
| Security alerts (3 pages)                  | `security-alerts`                 | `severity` S, `state` S, `repositoryId` F, `providerType` R. Dependencies also `packageName` S and `ecosystem` S, code `tool` S and `ruleId` S, secrets `secretType` S |
| Repositories                               | `repositories`                    | `owner` S, `enabled` S, `updatesEnabled` S, `providerAccountId` F, `providerType` R                                                                                    |
| Repository jobs                            | `jobs/repository-sync`            | `status` R, `progressPhase` R, `providerAccountId` F, `providerType` R                                                                                                 |
| Notification channels                      | `notification-channels`           | `type` S, `enabled` S, `deliveryMode` S, `urgentSeverity` S                                                                                                            |
| Notification history                       | `notification-deliveries`         | `status` S, `kind` S, `eventType` S, `notificationChannelId` F, `repositoryId` F, `requestedByUserId` F                                                                |
| Users                                      | `users`                           | `role` S, `authProvider` S                                                                                                                                             |
| Provider accounts                          | `provider-accounts`               | `providerType` S, `enabled` S                                                                                                                                          |
| Repository members (local)                 | None                              | Role                                                                                                                                                                   |
| Workflow filters (local)                   | None                              | Mode                                                                                                                                                                   |
| Repository selection in the dialog (local) | None                              | Owner                                                                                                                                                                  |

Not groupable: Labels, assignees, recipients, and event subscriptions, because an entry can have several. Durations, dates, and free texts such as titles.

## Loading

| Property     | Rule                                                                                  |
| ------------ | ------------------------------------------------------------------------------------- |
| Modes        | Pages (default) and infinite scroll, selected in the footer of the table              |
| Batch        | The selected number of rows per page. In groups 10 rows first, then 20 more each time |
| Order        | The selected order, then `id`                                                         |
| Error        | Keeps loaded rows and shows a retry at the end of the list or group                   |
| End          | The footer shows the number of loaded and all rows                                    |
| Keyboard     | "Load more" is also a button, so that scrolling is never the only way                 |
| Local tables | Grouping only                                                                         |

## Component

`components/common/data-table/` contains the only wrapper around the Query Kit tables. Pages pass columns, grouping fields, cell slots, and row actions. It handles the toolbar, footer, group names, empty text, and errors. While the list has an error, it does not show the empty text.
