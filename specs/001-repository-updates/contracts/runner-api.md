# Contract: Runner API

The runner starts every connection. All routes are below `/api/v1/runner` and need `Authorization: Bearer <runner token>`. The token is accepted by no other route.

| Route                              | Purpose                                                                  | Result                     |
| ---------------------------------- | ------------------------------------------------------------------------ | -------------------------- |
| `GET /repositories`                | List assigned repositories with provider type, base URL, owner, and name | `200`                      |
| `PUT /repositories/{id}/inventory` | Replace the package inventory of one repository                          | `204`                      |
| `POST /jobs/claim`                 | Lease the oldest available job of the requested `kinds`                  | `200` with a job, or `204` |
| `POST /jobs/{id}/heartbeat`        | Extend the lease                                                         | `204`                      |
| `POST /jobs/{id}/result`           | Finish the job                                                           | `204`                      |

## Inventory

```json
{
  "capturedAt": "2026-12-27T01:00:00Z",
  "commitSha": "b5ab70aeb9274603c505be0f7f0f8813ca90a7ab",
  "repairRules": ["regenerate-lockfile", "add-changeset"],
  "updates": [
    {
      "manager": "npm",
      "manifest": "apps/web/package.json",
      "packageName": "nuxt",
      "currentVersion": "4.6.3",
      "newVersion": "4.6.4",
      "updateType": "patch",
      "engineBranch": "renovate/nuxt-4.x"
    }
  ]
}
```

The runner reduces the Renovate report to these fields. `repairRules` lists the names of the rules configured for this repository in the order in which ezRepo requests them. An older `capturedAt` than the stored one is rejected with `409`.

## Job

```json
{
  "id": "0b0c8f0e-6a53-4c55-9c3f-2f6b1f1f7a10",
  "leaseId": "5f1d2c1a-3a4e-4b7e-8d53-0f7f5b0f3c55",
  "leaseExpiresAt": "2026-12-27T01:10:00Z",
  "kind": "APPLY",
  "repositoryId": "4d0f4b52-6a0e-4a53-9f55-1d5a4b1f0a11",
  "branchName": "ezrepo/8c0f7f2e-3f0b-4a57-8a6e-0e8f0c5f2b11",
  "items": [
    {
      "manager": "npm",
      "manifest": "apps/web/package.json",
      "packageName": "nuxt",
      "fromVersion": "4.6.3",
      "toVersion": "4.6.4"
    }
  ],
  "pullRequestNumber": null,
  "expectedHeadSha": null,
  "repairRule": null,
  "codingProjectKey": null,
  "timeLimitSeconds": null
}
```

| Kind        | Runner action                                                                                      | Required fields                                                                |
| ----------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `APPLY`     | Create or find the pull request of `branchName` with exactly these items                           | `branchName`, `items`                                                          |
| `REPAIR`    | Run the named rule on the pull request branch                                                      | `pullRequestNumber`, `expectedHeadSha`, `repairRule`                           |
| `AI_REPAIR` | Start one session in the linked project                                                            | `pullRequestNumber`, `expectedHeadSha`, `codingProjectKey`, `timeLimitSeconds` |
| `MERGE`     | Merge only if the head commit still matches and the provider reports all required checks as passed | `pullRequestNumber`, `expectedHeadSha`                                         |

## Result

```json
{
  "leaseId": "5f1d2c1a-3a4e-4b7e-8d53-0f7f5b0f3c55",
  "outcome": "SUCCEEDED",
  "pullRequestNumber": 254,
  "headSha": "9f2c0b7f4c1d4e6a8b0c2d4e6f8a0b1c2d3e4f50",
  "errorCode": null
}
```

`outcome` is `SUCCEEDED`, `NO_CHANGE`, or `FAILED`. Allowed error codes are `VERSION_MISMATCH`, `HEAD_CHANGED`, `CHECKS_NOT_PASSED`, `RULE_FAILED`, `TIME_LIMIT`, `NOT_ALLOWED`, and `INTERNAL`. `FAILED` always needs an error code. A successful `APPLY` needs `pullRequestNumber` and `headSha`, a successful repair needs a new `headSha`. Free-form logs are not accepted, so that credentials cannot end up in ezRepo.

## Rules

- A lease lasts 10 minutes and is extended by heartbeats. An expired job becomes available again. Only an expired `AI_REPAIR` ends as failed, because one attempt is allowed.
- `kinds` is optional and defaults to `APPLY`, `REPAIR`, and `MERGE`. A runner without a coding project therefore never receives an `AI_REPAIR`.
- A wrong or expired `leaseId` and a cancelled job get `409`. A job of another runner gets `404`. Repeating the same result gets `204` without effect.
- Before every action, the runner checks the repository against its own allowlist and answers `NOT_ALLOWED` on a mismatch.
- Jobs never contain commands, URLs to call, or credentials.
- A `MERGE` result does not complete a request. ezRepo waits until its own read-only sync sees the merge.
