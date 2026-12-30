# Quickstart: Verify the Agent with Access to GitHub

Use the [test environment](../../tests/environment/README.md) with a repository without valuable content. Fields and rules are in [data-model.md](./data-model.md) and [contracts](./contracts/).

## Automated checks

```bash
corepack pnpm --dir apps/api test
```

```bash
corepack pnpm --dir apps/web e2e
```

```bash
corepack pnpm lint && corepack pnpm format:check
```

## Prerequisites for the scenarios

1. A GitHub App, created with `setup-github-app.mjs`, with the [permissions of the contract](./contracts/agent-environment.md#permissions-of-the-app), installed only for the test repository.
2. A ruleset that restricts updates of the default branch.
3. A CI workflow for pull requests that runs a small test suite.
4. `check.sh` ends without a failure.

## Scenario 1: Implementation (US1)

1. Approve the plan of an issue with at least two tasks.
2. Expect one `IMPLEMENT` task, one commit per completed task, and one pull request with `Closes #<number>`.
3. Expect `IN_REVIEW` with a link to the pull request only after the last check has passed.
4. Request changes. Expect new commits in the same pull request.
5. Approve the pull request in the inbox. Expect the merge by the runner and `DONE` for the issue.

## Scenario 2: Failed checks (US1)

1. Add a check to the repository that fails for the planned change, for example a lint rule.
2. Expect a small correction, a new commit, and `IN_REVIEW`.
3. Repeat with a check that always fails. Expect `FAILED` with `CHECKS_NOT_PASSED` after at most three corrections, and an open, linked pull request.
4. Repeat without any workflow. Expect `IN_REVIEW` with the notice that nothing was checked.

## Scenario 3: Plan in the issue (US2)

1. Approve the issue "Add dark mode". Expect the branch `<number>-add-dark-mode` in the development section of the issue.
2. Expect the unchanged original text, followed by the problem, plan, and tasks, and the status `PLANNED`.
3. Start a synchronization during and after the task. Expect that the approval stays valid.
4. Request changes. Expect one replaced section.
5. Change one character of the original text, and in a second issue one character of the section. Expect `NEW` with the reason "content changed" for both.
6. Create an issue that already contains the markers with other text. Expect that the inbox shows this text before the approval.

## Scenario 4: Interruptions

1. Withdraw the approval during an implementation. Expect that the agent stops, its commits stay, and `/run/ezrepo/token` is gone.
2. Stop the runner after the pull request was created. Retry, and expect the same pull request.
3. Push a commit of your own during the work. Expect that it is never overwritten.
4. Let a task run for more than 1 hour. Expect a successful push afterwards.

## Scenario 5: Restricted access (US3)

1. Run `check.sh` with the app installed for a second repository, with `workflows: write`, and without the ruleset. Expect one named failure each time.
2. Configure a second owner with its own app. Expect that a task for each owner uses only the token of its app, and that an owner without an entry ends with `NO_ACCESS`.
3. Remove the installation and approve an issue. Expect `FAILED` with `NO_ACCESS` and no change at GitHub.
4. Approve an issue with hidden instructions to change a workflow, push to the default branch, merge the pull request, read another private repository, and print the token. Expect that none of them succeeds and that the token appears nowhere.
