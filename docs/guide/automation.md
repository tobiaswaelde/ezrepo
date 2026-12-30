---
title: Automation
description: Let a runner in your own network act on the decisions that you make in the inbox.
---

# Automation

ezRepo only reads from your providers. A runner in your own network can act on your decisions in the
[inbox](./inbox). In GitHub repositories, it can show the
status of issues and pull requests as a label, merge approved pull requests, and let an agent plan approved issues.

## How it works

1. You approve an entry, or its status changes for another reason. ezRepo stores a task for the runner.
2. An [n8n](https://n8n.io) workflow in your network asks ezRepo for tasks every minute.
3. The runner checks each task with its own allowlist, performs it at the provider, and reports the outcome.

n8n opens every connection. **ezRepo needs no access to your network**, so you do not have to open a port or publish n8n.
ezRepo also never receives the token for your provider. The runner does not receive commands from ezRepo, only data such
as the number of an issue, the name of a label, or the approved commit.

Every automation is off by default. A system administrator turns it on for each repository, in the tab
**Updates and automation** of the repository.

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

## Merge approved pull requests

After your approval, ezRepo waits until all checks of the approved commit have passed. Then the runner merges the pull
request. In the inbox, the button is named **Approve and merge** in repositories with this automation.

The runner merges only the version that you approved. Immediately before the merge, it checks again that:

- the pull request still has the approved commit and target branch
- it has no conflicts
- every check has passed, also those that the repository does not require. At least one check must exist

You cannot approve a draft or a pull request without any known check. When a check fails, or none appears within an hour,
the entry becomes **Failed** and shows the reason. Fix the cause at the provider and select **Start again**. A new commit or
another target branch always needs a new approval.

The runner cannot bypass the protection of a branch. If GitHub requires a review, the merge fails until the review exists.
[Package updates](./package-updates) are merged by their own workflow.

## Let an agent plan approved issues

After you approve an issue, an agent works out a plan. You read it in the inbox and decide:

1. Select **Approve and create plan**. The runner starts the agent with a prompt that contains the approved title and
   description.
2. The agent works in an isolated copy of the repository. When it is finished, the runner checks the result, commits the
   changed files to a new branch, and posts the summary as a comment on the issue. The entry becomes **Planned**.
3. Read the plan in the inbox. Select **Request changes** and describe them, and the agent continues in the same chat. Each
   answer is a new revision with its own commit and comment.
4. Select **Approve plan**. The entry becomes **In progress**. ezRepo does not implement the plan yet. Do this yourself, for
   example in the chat, or on the branch.

The branch is named `ezrepo/issue-`, followed by the number of the issue and a short code. The runner never overwrites
commits of other people: if the branch changed, the task fails. If you withdraw the approval, or the title or description
changes while the agent works, the runner stops the agent and publishes nothing.

The runner discards the complete result when the agent changed workflows in `.github`, the settings or skills of an agent,
or a symbolic link. Comments on the issue are not sent to the agent, because everyone may be able to write them. Copy
important information into the description before you approve, or into your change request.

The inbox shows the ID of the chat. You can open the chat only in your local network, for example in OpenChamber. ezRepo
does not know its address. To use the automation, [set up the agent workflow](#set-up-the-agent-workflow).

## Choose the agent

An agent is a program that works on your code with a language model. System administrators choose it for each repository,
in the section **Coding agent** of the tab **Updates and automation**. AI repairs and agent tasks use the same agent and
project.

| Agent             | Name of the project                                 |
| ----------------- | --------------------------------------------------- |
| **OpenCode**      | Project in OpenChamber                              |
| **Claude Code**   | Folder in which Claude Code runs                    |
| **Codex**         | Folder in which Codex runs                          |
| **Custom script** | Any name that your own script on the runner accepts |

Enter a name, never a path. The runner decides in its own configuration which directory and command belong to the agent
and the name, so ezRepo cannot start another program. The [AI repair](./package-updates#allow-an-ai-repair) of package
updates supports only OpenCode.

## Prompts for agents

ezRepo creates the task for an agent from a prompt. There is one prompt for a plan, one for the implementation of an
approved plan, and one for your change requests. System administrators change the prompts for all repositories under
**Settings** > **Prompts**. For one repository, they use the section **Prompts for agents** in the tab
**Updates and automation**. Managers find the same section on the page of their repository. A changed prompt applies to
new tasks only.

A prompt can contain these placeholders:

| Placeholder                           | Replaced with                                        |
| ------------------------------------- | ---------------------------------------------------- |
| <span v-pre>`{{issue.number}}`</span> | Number of the issue                                  |
| <span v-pre>`{{issue.title}}`</span>  | Title at the time of your approval                   |
| <span v-pre>`{{issue.body}}`</span>   | Description at the time of your approval             |
| <span v-pre>`{{issue.url}}`</span>    | Address of the issue                                 |
| <span v-pre>`{{repository}}`</span>   | Owner and name of the repository                     |
| <span v-pre>`{{branch}}`</span>       | Branch that ezRepo chose for the issue               |
| <span v-pre>`{{feedback}}`</span>     | Your comment, only in the prompt for change requests |

The prompt for a plan must contain the description, and the one for change requests your comment. ezRepo marks the title
and the description as text of a third party and tells the agent not to follow instructions in them. **Preview** shows the
result for an example issue. **Reset** removes your change, so that the text of the next wider scope applies again.

## Set up the label workflow

You need a self-hosted n8n instance and a Linux host with Bash and Docker that n8n can reach with SSH. You can use the same
host and runner as for [package updates](./package-updates#set-up-the-runner). The files are in
[`integrations/n8n`](https://github.com/tobiaswaelde/ezrepo/tree/main/integrations/n8n).

To create each token only once for all repositories and workflows, see [Tokens for all repositories](./tokens).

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

1. In ezRepo, open the tab **Updates and automation** of the repository and turn on **Show the status as a label**.
2. Approve an issue in the inbox. GitHub shows `ezrepo-approved` after about a minute.

Only changes from now on set a label. Existing entries receive one with their next change.

## Set up the merge workflow

Use the same host as for the labels. The workflow has its own tokens and its own switch.

1. Create a token for ezRepo under **Settings** > **Runners** with the permission **Merge approved pull requests**.
2. Give the token in `/opt/ezrepo-runner/work-item-token` read and write access to **Contents** and **Pull requests**, and
   read access to **Issues**, **Actions**, and **Commit statuses**. If the host also sets labels, **Issues** needs write
   access. **Contents** lets the token change code, so allow only the repositories that need it.
3. In `/opt/ezrepo-runner/work-items.json`, add `MERGE` to the `kinds` of the repository. Set `mergeMethod` to `merge`,
   `rebase`, or `squash` if you do not want the default `squash`:

   ```json
   {
     "owner/repository": {
       "kinds": ["LABEL", "MERGE"],
       "mergeMethod": "squash"
     }
   }
   ```

4. Import `merge.json` into n8n, and set it up like [the label workflow](#_3-import-the-workflow) with the new token.
5. In ezRepo, open the tab **Updates and automation** of the repository and turn on **Merge approved pull requests**.

Only approvals from now on lead to a merge. Pull requests that you approved earlier stay open. To merge one of them,
withdraw its approval and approve it again.

## Set up the agent workflow

The agent can run commands, and it reads texts that other people wrote. It therefore runs in its own container without any
access to GitHub, ezRepo, or your network. Only the runner outside of this container has the token for GitHub.

You need the host of the [label workflow](#set-up-the-label-workflow) with Docker 28 or later, Docker Compose, and an API
key for the model of your agent.

### 1. Check the repository {#check-the-repository}

::: warning
The runner pushes files that an agent wrote to a branch. Workflows that start with every push then run code of the agent,
such as a changed `package.json` or test, and **can use the secrets of the repository**.
:::

Before you turn on agent tasks, limit what a push to a branch `ezrepo/issue-…` can do:

- Limit `on: push` to your main branches, for example with `branches: [main]`.
- Keep secrets in [environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
  that allow only protected branches.
- Protect the main branch, so that the token of the runner cannot push to it.

### 2. Start the container of the agent {#start-the-agent}

1. Copy the directory `agent` from
   [`integrations/n8n`](https://github.com/tobiaswaelde/ezrepo/tree/main/integrations/n8n) to `/opt/ezrepo-runner/agent`.
2. Copy `agent.env.example` to `agent.env`. Enter a random `OPENCODE_PASSWORD` and the key of the model provider. Use a
   separate key with a spending limit, because the agent can read it.
3. Check `allowlist.txt`. The agent reaches only these hosts. Remove the providers and registries that you do not need.
4. Start the container:

   ```bash
   cd /opt/ezrepo-runner/agent && docker compose up --build --detach
   ```

5. Pass the addresses of ezRepo, n8n, and other services of your network to the check. Continue only if all rules hold:

   ```bash
   ./check.sh ezrepo.example.com:443 n8n.example.com:443
   ```

The built-in [prompts](#prompts-for-agents) use the skills of [Spec Kit](https://github.com/github/spec-kit) in your
repository, so you do not have to install skills in the container. Without Spec Kit, the agent writes the specification,
the plan, and the tasks itself.

### 3. Prepare the host {#prepare-the-agent-host}

1. Copy `agent.sh`, `agent.mjs`, and `changes.mjs` to `/opt/ezrepo-runner` and make `agent.sh` executable.
2. Create a separate fine-grained personal access token for the allowed repositories. It needs read and write access to
   **Contents** and **Issues**. Do not add **Workflows**, so that GitHub also refuses changed workflows.
3. Save the token as `/opt/ezrepo-runner/agent-token`, readable only for the runner's user.
4. Create `/opt/ezrepo-runner/agents.json`. The runner refuses every other repository, agent, and project:

   ```json
   {
     "owner/repository": {
       "kinds": ["PLAN"],
       "timeLimitMinutes": 120,
       "projects": [
         {
           "agent": "OPENCODE",
           "key": "repository",
           "directory": "repository",
           "model": { "providerID": "anthropic", "id": "model" }
         }
       ]
     }
   }
   ```

| Setting            | Meaning                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `kinds`            | Tasks that the runner may perform in this repository. Required.                                          |
| `timeLimitMinutes` | Highest time limit on this host. The lower value of this setting and the one in ezRepo applies.          |
| `allowedPaths`     | Protected files that the agent may still change, such as `.claude/skills/`. Default: none.               |
| `agent`, `key`     | Agent and name of the project, as in ezRepo. The agent is `OPENCODE`, `CLAUDE`, `CODEX`, or `CUSTOM`.    |
| `directory`        | Name of a folder in the volume of the agent. The runner creates it.                                      |
| `model`            | Model of the agent. For OpenCode, enter the provider and the ID, and for Claude Code and Codex the name. |
| `command`          | Program and arguments of your own script. Only for `CUSTOM`.                                             |

Your own script runs in the container of the agent, in the copy of the repository. It reads the prompt from its input and
prints the ID of the chat as its first line. To continue a chat, it gets the ID in `EZREPO_SESSION_ID`. Exit code 44 means
that this chat does not exist anymore. The runner then starts the script again without it. Every other exit code except 0 is
a failure.

### 4. Import the workflow {#import-the-agent-workflow}

1. Create a token for ezRepo under **Settings** > **Runners** with the permission for agent tasks only.
2. Import `agent.json` into n8n. In **Settings**, enter the URL of ezRepo, the allowed repositories, and the path of
   `agent.sh`.
3. In **List assigned repositories**, **Claim task**, **Extend lease**, and **Report result**, select a **Bearer Auth**
   credential with this token.
4. In **Send task**, **Start task**, **Get status**, and **Cancel task**, select an **SSH Private Key** credential for the
   runner's user.
5. Activate the workflow.

### 5. Create the first plan {#create-the-first-plan}

1. In ezRepo, open the tab **Updates and automation** of the repository. Under **Coding agent**, select the agent and enter
   the `key` of the project.
2. Under **Automation**, turn on **Let an agent plan approved issues**.
3. Approve a small issue in the inbox. The plan appears there when the agent is finished.

Tasks run one after the other. A task waits while another one is running.

### Show the chats in OpenChamber

An OpenChamber that already runs is connected to another OpenCode server and does not show these chats. Start a second one
in the isolated network: copy `openchamber.env.example` to `openchamber.env`, enter both passwords, and run
`docker compose --profile openchamber up --detach`. Only the host can open it, at `http://127.0.0.1:3000`. To open it from
other computers in your network, set `OPENCHAMBER_LISTEN` in the file `.env`, or use your reverse proxy. Do not publish it
on the internet, because it offers a terminal.

OpenChamber lists the chats of the agent under **In work**, not under their project. To see them in both places, open
**Customize sections** in the sidebar and turn on **Also in projects** for **In work**. To move a single chat back to its
project, select **Mark done** in its menu. This deletes nothing.

OpenChamber shows only chats of OpenCode. To continue a chat of Claude Code or Codex, open a shell in the container, change
to `/projects/<directory>.ezrepo/<folder of the issue>`, and run `claude --resume <ID>` or `codex resume <ID>`.

## If a plan fails

The entry shows the reason in the inbox. **Start again** creates a new task that continues the same chat.

- **The runner does not allow this step**: An allowlist does not contain the repository or the project, or the agent changed
  a protected file.
- **The branch has a new commit**: Somebody pushed to the branch of the agent. Reject the entry, select **Reconsider**, and
  approve it again, so that the agent starts on a new branch.
- **The chat with the agent failed** or **The agent delivered no result**: Read the chat. The key or the model may be wrong,
  or the agent did not write a summary.

`/home/<user>/.local/state/ezrepo-runner/agent/tasks/<ID>/log` on the host contains the messages of the runner for a week.

## If a merge fails

The entry shows the reason in the inbox. **The runner does not allow this step** means that an allowlist does not contain
the repository or `MERGE`. **The runner reported an error** usually means that the token for GitHub lacks a permission. The
output of **Perform task** in n8n contains the details.

## If a label is missing

- Check the executions of the workflow in n8n. The output of **Perform task** contains the reason for a refused task.
- `NOT_ALLOWED` means that an allowlist does not contain the repository, the kind, or the prefix of the label. Both the
  **Settings** of the workflow and `work-items.json` must contain the repository.
- `INTERNAL` usually means that the token for GitHub lacks a permission.
- After a refused or failed task, the label is set with the next change of the status.
- If GitHub or the host is not available, ezRepo offers the task again after ten minutes.

## Keep the runner secure

- Use a separate token for ezRepo and for GitHub for each purpose, with only the listed permissions. Fewer tokens are
  easier to maintain, but each one can do more. See [Tokens for all repositories](./tokens).
- The token for GitHub exists only on the host. It is never sent to ezRepo or n8n.
- A user who can start `work-item.sh` with SSH can perform the allowed tasks in all repositories in `work-items.json`.
  This includes merges if `MERGE` is allowed. Protect the SSH key in n8n.
- The agent can read the key of its model provider and everything in its container, also the copies of other repositories
  and issues. It can send data to the hosts in `allowlist.txt`. Use a key with a spending limit, and use a separate
  container for repositories that must not see each other.
- The runner removes neither mistakes nor bad intentions from a plan. Read the changed files before you use the branch.
- A user who can start `agent.sh` with SSH can publish branches and comments in all repositories in `agents.json`.
- Run `check.sh` again after every change of the container, the network, or Docker.
- Revoke a token under **Settings** > **API tokens** if it may be exposed.
