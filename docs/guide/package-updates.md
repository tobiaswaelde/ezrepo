---
title: Package updates
description: See new versions of the packages your repositories use and set up the n8n runner that finds them.
---

# Package updates

**Package updates** lists newer versions of the packages in your repositories, with the current version, the new version,
the type of update, and the file that declares the package.

![Package updates](/screenshots/package-updates.png)

## Access

Every user sees the updates of the assigned repositories. System administrators and users with the repository role
**Manager** can approve updates. System administrators set up the runner.

## Review updates

Filter by type, repository, or package manager, or [group the list](./tables-search#group-entries), for example by
package.

- Updates that fix an open vulnerability are marked and listed first. Only users who can read the
  [security alerts](./security-alerts) of a repository see this information.
- ezRepo warns you when the last check of a repository is more than 48 hours old.
- Subscribe a [notification channel](../notifications) to **New package version available** to hear about new versions. Many
  versions can appear at the same time, so use a digest for this event.

ezRepo does not look for updates itself. A runner on your own infrastructure does this and sends the result to ezRepo.
After an additional setup, the runner can also [apply updates that you approve](#apply-approved-updates).

## How it works

1. An [n8n](https://n8n.io) workflow asks ezRepo once a day which repositories are assigned to the runner.
2. For each repository that is also on the runner's own allowlist, the workflow starts a script on a host with Docker.
3. The script makes a shallow clone and lets [Renovate](https://docs.renovatebot.com) look for updates. Renovate runs in
   lookup mode and changes nothing.
4. The workflow sends the reduced result to ezRepo.

n8n opens every connection. Neither ezRepo nor the internet needs access to n8n or the host. The runner token is accepted
only for assigned repositories, and ezRepo never sends the runner any provider credentials.

The first result of a repository is a silent baseline. Notifications start with the versions found afterward.

## Set up the runner

You need a self-hosted n8n instance and a Linux host with Bash, Git, and Docker that n8n can reach with SSH. The files are
in [`integrations/n8n`](https://github.com/tobiaswaelde/ezrepo/tree/main/integrations/n8n).

To create each token only once for all repositories and workflows, see [Tokens for all repositories](./tokens).

### 1. Register the runner

As a system administrator, open **Settings** > **Runners** and select **Add runner**. Enter a name and assign the
repositories. Then create a token with the permission **Report packages and apply approved updates** and copy it. The
token is shown only once.

### 2. Prepare the host

Create a separate user for the runner that may use Docker. Copy `lookup.sh` and `renovate-lookup.json` to
`/opt/ezrepo-runner` and make the script executable. Create `/opt/ezrepo-runner/repositories.txt` with one line per
allowed repository, consisting of its name in ezRepo and the clone URL:

```text
owner/repository https://github.com/owner/repository.git
```

For a private repository, give the runner's user read-only access, for example with a read-only deploy key and an SSH
clone URL, or with [one token for all repositories](./tokens#clone-token). Do not write a token into the clone URL.

Without a GitHub token, Renovate skips most GitHub Actions. To include them, create a fine-grained personal access token
that has only the default read access to public repositories. Save it as `/opt/ezrepo-runner/github-token`, readable only
for the runner's user.

Test the script as the runner's user:

```bash
/opt/ezrepo-runner/lookup.sh owner/repository | head -c 200
```

The output starts with `{"capturedAt":`.

### 3. Import the workflow

1. Import `lookup.json` into n8n.
2. In **Settings**, enter the URL of ezRepo, the allowed repositories, and the path of the script.
3. In **List assigned repositories** and **Send inventory**, select a **Bearer Auth** credential with the runner token.
4. In **Look up updates**, select an **SSH Private Key** credential for the runner's user.
5. Execute the workflow once, check **Package updates** in ezRepo, and then activate the workflow.

The workflow starts every day at 5:00 AM in the time zone of n8n. If a lookup fails, the other repositories are still
updated and n8n shows the execution as failed.

## Apply approved updates

You can approve updates in ezRepo and let the runner apply them in GitHub repositories:

1. A manager of the repository selects updates and approves the exact versions. Patch and minor updates
   share one request, and each major update gets its own.
2. The runner lets Renovate create a pull request with exactly these versions. If Renovate offers something else, nothing
   is written and the request ends.
3. The workflows of the repository test the pull request.
4. When all checks pass, the runner merges patch and minor updates. A major update waits until you confirm the merge.
5. When a check fails, the runner tries each configured repair rule once. If the checks still fail, ezRepo asks for help.
   You can then repair the pull request yourself or [allow one AI repair](#allow-an-ai-repair).

ezRepo itself never writes to a provider. It only offers jobs to the runner, and the runner decides with its own
allowlist which repositories it changes.

### Approve updates

1. Select the updates in the table, also of several repositories. The checkbox in the header selects all shown updates. The
   selection stays when you change the page, the filters, or the groups.
2. Select **Approve selection**. The dialog lists each planned pull request: one for the patch and minor updates of each
   repository, and one for each major update.
3. Confirm the dialog. If a part fails, the other updates are still approved. The failed ones stay selected, so you can try
   again.

Only one new version of a package can be selected per file. **Approve** in a row approves a single update, and
**Approve patch and minor updates** offers all of them for one repository.

The table stays open and shows the state of each approved update, for example **Checks running**. It refreshes every
15 seconds while an update is in progress. Select the state to see the details or to confirm a merge.

### Prepare the repository

The repository needs at least one GitHub Actions workflow that runs for pull requests. Without successful checks, the
runner never merges. In ezRepo, a system administrator turns on **Allow updates for this repository** in the tab
**Updates and automation** of the repository.

Turn off version updates of other tools such as Dependabot, or both create pull requests for the same packages.

### Prepare the host

1. Copy `apply.sh`, `apply.mjs`, `changes.mjs`, and `repair.sh` to `/opt/ezrepo-runner` and make both `.sh` files executable.
2. Create a fine-grained personal access token for the allowed repositories only. Renovate requires read and write access
   to **Commit statuses**, **Contents**, **Issues**, **Pull requests**, and **Workflows**. Add read-only access to
   **Actions** and **Dependabot alerts**. Use a separate account if possible, because its owner appears as the author.
3. Save the token as `/opt/ezrepo-runner/update-token`, readable only for the runner's user.
4. Create `/opt/ezrepo-runner/updates.json`. A repository that is missing in this file is never changed:

```json
{
  "owner/repository": {
    "mergeMethod": "squash",
    "repairRules": ["regenerate-lockfile", "format", "add-changeset"],
    "repairImage": "node:24-bookworm",
    "changesetPackages": ["package-name"]
  }
}
```

All settings of a repository are optional:

| Setting             | Meaning                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------- |
| `mergeMethod`       | `squash` (default), `merge`, or `rebase`. The repository must allow it.                       |
| `repairRules`       | Rules that may run when a check fails, see below. Default: none.                              |
| `repairImage`       | Image with Node.js and Bash that matches the repository. Default: `node:24-bookworm`.         |
| `changesetPackages` | Packages that `add-changeset` lists in the changeset. Each one receives a patch version bump. |

The repair rules support npm, pnpm, and Yarn 2 or later:

| Rule                  | What it does                                                                   | What it may change                                    |
| --------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `regenerate-lockfile` | Updates the lockfile without running install scripts                           | Lockfiles                                             |
| `format`              | Installs the packages without install scripts and runs the `format` script     | Existing files, except workflows and package versions |
| `add-changeset`       | Adds a [changeset](https://github.com/changesets/changesets) with the versions | One new file in `.changeset`                          |

ezRepo learns about the configured rules with the next package lookup.

### Import the update workflow

1. Import `apply.json` into n8n.
2. In **Settings**, enter the URL of ezRepo, the allowed repositories, and the path of `apply.sh`.
3. In **List assigned repositories**, **Claim job**, **Extend lease**, and **Report result**, select the **Bearer Auth**
   credential with the runner token.
4. In **Start job** and **Get status**, select the **SSH Private Key** credential.
5. Activate the workflow and approve a small patch update first.

The workflow asks for a job every minute. If n8n or the host restarts, ezRepo offers the job again after ten minutes. The
runner then continues with the existing pull request instead of creating a second one.

The log of a job stays on the host for a week, in `~/.local/state/ezrepo-runner/jobs`. ezRepo receives only the outcome.

### Allow an AI repair

AI is optional and never starts on its own. When an update needs help, a manager can allow exactly one attempt:

1. The manager selects **Allow AI repair** in the request and confirms the displayed commit.
2. The runner starts a session in a linked project of [OpenCode](https://opencode.ai). The session gets the files of the
   branch and the logs of the failed checks.
3. The runner commits the changed files to the pull request, and the workflows of the repository test them.
4. When all checks pass, the merge always waits for your confirmation, even for a patch update.

You can follow the session in OpenCode, or in [OpenChamber](https://docs.openchamber.dev/opencode-server/) if it uses the same OpenCode server.
The session is interrupted at the time limit of the repository, 30 minutes by default.

The session can only read and edit files. It has no shell and no network access, so it cannot run the tests, push, or
merge. If it changes a workflow, a symbolic link, or the configuration of OpenCode, the runner discards the whole repair.

This step requires OpenCode 2 with a configured model provider. Prepare the host where OpenCode runs:

1. Set up the host as described in [Prepare the host](#prepare-the-host), with a separate user for the runner. Also
   copy `ai-repair.mjs` to `/opt/ezrepo-runner`.
2. Start OpenCode with a password: `OPENCODE_PASSWORD=… opencode serve`. Save the same password as
   `/opt/ezrepo-runner/opencode-password`, readable only for the runner's user.
3. Clone the repository for the user of OpenCode if necessary, and give both users access with a shared group. In this
   example, `coder` runs OpenCode and `runner` is the runner's user:

   ```bash
   sudo groupadd ezrepo-coding
   sudo usermod -aG ezrepo-coding coder
   sudo usermod -aG ezrepo-coding runner
   sudo install -d -o coder -g ezrepo-coding -m 2775 /srv/projects/repository.ezrepo
   sudo chgrp -R ezrepo-coding /srv/projects/repository
   sudo chmod -R g+rwX /srv/projects/repository
   sudo find /srv/projects/repository -type d -exec chmod g+s {} +
   sudo -u coder git -C /srv/projects/repository config core.sharedRepository group
   sudo -u coder git config --global --add safe.directory '/srv/projects/repository.ezrepo/*'
   ```

   Restart OpenCode afterward so that it uses the new group.

4. Add the project to the repository in `/opt/ezrepo-runner/updates.json`:

   ```json
   {
     "owner/repository": {
       "codingProjects": {
         "project": {
           "directory": "/srv/projects/repository",
           "url": "http://127.0.0.1:4096",
           "model": { "providerID": "provider", "id": "model" }
         }
       }
     }
   }
   ```

   `url` defaults to the value shown. Without `model`, OpenCode uses its default model.

5. In ezRepo, open the tab **Updates and automation** of the repository. Under **Coding agent**, select **OpenCode** and
   enter the name of the project, here `project`. Then set the time limit in the section for package updates.
6. Import `ai-repair.json` into n8n and configure it like `apply.json`. Select the **SSH Private Key** credential for the
   host where OpenCode runs. It may be another host than the one for `apply.json`.

Each session works in its own directory in `/srv/projects/repository.ezrepo`, on a local branch named `ezrepo-ai/…`. The
runner removes it after a week when the next AI repair starts.

### Cancel a request

You can cancel a request in ezRepo at any time before the merge. An existing pull request stays open, because only the
runner can write to the repository and canceled requests have no more jobs. Close it on GitHub.

## Problems

- **No package data yet**: No runner has reported packages for your repositories. Check that the workflow in n8n is active
  and that the repository is assigned to the runner.
- **Outdated data**: The last check is more than 48 hours old. Check the executions of the workflow in n8n.
- **Approval is not available everywhere**: The message names the reason, such as a missing runner, missing checks, or a
  provider other than GitHub. See [Prepare the repository](#prepare-the-repository).

## Keep the runner secure

- A user who may use Docker has far-reaching control over the host. Use a dedicated host or virtual machine if other
  services run there.
- Revoke a token in **Settings** > **API tokens** if it may be exposed. It stops working immediately. Revoking a runner
  in **Settings** > **Runners** revokes all its tokens.
- Renovate is pinned to a tested version in `lookup.sh`. Set `RENOVATE_IMAGE` to try another version.

If the runner applies updates, also consider the following:

- The write token exists only on the host. It is never sent to ezRepo or n8n.
- Repair rules run code of the repository and its packages. They run in a separate container that receives only the files
  of the branch, but neither the token nor the Git directory. Afterward, the runner checks which files changed.
- That container can still reach the network. Restrict access to your internal network on the host if necessary.
- Protect the default branch and require the checks there. GitHub then enforces them independently of the runner.
- A user who can start `apply.sh` with SSH can write to all repositories in `updates.json`. Protect the SSH key in n8n.

If you allow AI repairs, also consider the following:

- Logs and package names can contain instructions from third parties. The runner marks them as untrusted data, but a model
  can still follow them. The restrictions of the session therefore do not depend on the model.
- OpenCode enforces these restrictions, not the operating system. Run OpenCode as a user who can read neither the write
  token nor other secrets.
- The files of the branch and the logs are sent to the model provider that you configured in OpenCode.
- The workflows of the repository run the changed code before you review it, like for every pull request. Do not give
  workflows for pull requests access to secrets that they do not need.
- Review the changes in the pull request before you confirm the merge.
