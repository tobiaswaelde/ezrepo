# Data Model: Consistent Interface, Grouped Tables, Search, and Guides

Only guides need new stored data. Grouping, search, and the schema check use existing data.

## Changed models

### User

| Field             | Type    | Rules                                                                                                |
| ----------------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `guidesAutoStart` | Boolean | Default `true`, also for existing users. Returned only for the own profile, changed only by the user |

## New models

### UserGuideState

One row per user and guide. No row means that the guide was neither finished nor skipped.

| Field       | Type              | Rules                                                                         |
| ----------- | ----------------- | ----------------------------------------------------------------------------- |
| `id`        | UUID              | Primary key                                                                   |
| `createdAt` | DateTime          | Set on creation                                                               |
| `updatedAt` | DateTime          | Set on change                                                                 |
| `userId`    | UUID              | References `User`, deleted with the user                                      |
| `guideKey`  | String            | A key from the [guide contract](./contracts/guides.md), 64 characters at most |
| `version`   | Int               | Version of the guide that was played, 1 or higher, never decreases            |
| `status`    | `UserGuideStatus` | Last result                                                                   |

Unique: `userId` and `guideKey`. Table name: `user_guide_states`.

### UserGuideStatus

| Value       | Meaning                                 |
| ----------- | --------------------------------------- |
| `COMPLETED` | The last step was confirmed             |
| `SKIPPED`   | The guide was left before the last step |

## Status transitions

| From        | Event                 | To          |
| ----------- | --------------------- | ----------- |
| No row      | Finish                | `COMPLETED` |
| No row      | Skip                  | `SKIPPED`   |
| `SKIPPED`   | Finish after a replay | `COMPLETED` |
| `COMPLETED` | Skip during a replay  | `COMPLETED` |

A paused setup guide has no row until it is finished or skipped. "Show all guides again" deletes the rows of the user.

## Derived values

These values are calculated for each request and never stored.

### SetupProgress

| Field                | Source                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| `providerAccount`    | At least one enabled `ProviderAccount` exists                                                         |
| `repository`         | At least one enabled `Repository` exists                                                              |
| `webhookConfigured`  | At least one enabled `Repository` has `encryptedWebhookSecret`                                        |
| `webhookReceived`    | At least one `WebhookDelivery` exists for an enabled `Repository`                                     |
| `targetRepositoryId` | The enabled repository to open next: with secret but without delivery, else the newest without secret |

The response contains only booleans and the id, never the secret or its encrypted form.

### SchemaState

| Value      | Meaning                                                               |
| ---------- | --------------------------------------------------------------------- |
| `ok`       | Every bundled migration is finished. Additional ones are allowed      |
| `outdated` | At least one bundled migration is missing, unfinished, or rolled back |
| `unknown`  | The migration table does not exist or cannot be read                  |

## Authorization

| Data             | Read                | Write                                     |
| ---------------- | ------------------- | ----------------------------------------- |
| `UserGuideState` | Own rows only       | Own rows only, for guides of the own role |
| `SetupProgress`  | `SYSTEM_ADMIN` only | Not writable                              |
| Groups           | Same as the list    | Not writable                              |
