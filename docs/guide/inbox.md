---
title: Inbox
description: Read new issues and pull requests and approve or reject them on a computer or a phone.
---

# Inbox

The **Inbox** collects the issues and pull requests of your repositories that wait for a decision. Read an entry in full,
then approve or reject it. The number in the navigation shows how many entries wait.

![Inbox with an open entry](/screenshots/inbox.png)

## Access

Every user can read the inbox of the assigned repositories. System administrators can decide in all repositories, and
repository managers in those in which they have the repository role **Manager**.

## Read and decide

On wide screens, the list is on the left and the selected entry is beside it. On a phone, an entry opens as its own page
with the actions at the lower edge. The back button returns you to the same position in the list.

- **Needs decision** contains new entries, **In progress** contains approved ones, and **Finished** contains completed and
  rejected ones.
- The list is grouped by repository. Filter it by type or repository, or move through it with the arrow keys.
- For a pull request, the branches and the workflow status come first. The description, comments, and history follow.
- ezRepo reads comments from the provider when you open an entry. This works for GitHub. For other providers, use the link
  to the provider.

You can reject several entries at once, but you approve each entry on its own, so that you see its content. After an
approval or rejection, select **Undo** to take it back.

## Status

| Status          | Meaning                                                 |
| --------------- | ------------------------------------------------------- |
| **New**         | Waits for your decision                                 |
| **Approved**    | You approved the displayed content                      |
| **Rejected**    | You rejected the entry. It stays open at the provider   |
| **Done**        | The issue was closed, or the pull request merged/closed |
| **Planned**     | Reserved for automation                                 |
| **In progress** | Reserved for automation                                 |
| **In review**   | Reserved for automation                                 |
| **Failed**      | The automation stopped. The entry shows the reason      |

An entry that is opened again at the provider becomes **New** again. When you update ezRepo or add a repository, its open
issues and pull requests appear as **New** without a notification.

## When an approval expires

An approval applies only to the content that you saw. The entry becomes **New** again when:

- the title or description of an issue changes
- a pull request receives a new commit or another target branch
- the user who approved it can no longer manage the repository

If the content changes while you read it, ezRepo refuses your decision and shows the new content.

## What an approval does

ezRepo only reads from your providers. An approval is stored in ezRepo and has no further effect without automation:
ezRepo does not merge, close, label, or comment on anything. With the optional [automation](./automation), a runner in your
own network shows the status as a label and merges approved pull requests after all checks have passed. The button is then
named **Approve and merge**.

Pull requests of [package updates](./package-updates) appear in the inbox with a link. You decide on them on the page of
the update.

## Notifications

Subscribe a [notification channel](../notifications) to these events:

- **Issue or pull request needs your decision** for entries that became **New** without your action
- **Status of an issue or pull request changed automatically** for other changes, such as a merged pull request

Your own decisions send no message. Digests also show how many entries are new, completed, and waiting for a decision.

## Problems

- **The buttons to decide are missing**: You can read the repository, but you are not one of its managers.
- **An approved entry is new again**: Its content changed, see [When an approval expires](#when-an-approval-expires).
- **An entry failed**: It shows the reason. See [If a merge fails](./automation#if-a-merge-fails).
- **Comments are missing**: ezRepo reads comments only from GitHub. Open the entry at the provider.
