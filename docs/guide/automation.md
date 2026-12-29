---
title: Automation
description: Let a runner in your own network act on the decisions that you make in the inbox.
---

# Automation

ezRepo only reads from your providers. A runner in your own network can act on your decisions in the
[inbox](./inbox). At the moment, it can show the status of issues and pull requests as a label in GitHub repositories.

## How it works

1. You approve an entry, or its status changes for another reason. ezRepo stores a task for the runner.
2. An [n8n](https://n8n.io) workflow in your network asks ezRepo for tasks every minute.
3. The runner checks each task with its own allowlist, performs it at the provider, and reports the outcome.

n8n opens every connection. **ezRepo needs no access to your network**, so you do not have to open a port or publish n8n.
ezRepo also never receives the token for your provider. The runner does not receive commands from ezRepo, only data such
as the number of an issue and the name of a label.

Every automation is off by default. A system administrator turns it on for each repository.

## Status labels

The runner sets the label of the current status and removes the label of the previous one. It creates a missing label and
leaves all other labels unchanged. After several quick changes, it sets only the last status.

| Status          | Default label        |
| --------------- | -------------------- |
| **New**         | None                 |
| **Approved**    | `ezrepo-approved`    |
| **Planned**     | `ezrepo-planned`     |
| **In progress** | `ezrepo-in-progress` |
| **In review**   | `ezrepo-in-review`   |
| **Done**        | `ezrepo-done`        |
| **Rejected**    | `ezrepo-rejected`    |
| **Failed**      | `ezrepo-failed`      |

System administrators change the names under **Settings** > **System**. An empty name sets no label for this status. The
labels only show the status: if you change them on GitHub, the status in ezRepo stays the same.

## Set up the label workflow

You need a self-hosted n8n instance and a Linux host with Bash and Docker that n8n can reach with SSH. You can use the same
host and runner as for [package updates](./package-updates#set-up-the-runner). The files are in
[`integrations/n8n`](https://github.com/tobiaswaelde/ezrepo/tree/main/integrations/n8n).

### 1. Create the token for ezRepo

As a system administrator, open **Settings** > **Runners**. Add a runner with the repositories, or use an existing one.
Then create a token with only the permission **Set status labels** and copy it.

### 2. Prepare the host

1. Copy `work-item.sh` and `work-item.mjs` to `/opt/ezrepo-runner` and make `work-item.sh` executable.
2. Create a fine-grained personal access token on GitHub for the allowed repositories only. It needs read and write access
   to **Issues** and **Pull requests**, and no other permission besides the required read access to **Metadata**.
3. Save the token as `/opt/ezrepo-runner/work-item-token`, readable only for the runner's user.
4. Create `/opt/ezrepo-runner/work-items.json`. A repository that is missing in this file is never changed:

```json
{
  "owner/repository": {
    "kinds": ["LABEL"],
    "labelPrefixes": ["ezrepo-"]
  }
}
```

| Setting         | Meaning                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `kinds`         | Tasks that the runner may perform in this repository. Required.                                    |
| `labelPrefixes` | The runner sets and removes only labels with one of these prefixes. Default: `ezrepo-`.            |
| `endpoint`      | Address of the API of a GitHub Enterprise Server, for example `https://github.example.com/api/v3`. |

The prefix prevents that a changed setting in ezRepo triggers a workflow that reacts to another label. If you use label
names without the prefix `ezrepo-`, add their prefix here first.

### 3. Import the workflow

1. Import `labels.json` into n8n.
2. In **Settings**, enter the URL of ezRepo, the allowed repositories, and the path of `work-item.sh`.
3. In **List assigned repositories**, **Claim task**, and **Report result**, select a **Bearer Auth** credential with the
   token of the runner.
4. In **Perform task**, select an **SSH Private Key** credential for the runner's user.
5. Activate the workflow.

### 4. Turn on the labels

1. In ezRepo, open the details of the repository and turn on **Show the status as a label**.
2. Approve an issue in the inbox. GitHub shows `ezrepo-approved` after about a minute.

Only changes from now on set a label. Existing entries receive one with their next change.

## If a label is missing

- Check the executions of the workflow in n8n. The output of **Perform task** contains the reason for a refused task.
- `NOT_ALLOWED` means that an allowlist does not contain the repository, the kind, or the prefix of the label. Both the
  **Settings** of the workflow and `work-items.json` must contain the repository.
- `INTERNAL` usually means that the token for GitHub lacks a permission.
- After a refused or failed task, the label is set with the next change of the status.
- If GitHub or the host is not available, ezRepo offers the task again after ten minutes.

## Keep the runner secure

- Use a separate token for ezRepo and for GitHub for each purpose, with only the listed permissions.
- The token for GitHub exists only on the host. It is never sent to ezRepo or n8n.
- A user who can start `work-item.sh` with SSH can change labels in all repositories in `work-items.json`. Protect the SSH
  key in n8n.
- Revoke a token under **Settings** > **API tokens** if it may be exposed.
