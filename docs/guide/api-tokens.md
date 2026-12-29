---
title: API tokens
description: Give other programs restricted access to ezRepo, such as a script or a runner in your network.
---

# API tokens

An API token lets another program use the ezRepo API with your account, but only with the permissions that you select. A
token never has more rights than you, and it can never make a decision such as approving an entry of the inbox.

## Access

Every user can create and revoke own tokens under **Settings** > **API tokens**. System administrators also see and revoke
the tokens of other users. Clients that use the Model Context Protocol need an [MCP token](../mcp) instead.

## Create a token

1. Open **Settings** > **API tokens** and select **Create token**.
2. Enter a name that tells you where the token is used, and select only the permissions that the program needs.
3. Limit the token to individual repositories and set an expiry if possible.
4. Copy the token into the secret store of the program. ezRepo shows it only once and stores only a hash of it.

| Permission                        | Access                                                    |
| --------------------------------- | --------------------------------------------------------- |
| **Read repositories**             | Names, links, and synchronization times of repositories   |
| **Read issues and pull requests** | Issues, pull requests, and the inbox                      |
| **Read workflow runs**            | Workflow runs                                             |
| **Read package updates**          | Available package updates and their requests              |
| **Read security alerts**          | Security alerts of repositories in which you can see them |

ezRepo checks your current rights with every request. If you lose access to a repository, your tokens lose it too.

## Tokens for a runner

A runner is a program in your own network that performs approved work, for example with n8n. System administrators create
its token under **Settings** > **Runners**, where the following permissions are available:

| Permission                                     | Purpose                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| **Report packages and apply approved updates** | [Package updates](./package-updates)                                 |
| **Set status labels**                          | [Show the status as a label](./automation#set-up-the-label-workflow) |
| **Merge approved pull requests**               | [Merge after your approval](./automation#set-up-the-merge-workflow)  |
| **Work on approved issues with an agent**      | [Agent plans](./automation#set-up-the-agent-workflow)                |

One token can have several of these permissions, so [one token is enough for all workflows](./tokens#runner-token). It
works only for the repositories that are assigned to the runner. It depends on the account that created it and
stops working when this account is deleted or loses the administrator role.

## Use a token

Send the token in the authorization header:

```bash
curl -H "Authorization: Bearer $EZREPO_TOKEN" https://ezrepo.example.com/api/v1/work-items
```

ezRepo answers with `401` for an invalid token or a route that is not open for tokens, and with `403` when the token lacks
the permission. Never write a token into a URL, a tracked file, or a log.

## Revoke a token

Select **Revoke** next to the token under **Settings** > **API tokens**. It stops working immediately.
Revoking a runner revokes its tokens too.

## Problems

- **A program gets the status `401`**: The token expired or was revoked, or the address is not open for API tokens.
- **A program gets the status `403`**: The token lacks the permission. Create a new token, because permissions cannot be
  changed later.
- **A repository is missing**: The token is limited to other repositories, or you lost access to it.
