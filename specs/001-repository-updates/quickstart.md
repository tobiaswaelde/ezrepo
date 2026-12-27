# Quickstart: Validate the Feature

## Prerequisites

- ezRepo development setup from the [README](../../README.md)
- A pilot repository with a working test workflow and an outdated package
- From Scenario 3 on: a runner token, an n8n instance with outbound access to ezRepo, and a provider token for the pilot repository

## Scenario 1: Digest

1. Set a channel to hourly delivery and subscribe it to new issues and critical alerts.
2. Open three issues in the pilot repository and synchronize it.
3. Expect no message until the next full hour, then one message with three links.
4. Repeat with a high security alert and expect an immediate message.

## Scenario 2: Package overview

1. Send the inventory example from the [runner contract](./contracts/runner-api.md) twice, the second time with one additional update.
2. Expect no notification for the first request and one update in the next notification for the second.
3. Sign in as a user without access to the repository and expect an empty list.

## Scenario 3: Approved update

1. Stop the runner, approve a patch update, and expect it to stay queued.
2. Start the runner and expect one pull request, passed checks, and a merge.
3. Approve a major update and expect it to wait for a merge confirmation.
4. Restart the runner during `APPLY` and expect no second pull request.
5. Push a commit after the checks passed and expect new checks before the merge.

## Scenario 4: AI fallback

1. Approve an update that breaks a test and expect "Needs help" without an AI session.
2. Allow the AI repair and expect one session in the linked project.
3. Expect a merge confirmation after passed checks, or "Needs help" after the time limit.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm docs:check
git diff --check
```
