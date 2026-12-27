---
title: Package updates
description: See new versions of the packages your repositories use and set up the n8n runner that finds them.
---

# Package updates

**Package updates** lists newer versions of the packages in your repositories, with the current version, the new version,
the type of update, and the file that declares the package. You see the repositories you are a member of.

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

### 1. Register the runner

As a system administrator, open **Settings** > **Update runners** and select **Add runner**. Enter a name, assign the
repositories, and copy the token. It is shown only once.

### 2. Prepare the host

Create a separate user for the runner that may use Docker. Copy `lookup.sh` and `renovate-lookup.json` to
`/opt/ezrepo-runner` and make the script executable. Create `/opt/ezrepo-runner/repositories.txt` with one line per
allowed repository, consisting of its name in ezRepo and the clone URL:

```text
owner/repository https://github.com/owner/repository.git
```

For a private repository, give the runner's user read-only access, for example with a read-only deploy key and an SSH
clone URL. Do not write a token into the clone URL.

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

ezRepo itself never writes to a provider. It only offers jobs to the runner, and the runner decides with its own
allowlist which repositories it changes.

### Prepare the repository

The repository needs at least one GitHub Actions workflow that runs for pull requests. Without successful checks, the
runner never merges. In ezRepo, a system administrator turns on **Allow updates for this repository**.

Turn off version updates of other tools such as Dependabot, or both create pull requests for the same packages.

### Prepare the host

1. Copy `apply.sh`, `apply.mjs`, and `repair.sh` to `/opt/ezrepo-runner` and make both `.sh` files executable.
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

### Cancel a request

You can cancel a request in ezRepo at any time before the merge. An existing pull request stays open, because only the
runner can write to the repository and canceled requests have no more jobs. Close it on GitHub.

## Keep the runner secure

- A user who may use Docker has far-reaching control over the host. Use a dedicated host or virtual machine if other
  services run there.
- Revoke a runner in **Settings** > **Update runners** if its token may be exposed. The token stops working immediately.
- Renovate is pinned to a tested version in `lookup.sh`. Set `RENOVATE_IMAGE` to try another version.

If the runner applies updates, also consider the following:

- The write token exists only on the host. It is never sent to ezRepo or n8n.
- Repair rules run code of the repository and its packages. They run in a separate container that receives only the files
  of the branch, but neither the token nor the Git directory. Afterward, the runner checks which files changed.
- That container can still reach the network. Restrict access to your internal network on the host if necessary.
- Protect the default branch and require the checks there. GitHub then enforces them independently of the runner.
- A user who can start `apply.sh` with SSH can write to all repositories in `updates.json`. Protect the SSH key in n8n.
