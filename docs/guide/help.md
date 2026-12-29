---
title: Help and guides
description: Play short guides that show you the functions of a page, and get led through the first setup.
---

# Help and guides

Short guides explain ezRepo directly on its pages. They highlight a button or an area and say in one or two sentences what
it does. A guide never changes anything by itself.

![Window with all guides](/screenshots/help.png)

## Access

Every user can open the help. You only see guides for pages that your role may open, and only steps for functions that you
may use. The setup guide is available to system administrators.

## Open the help

Open the user menu and select **Help**. The [settings](./settings) contain the same button.

## Guides

### Play a guide

Select a guide in the help. ezRepo opens the matching page and shows the first step.

- **Next** and **Back** move through the steps. **Skip** or <kbd>Esc</kbd> ends the guide.
- The book icon opens the matching section of this documentation in a new tab.
- Steps for something that is not on the page now, such as the entry of an empty list, are left out.

The help shows for each guide whether it is new, finished, skipped, or updated. ezRepo stores this for your account, so it
applies to all your devices.

### Turn the automatic start on or off

A new guide starts by itself on your first visit of its page. It does not start while a dialog is open or while you have
unsaved changes.

- To stop this, turn off **Show guides automatically** in the help. The first guide that you see offers the same.
- To see every guide again, select **Show all guides again** in the help.

## Set up the first repository

In an empty installation, the setup guide starts for system administrators on their first visit. It leads through these
steps and waits until each one is done:

1. Connect a provider account.
2. Add a repository.
3. Create a webhook secret in ezRepo.
4. Create the webhook at the provider. ezRepo does not do this for you, because it only reads from providers.
5. Wait for the first delivery.

You can leave the guide at any time. To continue at the first open step, start it again in the help, in the
[search](./tables-search#search-and-actions), or in **Settings → System**, where you also see what is still open. If you do
not want a webhook, or do not want to wait for the first delivery, the guide offers to continue without it.

[Add the first repository](../getting-started/#add-the-first-repository) describes the same steps in more detail.

## Problems

- **A guide cannot be selected**: It explains a single entry, such as a repository. It becomes available as soon as you can
  access one.
- **No guide starts by itself**: **Show guides automatically** is turned off, or you already finished or skipped the guide
  of this page. You can always play it from the help.
- **The setup guide waits for the first delivery**: Run a workflow at the provider. If nothing arrives, see
  [Webhook troubleshooting](../provider-webhooks#troubleshooting).
