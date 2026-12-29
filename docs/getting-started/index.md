---
title: Get started with ezRepo
description: Learn what ezRepo does, who can do what, and how to add the first repository with a webhook.
---

# Get started with ezRepo

ezRepo shows the workflow runs, issues, pull requests, package updates, and security alerts of your repositories in one
place. It only reads from GitHub, GitLab, Forgejo, and Gitea and never creates, reruns, merges, or deletes anything there.

## Before you begin

You need the address of an ezRepo installation and an account. To set up your own installation, start with
[Deployment](../deployment). The first visit creates the first system administrator.

Your role and your repositories decide what you see:

- **Viewer** reads the assigned repositories with their workflow runs, issues, pull requests, and package updates.
- **Repository manager** also reads security alerts. In repositories with the repository role **Manager**, this user
  decides in the [inbox](../guide/inbox) and approves [package updates](../guide/package-updates).
- **System administrator** sees every repository and manages provider accounts, repositories, users, notification
  channels, runners, and system settings.

No role grants write access at a provider. If something must change there, ezRepo opens the page of the provider.

## Add the first repository

This section needs a system administrator. The result is a repository that updates itself shortly after every workflow
run. In a new installation, the [setup guide](../guide/help#set-up-the-first-repository) leads you through these steps.

### 1. Connect a provider account

Open **Provider accounts** and select **Add provider**. Choose the provider, enter a name, and paste a personal access
token with [read access](../provider-oauth#read-scopes). For GitLab or Forgejo on your own server and always for Gitea,
also enter the base URL. **Verify and add provider** checks the token before ezRepo stores it encrypted.
One token is enough for [all your repositories](../guide/tokens).

With a registered [OAuth application](../provider-oauth), you can select **Connect provider** instead of using a token.

### 2. Add the repository

Open **Repositories** and select **Add repository**. Choose the provider account, select **Next**, mark one or more
repositories, and confirm with **Add selected**. ezRepo starts to read them immediately. Follow the progress under
[Jobs](../guide/jobs).

### 3. Configure the webhook

Without a webhook, ezRepo looks for changes every 30 minutes by default. With a webhook, a change usually appears within a
minute.

1. In **Repositories**, select the name of the repository and open the tab **Webhook**.
2. Copy the **Callback URL**.
3. Select **Generate secret**, copy the secret, and select **Save secret**. ezRepo cannot show it again later. GitLab
   creates the signing token itself, so paste that token here instead.
4. Open the webhook settings of the repository at the provider and enter the URL and the secret. For GitHub, choose the
   content type `application/json` and the event **Workflow runs**.
   [Repository webhook setup](../provider-webhooks) lists the steps for each provider.

The provider must be able to reach ezRepo. If the page warns that the callback URL is not public, set `PUBLIC_URL` as
described in [Deployment](../deployment#first-deployment).

### 4. Check the result

Run a workflow at the provider. **Last accepted delivery** in the tab **Webhook** shows the time of the delivery, and the
run appears under **Workflow runs**. If nothing arrives, see
[Webhook troubleshooting](../provider-webhooks#troubleshooting).

### 5. Give others access

Users who are not system administrators see a repository only after you add them in the tab **Members** of the
repository. See [Users, roles, and repository access](../guide/administration#users-roles-and-repository-access).

## Recommended first session

1. Learn the shared controls in [Sign in and navigation](../guide/sign-in-navigation) and
   [Tables and search](../guide/tables-search).
2. Check the current state on the [Dashboard](../guide/dashboard).
3. Look for failures and waiting approvals in [Workflow runs](../guide/workflow-queues).
4. Decide on new issues and pull requests in the [Inbox](../guide/inbox).
5. Adjust your profile, language, and notifications in [Settings](../guide/settings).

## When a page is empty or unavailable

An empty page means that nothing matches the filters, that nothing was synchronized yet, or that you have no access to
the repository. Clear the filters first. For error messages, see [Troubleshooting](../troubleshooting).
