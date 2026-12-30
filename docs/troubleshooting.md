---
title: Troubleshooting
description: Understand the messages of ezRepo and find the cause of missing or outdated data.
---

# Troubleshooting

## A page shows an error

**Could not load** at the top of a page names each part that is missing. **Try again** loads only these parts, and
everything else stays usable. A part without data shows **Not available**.

If the message stays, check the [health endpoint](./deployment#first-deployment) and the log of the API.

## Database update missing

ezRepo was updated, but its database was not. No page loads data until the update is finished. System administrators see a
link to the solution in the message. Follow [Database update missing](./deployment#database-update-missing).

## The status bar shows Offline

The browser has no live connection to ezRepo. The page still works, but changes appear only after you load it again. If the
state stays, check that the reverse proxy forwards `/socket.io/*` as shown in
[Reverse proxy and TLS](./deployment#reverse-proxy-and-tls).

## Data is missing or outdated

1. Clear the filters of the table.
2. Check that the repository is enabled and that you are one of its
   [members](./guide/administration#users-roles-and-repository-access).
3. Open [Jobs](./guide/jobs#problems) and look for a failed job.
4. Check **Last accepted delivery** in the [webhook card](./provider-webhooks#troubleshooting) of the repository.
5. Check whether a [workflow filter](./repositories#workflow-filters) excludes the workflow.
6. Consider the [retention period](./guide/settings#system-settings). Older entries are deleted.

## Messages do not arrive

Open **Notifications** > **Delivery history** as a system administrator. It shows whether ezRepo tried to send the message
and why it failed. Send a test from the channel list. A channel with a digest sends its messages
[later](./notifications#delivery-and-digests).

For browser push, see [Problems with browser push](./notifications#problems-with-browser-push).
