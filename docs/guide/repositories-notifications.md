---
title: Repositories and notifications
description: Read the state of your repositories, change their settings, and receive messages.
---

# Repositories and notifications

This page describes the pages **Repositories** and **Notifications** in the group **Operations**.

## Access

Every user sees the assigned repositories and the names of the notification channels. Only system administrators can add
or change repositories and channels and open the delivery history.

## Browse tracked repositories

![Repositories](/screenshots/repositories.png)

The table shows the state, members, number of stored runs, retention, last synchronization, and webhook of each
repository. Filter, sort, or group it as described in [Tables and search](./tables-search).

Select the name of a repository to open its page. The overview shows how current the data is, and the latest workflow runs, issues,
pull requests, and alerts.

## Configure repositories

System administrators can:

- add repositories with **Add repository**, see [Add the first repository](../getting-started/#add-the-first-repository)
- pause a repository in the table. It keeps its data but is no longer synchronized
- change the settings in the tabs on the page of the repository:

| Tab                        | Settings                                                                                                                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **General**                | Keep data for a different time than the [system settings](./settings#system-settings) define, and choose the workflows that ezRepo reads, see [Workflow filters](../repositories#workflow-filters) |
| **Webhook**                | Receive changes immediately, see [Configure a repository webhook](../provider-webhooks#configure-a-repository-webhook)                                                                             |
| **Updates and automation** | Allow approved updates and an AI repair, see [Prepare the repository](./package-updates#prepare-the-repository). Set labels and merge approved pull requests, see [Automation](./automation)       |
| **Members**                | Give users access, see [Members and profile pictures](../repositories#members-and-profile-pictures)                                                                                                |

**Refresh provider data** reads the name and address of the repository again. **Fetch workflow runs** starts a
synchronization.

## Review notifications

**Channels** lists where ezRepo sends messages, which events each channel receives, and whether it is turned on.
**Delivery history** shows each message with its state and attempts. See
[Notification management](../notifications) for the setup.

![Notification channels](/screenshots/notifications.png)

To receive messages in this browser, select **Enable on this device**. See
[Browser push](../notifications#browser-push).

## Problems

- **A repository is missing**: Ask a system administrator to add you as a member.
- **Repository data is stale**: The last successful synchronization is too old. Check its [job](./jobs).
- **Requires reconfiguration**: The channel cannot deliver until an administrator enters its destination again.
