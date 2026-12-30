# Research: Agent with Access to GitHub

Sources were read on 2026-12-30. "To verify" marks behavior that the documentation does not state. The first task of the named phase tests it with a real repository before other work depends on it.

## R1. Credential

- **Decision**: Use a GitHub App. The runner keeps its private key and issues an installation token per task, limited to one repository and the necessary permissions.
- **Rationale**:
  - The answer that creates a token [lists its permissions and repositories](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app). The check can therefore prove that the access is not too broad (FR-016, FR-023). No comparable way was found for fine-grained personal access tokens.
  - Fine-grained personal access tokens [cannot call the Checks API](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), which FR-005 needs.
  - The token expires after 1 hour, so a leaked one is soon worthless.
  - The app is its own identity. Rules can exclude it, and the user can review its pull requests.
- **Alternatives considered**: A fine-grained personal access token is easier to create, but it fails the points above and acts as the user. A classic token gives access to all repositories. `gh auth login` in the container stores a broad, long-lived token.

### Who creates the app

- **Decision**: Every operator of a runner creates an own private app per owner of repositories. A [manifest](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest) fills in the name and the permissions.
- **Rationale**: The private key can issue tokens for every installation of the app, so it cannot be distributed with ezRepo. A private app can be installed only by its owner, which is why the runner supports several apps.
- **Alternatives considered**: One public app of the ezRepo project would need a central service that issues tokens and therefore has write access to the repositories of all users. One public app per operator is possible, but strangers can install it, so it is not the default.
- **To verify (phase 1)**: The manifest flow accepts a loopback address as the target for users and organizations.

## R2. Name and creation of the branch

- **Decision**: ezRepo derives the name from the number and the approved title. The script creates the branch with [`createLinkedBranch`](https://docs.github.com/en/graphql/reference/issues) and passes this name. If the name exists, it appends `-2` to `-9`.
- **Rationale**: Without a name, GitHub uses the number and the title by default. ezRepo needs the name before the task starts, because the placeholder `{{branch}}` is replaced when the task is created. The rules of the runner state the real name, which can have a suffix.
- **To verify (phase 3)**: The permissions of `createLinkedBranch` are not documented. If the app cannot call it, the script pushes a normal branch. The link then exists only through the pull request, and scenario 1 of User Story 2 has to be changed with the consent of the maintainer.

## R3. Token in the container

- **Decision**: The runner writes the token to a file in a `tmpfs` of the container and replaces it every 45 minutes. A Git credential helper and a small wrapper for `gh` read this file for each call. The file is removed and the token revoked when the task ends.
- **Rationale**: Tasks can last longer than 1 hour. OpenCode is a permanent process, so a changed environment variable would not reach it.
- **Alternatives considered**: The private key in the container would allow the agent to issue tokens for all repositories. An environment variable cannot be renewed.
- **To verify (phase 1)**: Git and `gh` accept the token of the app for push, pull requests, and issues through the gateway.

## R4. Wait for checks

- **Decision**: The script reads the check runs and commit statuses of the latest commit every 30 seconds. It uses the rules of `evaluateChecks` and sends a failure as a new prompt to the same chat.
- **Rationale**: Waiting costs no model tokens, does not depend on the time limits of agent tools, and the limit of three corrections is enforced instead of requested.
- **Checks that do not exist**: After 10 minutes without a check, the result is `MISSING`, and the issue becomes `IN_REVIEW` with a notice.
- **Logs**: The address of a log [redirects to another host](https://docs.github.com/en/rest/actions/workflow-runs) that the documentation does not name. A broad storage host in the allowlist would be a way to send data out. The script therefore sends the names of jobs and steps and the annotations, which are available from `api.github.com`, and the agent repeats the check locally.
- **To verify (phase 2)**: The annotations are sufficient for typical failures of tests, lint, and types.
- **Alternatives considered**: `gh pr checks --watch` inside the chat, as in the current prompt, keeps the chat busy and lets the model decide when to stop.

## R5. Approval of an extended description

- **Decision**: Store the reported section and ignore exactly this text at the end of the description.
- **Rationale**: Ignoring everything between the markers would let the author of an issue hide text from the person who approves it.
- **Alternatives considered**: A new fingerprint after the report would also accept changes that a person made to the original text during the task. A comment, as before, avoids the problem but does not fulfill the request.

## R6. Protection against workflow changes and merges

- **Decision**: The app does not get the permission `workflows`. The runner additionally compares the changed files with the existing list of protected paths. A ruleset restricts updates of the default branch.
- **Rationale**: `contents: write` allows a merge if the rules of the branch allow it. [Active rules of a branch](https://docs.github.com/en/rest/repos/rules) can be read with `metadata: read`, so the check works with the token of the agent.
- **To verify (phase 1)**: GitHub refuses a push with a changed workflow without the permission, and refuses a merge by the app under this ruleset, while the runner that merges approved pull requests still can. The pages that were read do not state the first point.

## R7. Failed and cancelled tasks

- **Decision**: Keep everything that was published. The runner reports the branch, commit, and pull request also for a failure. It stores them locally first, so that a retry finds them after a crash.
- **Rationale**: Removing commits from a branch could delete the work of a person, and a pull request cannot be deleted.
- **Consequence**: The phase `discard` of `agent.mjs` and the matching steps in `agent.json` are removed in phase 3.
