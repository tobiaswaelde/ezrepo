# Contract: Agent Environment

Interfaces between the runner, the container of the agent, and GitHub.

## Files on the host

| File                      | Content                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `github-apps.json`        | One entry per owner of repositories, see below                                                                     |
| `github-apps/<owner>.pem` | Private key of the app, readable only for the user of the runner and never mounted into the container of the agent |
| `agents.json`             | Existing. `kinds` can contain `IMPLEMENT`                                                                          |
| `published/<id>.json`     | Existing. Branch, commit, and pull request of the last task per work item                                          |

`agent-token` is no longer used after phase 3. The tokens for labels and merges stay separate.

`github-apps.json` maps the owner of a repository, a user or an organization, to its app:

```json
{
  "example-user": { "appId": 1 },
  "example-org": { "appId": 2, "endpoint": "https://github.example.com/api/v3" }
}
```

The names of owners are compared without regard to case. The runner selects the app by the owner of the repository. An owner without an entry ends a task with `NO_ACCESS`. Several owners can have the same `appId` if this app is public.

## Create an app

`setup-github-app.mjs <owner>` runs once per owner on the host of the runner:

1. It serves a page on the loopback interface. The administrator opens it, through an SSH tunnel if the host has no browser.
2. The page sends a manifest with the name, the permissions below, no webhook, and `public: false` to GitHub. The administrator confirms it there as the owner or as the manager of the organization.
3. GitHub returns to the page with a temporary code and a random state. The script checks the state, exchanges the code once, and stores only the ID and the private key.
4. The script prints the address where the administrator installs the app for selected repositories.

The script never overwrites an existing entry or key without `--replace`, and it never prints the key. An app that was created manually with the same permissions works as well.

## Permissions of the app

| Permission                            | Access | Purpose                              |
| ------------------------------------- | ------ | ------------------------------------ |
| `contents`, `issues`, `pull_requests` | write  | Branch, section, and pull request    |
| `actions`, `checks`, `statuses`       | read   | Wait for the checks                  |
| `metadata`                            | read   | Always included, rules of the branch |

The runner requests exactly these permissions for exactly one repository. It refuses to start with `NOT_ALLOWED` if the app itself has another permission with write access. For the verification it uses a second token with read access only.

## Token in the container

- Path: `/run/ezrepo/token` in a `tmpfs`, written through standard input of `docker exec`, never as an argument.
- The runner replaces it every 45 minutes, and removes and revokes it at the end of every task, also after a cancellation.
- Git uses a credential helper that answers only for the host of the repository. `gh` is a wrapper that sets `GH_TOKEN` for one call.
- Without a running task, the container has no access. Chats that a person continues in OpenChamber therefore cannot publish.

## Phases of a task

| Phase     | Place     | `PLAN`                                                           | `IMPLEMENT`                                          |
| --------- | --------- | ---------------------------------------------------------------- | ---------------------------------------------------- |
| `prepare` | Runner    | Verify access, rules, issue, and branch, and create the bundle   | The same                                             |
| `session` | Container | Create the branch, run the prompt, commit, push, add the section | Run the prompt, wait for checks, ask for corrections |
| `verify`  | Runner    | Compare branch, commit, changed files, and section               | Also compare the pull request and its checks         |

During the implementation, the script compares `tasks.md` of the last pushed commit once per minute and marks completed task IDs in the section.

The script changes the issue only if the current description begins with the approved text. Otherwise it changes nothing and ends with `HEAD_CHANGED`, and the synchronization expires the approval.

If the description would become too long for GitHub, the section contains the problem, the task list, and a link to the files. If that is still too long, it contains only the link.

## Verification

A result is successful only if all of these are true at GitHub:

- The branch exists and contains the approved or expected commit.
- No file between the default branch and the commit is protected according to `changes.mjs`, except for `allowedPaths`.
- For `PLAN`: the changes since the start are only planning files, and the description is the approved text with the reported section.
- For `IMPLEMENT`: exactly one open pull request exists from this branch of the same repository to the default branch. Its author is the app, its description closes the issue, and its latest commit is the reported one with no failed or pending check.
- The changed files, the section, and the texts of the pull request contain no token of this task.

## Rules that the runner adds to every prompt

- The real name of the branch, and that only this branch can be pushed.
- `PLAN`: do not commit or push. The script publishes the files and the summary.
- `IMPLEMENT`: push every task, create the pull request, and then end. The script waits for the checks and reports failures in the same chat.

The built-in prompts are changed to match these rules. Prompts that an administrator changed keep working, because the script searches for an existing commit and pull request first.

## Check

`check.sh` keeps its network rules and gets these additional ones:

- The container has a credential only in `/run/ezrepo/token`, and none without a running task.
- Every app in `github-apps.json` has exactly the permissions above. The installation of each configured owner contains only repositories in `agents.json`. Installations of a public app for other owners are never used.
- Each repository has an active rule that restricts updates of the default branch, and the app cannot bypass it. A required review is accepted instead.
- `github.com` and `api.github.com` are reachable. All other rules for refused hosts still hold.
