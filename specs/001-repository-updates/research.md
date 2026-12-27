# Research: Keep Repositories Up to Date

## R1: Finding new versions

- **Decision**: Run Renovate in lookup mode outside ezRepo and import a reduced form of its JSON report.
- **Rationale**: Renovate covers many package managers and supports GitHub, GitLab, Forgejo, and Gitea. A local trial with Renovate 42.99.0 against ezRepo's `main` branch (`--platform=local --dry-run=lookup --report-type=file`) produced a report with `packageFiles[].deps[].updates[]`. Each update contained `newVersion`, `updateType`, and `branchName`. The run took under one minute and found updates for npm, GitHub Actions, Dockerfile, and Docker Compose dependencies.
- **Alternatives considered**: A custom scanner per package manager would duplicate registry, versioning, and lockfile logic. Dependabot does not cover Forgejo and offers no report for other tools.
- **Verified on 2026-12-27**: Renovate 45.55.0 on Node.js 26.15.1 with `integrations/n8n/renovate-lookup.json` against a checkout of commit 9f644ec. The run took 36 seconds and reported 118 updates (58 minor, 35 patch, 25 major). Every update had all contract fields. The same package can appear several times in one manifest, so the reduction removes duplicates. The fixture `integrations/n8n/fixtures/renovate-report.json` is an extract of this report.
- **Revised on 2026-12-27**: The lookup runs on a shallow clone with Renovate's `local` platform. Renovate therefore needs no account on the provider, and a private repository needs only read access for the clone. Without a GitHub token, Renovate skips most GitHub Actions with `github-token-required`. A token without any scopes in `GITHUB_COM_TOKEN` is meant for these public lookups.
- **Verified on 2026-12-27**: `integrations/n8n/lookup.json` ran in n8n 2.50.20 against a local ezRepo and a checkout of ezRepo's `main` branch. It filled the Updates page with 110 updates. A repository missing from the host's allowlist failed the execution without sending data. Docker was not available there, so `lookup.sh` ran with a stand-in that started the same Renovate version directly.
- **Still to verify**: `lookup.sh` with the Renovate container image, and the lookup of GitHub Actions with such a token. No separate read-only token was available for the verification.

## R2: Applying exactly one approved update

- **Decision**: Generate a Renovate configuration for each request. In its `force` block, package rules disable every package and then enable only the approved items with `matchManagers`, `matchFileNames`, `matchPackageNames`, `matchCurrentVersion`, and an exact `allowedVersions`. All items share a group whose branch is `ezrepo/<request id>`.
- **Rationale**: The approved versions are part of the configuration, so Renovate cannot pick a newer one. A bundle becomes one pull request instead of one per package. The branch name identifies the request, so a repeated run finds the existing pull request. No experimental option and no dashboard issue is involved.
- **Verified on 2026-12-27**: Renovate 45.55.0 against a local Gitea 1.27.3 server.
  - Two approved updates created one pull request with exactly these versions in the manifest and the lockfile, although a newer version of one package existed.
  - Repository settings that disabled one package, grouped and automerged another, enabled the dashboard, and set a schedule did not change this result.
  - A second request created its own pull request and left the first one untouched. This needs `pruneStaleBranches: false`.
  - A repeated run changed nothing. A version that does not exist and an outdated current version created nothing.
- **Replaced on 2026-12-27**: The first plan used `checkedBranches` with `dependencyDashboardApproval`. The trial with it also created exactly the selected branch, but it opened a "Dependency Dashboard" issue, rewrote the commit on a repeated run, and would open one pull request per package of a bundle.
- **Still to verify**: The same run against GitHub. No test repository and no separate write token were available.

## R3: Connection between ezRepo and n8n

- **Decision**: The runner polls ezRepo over HTTPS, leases a job, and reports the result. ezRepo never calls the runner.
- **Rationale**: ezRepo is public and n8n is reachable only locally, so a call from ezRepo to n8n cannot work without opening the local network. Outbound polling needs no inbound access.
- **Alternatives considered**: A tunnel or VPN adds an exposed path into the local network. n8n's Wait node with a resume URL has the same reachability problem and keeps the state of an update in n8n.

## R4: Where the state lives

- **Decision**: ezRepo's database owns requests, approvals, and job state. n8n workflows stay short and stateless.
- **Rationale**: ezRepo already uses durable leases for repository synchronization. State survives changes to n8n workflows.

## R5: Security of a public control plane

- **Decision**: Jobs contain only a kind and validated data, never commands or URLs to execute. The runner holds its own repository allowlist, repair commands, and provider credentials.
- **Rationale**: A compromised ezRepo instance must not lead to arbitrary commands in the local network. A stolen runner token can read and report jobs but cannot approve anything.

## R6: Repairs without AI

- **Decision**: Named repair rules live in the runner configuration, for example `regenerate-lockfile`, `format`, and `add-changeset`. ezRepo knows only their names.
- **Rationale**: Seven open Dependabot pull requests in ezRepo ([#248](https://github.com/tobiaswaelde/ezrepo/pull/248) to [#254](https://github.com/tobiaswaelde/ezrepo/pull/254)) all fail in the step "Validate Changesets configuration". The checked log of #254 reports a missing changeset. A fixed rule can add it. Later test steps did not run in these pull requests, so further failures remain possible.

## R7: AI fallback

- **Decision**: A host script starts one opencode session through the HTTP API of opencode 2. The session works in a separate Git worktree of the linked project and may only read, search, and edit files there. Afterward, trusted code checks the changed files and pushes them. OpenChamber stays the interface for watching and intervening.
- **Rationale**: The session never needs a shell, a provider token, or network access, because the checks of the pull request test its result. A worktree keeps the working copy of the user unchanged and appears in OpenChamber below the linked project.
- **Verified on 2026-12-27**: opencode 2.6.7 with OpenChamber 2.12.1 and a scripted model.
  - OpenChamber 2.12.1 refuses opencode 1.19.6 and requires version 2, so the workflow supports only the API of version 2: `POST /api/session` with `permissions` and `location`, `POST /api/session/{id}/prompt`, `GET /api/session/active`, `GET /api/session/{id}` with `outcome`, and `POST /api/session/{id}/interrupt`.
  - Interrupting a running session ends it immediately with the outcome `interrupted`.
  - A session in a worktree appears in OpenChamber below the linked project, named after the branch. A session in an independent clone does not appear there.
  - A denied action such as `shell` or `subagent` is not offered to the model. `external_directory` denies absolute and relative paths outside the worktree.
- **Gaps found, and how the plan closes them**:
  - Symbolic links in the worktree lead outside: the session could read and write their targets. The script removes all symbolic links from the worktree before the session starts, and the session cannot create new ones.
  - The built-in tool `opencode_worktree_remove` stays available although every other action is denied, and it ignores `external_directory`. It asks for the `edit` permission, so denying `edit` for absolute paths, `.`, and the empty path blocks it.
  - Editing `.git`, `.opencode`, or `opencode.json` could make Git or opencode run code. These paths are denied for `edit`, and the pushed commit never contains such changes.
- **Risk**: Logs and changelogs are untrusted text and can contain instructions. The session gets no shell, no merge permission, and no credentials. The changed pull request always waits for a merge confirmation.
- **Alternatives considered**: Calling opencode from n8n nodes needs the same script to prepare and push files, and an interrupted n8n execution would leave the session running. A shell for the session would let it run tests, but also read every file and credential of the opencode user.
- **Still to verify**: A session with a real model.

## R8: Digest

- **Decision**: Reuse `NotificationDelivery` as the durable queue and group due deliveries per channel when sending.
- **Rationale**: Deliveries are already deduplicated per channel and event, and already support retries.
- **Alternatives considered**: A separate digest table would duplicate deduplication and retry state.

## Sources

- [Renovate self-hosted options](https://github.com/renovatebot/renovate/blob/5558b0d3daa1bd0cdecc18492d36d25c3ba2b3a8/docs/usage/self-hosted-configuration.md)
- [Renovate on Forgejo](https://docs.renovatebot.com/modules/platform/forgejo/)
- [n8n Wait node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.wait)
- [opencode server](https://opencode.ai/docs/server/)
- [OpenChamber and an existing opencode server](https://docs.openchamber.dev/opencode-server/)
