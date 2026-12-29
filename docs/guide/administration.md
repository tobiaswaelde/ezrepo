---
title: Administration
description: Manage provider accounts, users, repository access, MCP tokens, and runners.
---

# Administration

This page describes the group **Administration** in the sidebar. The [settings](./settings) have their own page.

## Access

Only system administrators can open **Provider accounts**, **Users**, and the system areas of the settings.

## Provider accounts

A provider account connects ezRepo to GitHub, GitLab, Forgejo, or Gitea with read access.

![Provider accounts](/screenshots/provider-accounts.png)

1. Select **Add provider**, choose the provider, and enter a name.
2. Enter the base URL for a server of your own. Gitea always needs one.
3. Paste a personal access token and select **Verify and add provider**. If an
   [OAuth application](../provider-oauth) is registered, you can select **Connect provider** instead and confirm the access
   at the provider.

Use only the documented [read scopes](../provider-oauth#read-scopes). ezRepo stores the credentials encrypted and never
shows them again. One token is enough for [all repositories](./tokens) of an owner.

Disable an account to pause its synchronization. Deleting an account also deletes its repositories and their data in
ezRepo, but nothing at the provider.

Webhooks belong to a repository, not to an account. See [Repository webhook setup](../provider-webhooks).

## Users, roles, and repository access

**Users** lists all accounts with their role and sign-in method. The [three roles](../getting-started/#before-you-begin)
apply to the whole installation. Viewers and repository managers also need access to each repository:

1. Open **Repositories** and select the name of the repository.
2. In the tab **Members**, select the user and the repository role **Viewer** or **Manager**.

A user can manage a repository only with the role **Repository manager** and the repository role **Manager**.

Deleting a user ends the access to ezRepo. It does not change any account at a provider.

### Add users

With [single sign-on](../authentication#openid-connect-single-sign-on), an account is created at the first sign-in, and
the groups of the identity provider decide its role. This is the recommended way.

The **Users** page cannot create local accounts yet. A system administrator can use the API. Sign in to get a token for
your session, and then create the account with the role `VIEWER`, `MANAGER`, or `SYSTEM_ADMIN` and a password with at least
12 characters. This example reads the passwords without storing them in the history of the shell and needs
[jq](https://jqlang.org):

```bash
API=https://ezrepo.example.com/api/v1
read -rsp 'Your password: ' ADMIN_PASSWORD; printf '\n'
read -rsp 'Password of the new user: ' USER_PASSWORD; printf '\n'
export ADMIN_PASSWORD USER_PASSWORD

TOKEN=$(jq -n '{username: "ADMIN_USERNAME", password: env.ADMIN_PASSWORD}' \
  | curl -sf "$API/auth/signin" -H 'Content-Type: application/json' -d @- | jq -r .accessToken)
jq -n '{username: "NEW_USERNAME", password: env.USER_PASSWORD, role: "VIEWER"}' \
  | curl -sf "$API/users" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d @-

unset ADMIN_PASSWORD USER_PASSWORD TOKEN
```

## MCP access

Users create their own tokens for MCP clients. To see or revoke the tokens of a user, select **Manage MCP tokens** in the
row of the user. You cannot see the secret of a token or create one for another user. See [MCP access](../mcp).

## Runners

Register the programs that work on your repositories under **Settings** > **Runners**. See
[Package updates](./package-updates#set-up-the-runner) and [Automation](./automation) for the setup, and
[API tokens](./api-tokens#tokens-for-a-runner) for their permissions.

## Personal and system settings {#personal-and-system-settings}

See [Settings](./settings) for your profile, the retention periods, and the format of dates.

## Problems

- **The credentials could not be verified**: Check the token, its scopes, and the base URL.
- **The synchronization fails**: Open [Jobs](./jobs#problems) and read the reason.
- **Backup, restore, and rollback**: See [Deployment](../deployment).
