---
title: Tokens for all repositories
description: Create each token once for all repositories, and enter it in ezRepo, in n8n, or on the host of the runner.
---

# Tokens for all repositories

You do not need a token for each repository. Create every token on this page once, with access to all your repositories.
A repository that you add later needs no new token.

## Overview

Create only the tokens for the functions that you use:

| Token                         | Needed for                                               | Where you enter it                         |
| ----------------------------- | -------------------------------------------------------- | ------------------------------------------ |
| [Read token](#read-token)     | Everything that ezRepo shows                             | ezRepo: **Provider accounts**              |
| [Runner token](#runner-token) | Every n8n workflow                                       | n8n: one **Bearer Auth** credential        |
| [Clone token](#clone-token)   | Looking up package updates                               | Host: `git-credentials` and `github-token` |
| [Write token](#write-token)   | Applying package updates, status labels, approved merges | Host: `update-token` and `work-item-token` |
| [Agent token](#agent-token)   | Letting an agent plan issues                             | Host: `agent-token`                        |

ezRepo creates the runner token. All other tokens come from GitHub. The files on the host are in `/opt/ezrepo-runner`.
**Never enter a write token in ezRepo or n8n.** n8n only needs the runner token and an SSH key for the host.

## Create a token on GitHub

The links below open the form for a fine-grained personal access token with the correct permissions. For each token:

1. Open the link and check **Resource owner**. A fine-grained token works for one user or one organization only. See
   [Several owners](#several-owners) if your repositories belong to more than one.
2. Under **Repository access**, select **All repositories**. This includes repositories that you create later.
3. Select an expiration, compare the permissions with this page, and generate the token. GitHub shows it only once.

An organization may have to approve the token first. Until then, it can read only public repositories.

### Read token

[Create the read token](https://github.com/settings/personal-access-tokens/new?name=ezRepo+read&actions=read&issues=read&pull_requests=read&vulnerability_alerts=read&security_events=read&secret_scanning_alerts=read)
with **read** access to **Actions**, **Issues**, **Pull requests**, **Dependabot alerts**, **Code scanning alerts**, and
**Secret scanning alerts**. Leave out the three alert permissions if you do not use
[security alerts](./security-alerts).

In ezRepo, open **Provider accounts**, select **Add provider**, choose GitHub, paste the token, and select
**Verify and add provider**. Then add your repositories under **Repositories**. They all use this account.

For other providers, see the [read scopes](../provider-oauth#read-scopes). Their tokens also work for all repositories of
the account.

### Clone token

The package lookup clones each repository. For private repositories, one token replaces the deploy keys of the individual
repositories. [Create the clone token](https://github.com/settings/personal-access-tokens/new?name=ezRepo+clone&contents=read)
with **read** access to **Contents**.

[Save it](#save-a-token-on-the-host) as `github-token`. Then let Git use it for all clones of the runner's user:

```bash
(umask 077; printf 'https://x-access-token:%s@github.com\n' "$(</opt/ezrepo-runner/github-token)" > /opt/ezrepo-runner/git-credentials)
```

```bash
git config --global credential.https://github.com.helper 'store --file /opt/ezrepo-runner/git-credentials'
```

Use clone URLs that start with `https://` in `repositories.txt`, without a token. After you replace the token, run the
first command again.

### Write token

[Create the write token](https://github.com/settings/personal-access-tokens/new?name=ezRepo+runner&contents=write&issues=write&pull_requests=write&statuses=write&workflows=write&actions=read&vulnerability_alerts=read)
with these permissions:

- **Read and write**: **Contents**, **Issues**, **Pull requests**, **Commit statuses**, and **Workflows**
- **Read**: **Actions** and **Dependabot alerts**

If you only use status labels, read and write access to **Issues** and **Pull requests** is enough.

[Save it](#save-a-token-on-the-host) as `update-token`. Labels and merges read the file `work-item-token`. Let it point to
the same token:

```bash
ln -s update-token /opt/ezrepo-runner/work-item-token
```

### Agent token

[Create the agent token](https://github.com/settings/personal-access-tokens/new?name=ezRepo+agent&contents=write&issues=write)
with **read and write** access to **Contents** and **Issues**. Do not use the write token here: without **Workflows**,
GitHub also refuses workflows that an agent changed.

[Save it](#save-a-token-on-the-host) as `agent-token`.

## Save a token on the host

Run this as the runner's user and paste the token. Replace the name of the file as described above:

```bash
(umask 077; read -rsp 'Token: ' token; printf '%s' "$token" > /opt/ezrepo-runner/update-token)
```

Only this user can then read the file. The scripts read it at every start, so you can replace a token at any time.

## Runner token

One token of ezRepo is enough for all n8n workflows:

1. In ezRepo, open **Settings** > **Runners** and select **Add runner**. Assign all repositories that n8n works on.
2. Select **Create token**. Keep **All repositories** turned on, which includes repositories that you assign later.
3. Select the permissions of the workflows that you use, and copy the token:

| Permission                                     | n8n workflow                                  |
| ---------------------------------------------- | --------------------------------------------- |
| **Report packages and apply approved updates** | `lookup.json`, `apply.json`, `ai-repair.json` |
| **Set status labels**                          | `labels.json`                                 |
| **Merge approved pull requests**               | `merge.json`                                  |
| **Work on approved issues with an agent**      | `agent.json`                                  |

You cannot change the permissions later. If you need another one, create a new token and replace it in n8n.

## Credentials in n8n

Create two credentials in n8n and use them in every imported workflow:

| Credential          | Content                                                 | Nodes                                                                                                                  |
| ------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Bearer Auth**     | The runner token, without the word `Bearer`             | **List assigned repositories**, **Claim job**, **Claim task**, **Extend lease**, **Send inventory**, **Report result** |
| **SSH Private Key** | Address of the host, runner's user, and its private key | **Look up updates**, **Start job**, **Perform task**, **Send task**, **Start task**, **Get status**, **Cancel task**   |

Each workflow contains only some of these nodes. The node **Settings** contains no secret, only the URL of ezRepo, the
allowed repositories, and the path of the script. The AI repair may need a second SSH credential if OpenCode runs on
another host.

## Add another repository

The tokens stay the same. The allowlists still name each repository, because a token for all repositories could otherwise
change every one of them:

1. In ezRepo, add the repository, assign it to the runner, and turn on the functions in its tab **Updates and automation**.
2. In n8n, add it to `repositories` in the node **Settings** of each workflow.
3. On the host, add it to the files of the functions that you use: `repositories.txt` for the lookup, `updates.json` for
   updates, `work-items.json` for labels and merges, and `agents.json` for the agent.

The [webhook](../provider-webhooks) of a repository has its own secret, which is not a token. It is optional: without it,
ezRepo looks for changes every 30 minutes by default.

## Several owners

Your personal account and each organization are separate owners. In ezRepo, create one read token for each owner and add
each one as its own provider account. For the host, choose one of these ways:

### One classic token

A [classic token](https://github.com/settings/tokens/new) works for all owners, but it can access **everything** that you
can access and cannot be limited to single permissions. An organization can also forbid it.

| File on the host                  | Scopes                                             |
| --------------------------------- | -------------------------------------------------- |
| `update-token`, `work-item-token` | `repo`, `workflow`                                 |
| `agent-token`                     | `repo`, never `workflow`. Create a separate token. |
| `git-credentials`                 | `repo`                                             |

The scope `repo` always includes write access. GitHub has no classic scope that only reads private repositories.

### One directory for each owner

This way keeps the fine-grained tokens. It needs a second set of files and workflows for each further owner:

1. Copy the files of the runner to another directory, for example `/opt/ezrepo-runner-organization`. Save the tokens of
   this owner there, and list only its repositories in the allowlists. Each script uses the files in its own directory.
2. For clones, create a separate `git-credentials` in this directory and add the owner to the address in the Git
   configuration:

   ```bash
   git config --global credential.https://github.com/organization.helper 'store --file /opt/ezrepo-runner-organization/git-credentials'
   ```

   Configure the first owner in the same way, instead of `https://github.com` alone.

3. In ezRepo, add a second runner with the repositories of this owner and create its token. A shared runner does not work,
   because a workflow would also receive the tasks of the other owner and refuse them.
4. In n8n, duplicate the workflows. Select the new token, and enter the repositories and the path of the new directory in
   **Settings**.

## Keep the tokens secure

- A token for all repositories is convenient, but whoever obtains it can access all of them. For sensitive repositories,
  select **Only select repositories** on GitHub. You can change this selection later without a new token.
- Protect the main branches on GitHub, so that a stolen write token cannot push to them.
- For more separation, use a different token for each function, as described in [Package updates](./package-updates) and
  [Automation](./automation).
- If a token may be exposed, revoke it on GitHub or, for the runner token, under **Settings** > **API tokens** in ezRepo.

## Problems

- **Only public repositories work**: The organization has not approved the token yet, or **Repository access** is limited.
- **A repository of an organization is missing in ezRepo**: The read token belongs to another owner. See
  [Several owners](#several-owners). ezRepo also offers at most 100 repositories for each provider account. If you have
  more, limit the token of an account to the repositories that you want to add.
- **ezRepo shows no security alerts**: The read token lacks an alert permission, or the function is turned off on GitHub.
- **`The repository is not on the allowlist of this host`**: The token is not the reason. See
  [Add another repository](#add-another-repository).
- **n8n gets the status `401` or `403`**: Check the runner token in the **Bearer Auth** credential and its permissions.
