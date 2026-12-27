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

## Keep the runner secure

- A user who may use Docker has far-reaching control over the host. Use a dedicated host or virtual machine if other
  services run there.
- Revoke a runner in **Settings** > **Update runners** if its token may be exposed. The token stops working immediately.
- Renovate is pinned to a tested version in `lookup.sh`. Set `RENOVATE_IMAGE` to try another version.
